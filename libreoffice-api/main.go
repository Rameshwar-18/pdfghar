package main

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
)

type object = map[string]any

var (
	started     = time.Now()
	root        = env("PDFGHAR_TEMP_DIR", "/tmp")
	python      = strings.TrimRight(env("PYTHON_API_URL", "http://python-api:3001"), "/")
	key         = os.Getenv("SERVER_API_KEY")
	origins     = map[string]bool{}
	global      = number("GLOBAL_RATE_LIMIT_MAX", 500)
	heavy       = number("HEAVY_RATE_LIMIT_MAX", 80)
	mu          sync.Mutex
	tickets     = map[string]grant{}
	limits      = map[string]counter{}
	active      sync.Map
	uuidPattern = regexp.MustCompile("^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$")
)

type grant struct {
	origin, ip, path string
	expires          time.Time
}
type counter struct {
	count   int
	expires time.Time
}

func env(name, fallback string) string {
	if v := os.Getenv(name); v != "" {
		return v
	}
	return fallback
}
func number(name string, n int) int {
	v, e := strconv.Atoi(env(name, strconv.Itoa(n)))
	if e != nil || v < 1 {
		log.Fatal("Invalid ", name)
	}
	return v
}
func uuid() string {
	b := make([]byte, 16)
	rand.Read(b)
	b[6] = b[6]&15 | 64
	b[8] = b[8]&63 | 128
	return fmt.Sprintf("%x-%x-%x-%x-%x", b[:4], b[4:6], b[6:8], b[8:10], b[10:])
}
func reply(w http.ResponseWriter, status int, data object) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(data)
}
func fail(w http.ResponseWriter, status int, msg string) { reply(w, status, object{"error": msg}) }
func allow(id string, max int) bool {
	mu.Lock()
	defer mu.Unlock()
	v := limits[id]
	if time.Now().After(v.expires) {
		v = counter{0, time.Now().Add(15 * time.Minute)}
	}
	v.count++
	limits[id] = v
	return v.count <= max
}
func issue(w http.ResponseWriter, r *http.Request, ip, origin string) {
	if origin == "" {
		fail(w, 403, "Site origin required")
		return
	}
	var x struct{ Route string }
	b, e := io.ReadAll(http.MaxBytesReader(w, r.Body, 1024))
	if e != nil {
		fail(w, 413, "Request too large")
		return
	}
	if json.Unmarshal(b, &x) != nil || !valid(x.Route) {
		fail(w, 400, "Unknown conversion route")
		return
	}
	data := make([]byte, 32)
	rand.Read(data)
	id := fmt.Sprintf("%x", data)
	mu.Lock()
	if len(tickets) >= 4096 {
		mu.Unlock()
		fail(w, 503, "Server busy. Try again shortly.")
		return
	}
	tickets[id] = grant{origin, ip, "/" + x.Route, time.Now().Add(2 * time.Minute)}
	mu.Unlock()
	reply(w, 200, object{"ticket": id})
}
func authorized(r *http.Request, ip, origin string) bool {
	supplied := r.Header.Get("X-Api-Key")
	if len(r.Header.Values("Origin")) == 0 && key != "" && subtle.ConstantTimeCompare([]byte(key), []byte(supplied)) == 1 {
		return true
	}
	id := r.Header.Get("X-Conversion-Ticket")
	mu.Lock()
	defer mu.Unlock()
	g, ok := tickets[id]
	if !ok || supplied != "" || g.origin != origin || g.ip != ip || g.path != r.URL.Path || !time.Now().Before(g.expires) {
		return false
	}
	delete(tickets, id)
	return true
}
func serve(w http.ResponseWriter, r *http.Request) {
	h := w.Header()
	h.Set("Cache-Control", "no-store")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Referrer-Policy", "no-referrer")
	h.Set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
	h.Set("Vary", "Origin")
	origin := r.Header.Get("Origin")
	if len(r.Header.Values("Origin")) != 0 {
		if !origins[origin] || len(r.Header.Values("Origin")) != 1 {
			fail(w, 403, "Origin not allowed")
			return
		}
		h.Set("Access-Control-Allow-Origin", origin)
		h.Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		h.Set("Access-Control-Allow-Headers", "Content-Type, X-Conversion-Ticket, Authorization")
		h.Set("Access-Control-Expose-Headers", "X-Original-Name, X-Original-Size, X-Compressed-Size, X-Savings-Percent, Content-Disposition")
	}
	if r.Method == "OPTIONS" {
		w.WriteHeader(204)
		return
	}
	path := r.URL.Path
	if (r.Method == "GET" || r.Method == "HEAD") && path == "/health" {
		status, code := "ok", 200
		if !ready(r.Context()) {
			status, code = "degraded", 503
		}
		reply(w, code, object{"status": status, "service": "libreoffice-api", "timestamp": time.Now().UTC(), "uptimeSeconds": int(time.Since(started).Seconds())})
		return
	}
	ip, _, _ := net.SplitHostPort(r.RemoteAddr)
	if os.Getenv("TRUST_NGINX") == "true" {
		parts := strings.Split(r.Header.Get("X-Forwarded-For"), ",")
		if addr := net.ParseIP(strings.TrimSpace(parts[len(parts)-1])); addr != nil {
			ip = addr.String()
		}
	}
	if path == "/conversion-status" && r.Method == "GET" {
		if !allow("status:"+ip, 3600) {
			fail(w, 429, "Too many status requests")
			return
		}
		status(w, r, ip, origin)
		return
	}
	if !allow("global:"+ip, global) {
		fail(w, 429, "Too many requests, please try again later.")
		return
	}
	if path == "/admin/health" && r.Method == "GET" {
		admin(w, r)
		return
	}
	route := strings.TrimPrefix(path, "/")
	if r.Method != "POST" || !(path == "/conversion-ticket" || strings.HasPrefix(route, "convert/") || valid(route)) {
		fail(w, 404, "Not found")
		return
	}
	if path == "/conversion-ticket" {
		if !allow("ticket:"+ip, heavy) {
			fail(w, 429, "Too many conversion requests")
			return
		}
		issue(w, r, ip, origin)
		return
	}
	if !allow("heavy:"+ip, heavy) {
		fail(w, 429, "Too many conversion requests")
		return
	}
	if !authorized(r, ip, origin) {
		fail(w, 401, "Missing or expired conversion ticket. Please try again.")
		return
	}
	handle(w, r, route, ip, origin)
}

