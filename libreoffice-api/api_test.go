package main

import (
	"bytes"
	"context"
	"encoding/json"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func sandbox(t *testing.T) {
	oldRoot, oldKey := root, key
	root = t.TempDir()
	for _, d := range []string{"uploads", "outputs"} {
		if e := os.Mkdir(filepath.Join(root, d), 0700); e != nil {
			t.Fatal(e)
		}
	}
	key = strings.Repeat("x", 32)
	t.Cleanup(func() { root, key = oldRoot, oldKey })
}
func TestTickets(t *testing.T) {
	sandbox(t)
	t.Setenv("TRUST_NGINX", "true")
	const site = "https://pdfghar.in"
	origins[site] = true
	post := func(route, origin, ticket, ip, secret string) *httptest.ResponseRecorder {
		r := httptest.NewRequest("POST", "/"+route, strings.NewReader(`{"route":"compress-pdf"}`))
		if origin != "" {
			r.Header.Set("Origin", origin)
		}
		r.Header.Set("X-Conversion-Ticket", ticket)
		r.Header.Set("X-Forwarded-For", ip)
		r.Header.Set("X-Api-Key", secret)
		w := httptest.NewRecorder()
		serve(w, r)
		return w
	}
	if post("conversion-ticket", "https://other.invalid", "", "", "").Code != 403 || post("split-pdf", "", "", "", "retired").Code != 401 || post("split-pdf", site, "", "", key).Code != 401 {
		t.Fatal("key or origin policy")
	}
	ticket := func() string {
		w := post("conversion-ticket", site, "", "", "")
		var g struct{ Ticket string }
		if w.Code != 200 || w.Header().Get("Cache-Control") != "no-store" || json.Unmarshal(w.Body.Bytes(), &g) != nil || len(g.Ticket) != 64 {
			t.Fatal("ticket issuance")
		}
		return g.Ticket
	}
	id := ticket()
	if post("split-pdf", site, id, "", "").Code != 401 || post("compress-pdf", site, id, "192.0.2.5", "").Code != 401 {
		t.Fatal("grant scope")
	}
	codes := make(chan int, 2)
	for i := 0; i < 2; i++ {
		go func() { codes <- post("compress-pdf", site, id, "", "").Code }()
	}
	a, b := <-codes, <-codes
	if !(a == 400 && b == 401 || a == 401 && b == 400) {
		t.Fatal(a, b)
	}
	id = ticket()
	g := tickets[id]
	g.expires = time.Now().Add(-time.Second)
	tickets[id] = g
	if post("compress-pdf", site, id, "", "").Code != 401 {
		t.Fatal("expired ticket")
	}
}
func TestCleanup(t *testing.T) {
	sandbox(t)
	id := uuid()
	active.Store(id, true)
	defer active.Delete(id)
	old := time.Now().Add(-61 * time.Second)
	for _, d := range []string{"uploads/" + id, "outputs/" + uuid(), "lo-profile-" + uuid(), "uploads/other"} {
		p := filepath.Join(root, d)
		os.Mkdir(p, 0700)
		os.Chtimes(p, old, old)
		sweep()
		_, err := os.Stat(p)
		if (strings.HasSuffix(d, id) || strings.HasSuffix(d, "other")) != (err == nil) {
			t.Fatal(d, err)
		}
	}
}
func TestTransfer(t *testing.T) {
	sandbox(t)
	prev := python
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		f, h, e := r.FormFile("file")
		if e != nil {
			t.Error(e)
			return
		}
		defer f.Close()
		if h.Filename != "document.pdf" {
			t.Error("private filename forwarded")
		}
		w.Write([]byte("converted"))
	}))
	defer upstream.Close()
	python = upstream.URL
	defer func() { python = prev }()
	for _, abort := range []bool{false, true} {
		var buf bytes.Buffer
		m := multipart.NewWriter(&buf)
		p, _ := m.CreateFormFile("file", "private.pdf")
		p.Write([]byte("%PDF-"))
		m.Close()
		ctx, cancel := context.WithCancel(context.Background())
		if abort {
			cancel()
		}
		r := httptest.NewRequest("POST", "/convert/pdf-to-docx", &buf).WithContext(ctx)
		r.Header.Set("Content-Type", m.FormDataContentType())
		r.Header.Set("X-Api-Key", key)
		w := httptest.NewRecorder()
		serve(w, r)
		cancel()
		if !abort && (w.Body.String() != "converted" || w.Header().Get("X-Original-Name") != "private.docx") {
			t.Fatal(w.Body.String())
		}
		for _, d := range []string{"uploads", "outputs"} {
			if v, e := os.ReadDir(filepath.Join(root, d)); e != nil || len(v) != 0 {
				t.Fatal("files left after request", d)
			}
		}
	}
}

