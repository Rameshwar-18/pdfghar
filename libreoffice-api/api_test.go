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