func sweep() {
	now := time.Now()
	mu.Lock()
	for id, v := range tickets {
		if !now.Before(v.expires) {
			delete(tickets, id)
		}
	}
	for id, v := range limits {
		if !now.Before(v.expires) {
			delete(limits, id)
		}
	}
	mu.Unlock()
	for _, base := range []string{"uploads", "outputs", ""} {
		dir := filepath.Join(root, base)
		entries, _ := os.ReadDir(dir)
		for _, entry := range entries {
			id := entry.Name()
			if base == "" {
				var ok bool
				id, ok = strings.CutPrefix(id, "lo-profile-")
				if !ok {
					continue
				}
			}
			if !entry.IsDir() || !uuidPattern.MatchString(id) {
				continue
			}
			if _, live := active.Load(id); live {
				continue
			}
			if info, e := entry.Info(); e == nil && now.Sub(info.ModTime()) >= time.Minute {
				os.RemoveAll(filepath.Join(dir, entry.Name()))
			}
		}
	}
}
func main() {
	startStatistics()
	go sampleResources()
	syscall.Umask(0077)
	if key != "" && (len(key) < 32 || key == os.Getenv("API_KEY") || key == os.Getenv("REDIS_PASSWORD")) {
		log.Fatal("Invalid server credential")
	}
	for _, s := range strings.Split(env("ALLOWED_ORIGINS", "https://pdfghar.in,https://www.pdfghar.in"), ",") {
		s = strings.TrimSpace(s)
		u, e := url.Parse(s)
		if e != nil || u.Hostname() == "" || s != u.Scheme+"://"+u.Host || !(u.Scheme == "https" || u.Scheme == "http" && (u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1" || u.Hostname() == "::1")) {
			log.Fatal("Invalid origin")
		}
		origins[s] = true
	}
	for _, d := range []string{"uploads", "outputs"} {
		if err := os.MkdirAll(filepath.Join(root, d), 0700); err != nil {
			log.Fatal(err)
		}
	}
	sweep()
	go func() {
		for range time.Tick(time.Second) {
			sweep()
		}
	}()
	initQueue()
	go warm()
	s := &http.Server{Addr: ":" + env("PORT", "3000"), Handler: http.HandlerFunc(serve), ReadHeaderTimeout: 10 * time.Second, ReadTimeout: 60 * time.Second, IdleTimeout: 60 * time.Second}
	log.Fatal(s.ListenAndServe())
}