func TestAdminHealth(t *testing.T) {
	sandbox(t)
	oldPython := python
	backend := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/auth/v1/user":
			if r.Header.Get("apikey") != "test-private" {
				t.Error("missing API credential")
			}
			role := "member"
			if r.Header.Get("Authorization") == "Bearer admin-session" {
				role = "admin"
			}
			reply(w, 200, object{"app_metadata": object{"role": role}})
		case "/health":
			if r.Header.Get("apikey") != "" || r.Header.Get("Authorization") != "" {
				t.Error("credentials forwarded to converter")
			}
			reply(w, 200, object{"status": "ok"})
		default:
			t.Error("unexpected request", r.URL.Path)
		}
	}))
	defer backend.Close()
	python = backend.URL
	defer func() { python = oldPython }()
	t.Setenv("SUPABASE_URL", backend.URL)
	t.Setenv("SUPABASE_SERVICE_ROLE_KEY", "test-private")
	for auth, want := range map[string]int{"": 401, "Bearer visitor": 403, "Bearer admin-session": 200} {
		req := httptest.NewRequest("GET", "/admin/health", nil)
		req.Header.Set("Authorization", auth)
		w := httptest.NewRecorder()
		serve(w, req)
		if w.Code != want {
			t.Fatalf("status %d, want %d", w.Code, want)
		}
		if want == 200 {
			var data object
			if json.Unmarshal(w.Body.Bytes(), &data) != nil || data["status"] != "ok" || data["nodeApi"] == nil || data["storage"] == nil {
				t.Error("dashboard response changed")
			}
		}
	}
}

func TestPythonUnavailable(t *testing.T) {
	sandbox(t)
	prev := python
	backend := httptest.NewServer(http.NotFoundHandler())
	python = backend.URL
	backend.Close()
	defer func() { python = prev }()
	var buf bytes.Buffer
	m := multipart.NewWriter(&buf)
	p, _ := m.CreateFormFile("file", "input.pdf")
	p.Write([]byte("%PDF-sample"))
	m.Close()
	r := httptest.NewRequest("POST", "/convert/pdf-to-docx", &buf)
	r.Header.Set("Content-Type", m.FormDataContentType())
	r.Header.Set("X-Api-Key", key)
	w := httptest.NewRecorder()
	serve(w, r)
	if w.Code != 502 || strings.Contains(w.Body.String(), python) {
		t.Fatal(w.Code, w.Body.String())
	}
}

func TestProgressAndCapacity(t *testing.T) {
	const token = "progress-test"
	p := &progress{origin: "https://pdfghar.in", ip: "192.0.2.1"}
	p.phase.Store("uploading")
	p.Write([]byte("abc"))
	transfers.Store(token, p)
	defer transfers.Delete(token)
	r := httptest.NewRequest("GET", "/conversion-status", nil)
	r.Header.Set("X-Conversion-Ticket", token)
	w := httptest.NewRecorder()
	status(w, r, p.ip, p.origin)
	if w.Code != 200 || !strings.Contains(w.Body.String(), `"received":3`) {
		t.Fatal(w.Body.String())
	}
	w = httptest.NewRecorder()
	status(w, r, "192.0.2.2", p.origin)
	if w.Code != 404 {
		t.Fatal("status leaked")
	}
	old := admission
	defer func() { admission = old }()
	admission = make(chan struct{}, 1)
	admission <- struct{}{}
	w = httptest.NewRecorder()
	handle(w, r, "compress-pdf", p.ip, p.origin)
	if w.Code != 503 || w.Header().Get("Retry-After") == "" {
		t.Fatal("queue limit ignored")
	}
}

func TestStatisticsPrivacy(t *testing.T) {
	reports = make(chan statistic, 2)
	defer func() { reports = nil }()
	queueStatistic("private.pdf", 100, true)
	queueStatistic("convert/pdf-to-docx", 321, true)
	queueStatistic("compress-pdf", 42, false)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var row object
		if r.Method != "POST" || r.URL.Path != "/rest/v1/file_processing_jobs" || r.Header.Get("apikey") != "private" || json.NewDecoder(r.Body).Decode(&row) != nil || len(row) != 5 || row["job_type"] != "pdf-to-docx" || row["status"] != "completed" || row["processing_time_ms"] != float64(321) || row["id"] == nil || row["created_at"] == nil {
			t.Error("Unexpected statistics payload")
		}
		w.WriteHeader(201)
	}))
	defer server.Close()
	if len(reports) != 2 || !postStatistic(server.URL, "private", <-reports) || (<-reports).Status != "failed" {
		t.Fatal("statistics delivery failed")
	}
}

func TestHostResources(t *testing.T) {
	m := hostResources()
	if m["diskTotal"] == nil || m["ramTotal"] == nil || m["cpuPercent"] == nil {
		t.Fatal("missing resources", m)
	}
}
