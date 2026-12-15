package main

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"
)

type pageRange struct {
	From int `json:"from"`
	To   int `json:"to"`
}
type job struct {
	progress                           *progress
	id, input, dir, base, route, level string
	ranges                             []pageRange
	merge                              bool
	output, downloadName               string
}

const maxFile = 25 << 20

var safe = regexp.MustCompile("[^a-zA-Z0-9._ -]")
var allowed = map[string]bool{"application/pdf": true, "application/msword": true, "application/vnd.ms-excel": true, "application/vnd.ms-powerpoint": true, "text/html": true, "application/octet-stream": true}

func size(path string) int64 {
	if s, e := os.Stat(path); e == nil {
		return s.Size()
	}
	return 0
}

type problem struct {
	code int
	msg  string
}

func (p problem) Error() string { return p.msg }
func bad(s string) error        { return problem{400, s} }

// Apply the idle timeout to each read, not to a whole slow but active upload.
type upload struct {
	io.ReadCloser
	control *http.ResponseController
}

func (u upload) Read(p []byte) (int, error) {
	u.control.SetReadDeadline(time.Now().Add(time.Minute))
	return u.ReadCloser.Read(p)
}

func (j *job) read(w http.ResponseWriter, r *http.Request) error {
	controller := http.NewResponseController(w)
	defer controller.SetReadDeadline(time.Time{})
	r.Body = upload{r.Body, controller}
	r.Body = http.MaxBytesReader(w, r.Body, 27<<20)
	reader, err := r.MultipartReader()
	if err != nil {
		return bad("No file uploaded")
	}
	fields := map[string]string{}
	for {
		p, e := reader.NextPart()
		if e == io.EOF {
			break
		}
		if e != nil {
			return bad("Incomplete upload")
		}
		name := p.FormName()
		if len(name) > 64 || strings.ContainsAny(name, "[]") {
			return bad("Unsupported upload fields")
		}
		if p.FileName() == "" {
			if len(fields) >= 3 || name == "" {
				return bad("Unsupported upload fields")
			}
			if _, ok := fields[name]; ok {
				return bad("Duplicate field")
			}
			value, e := io.ReadAll(io.LimitReader(p, (256<<10)+1))
			if e != nil || len(value) > 256<<10 {
				return bad("Invalid field")
			}
			fields[name] = string(value)
			continue
		}
		typ, _, _ := mime.ParseMediaType(p.Header.Get("Content-Type"))
		if typ == "" {
			typ = "application/octet-stream"
		}
		if name != "file" || j.input != "" || (!allowed[typ] && !isOfficeType(typ)) {
			return bad("Unsupported file type or invalid upload fields")
		}
		ext := filepath.Ext(p.FileName())
		j.base = strings.TrimSpace(safe.ReplaceAllString(strings.TrimSuffix(p.FileName(), ext), "_"))
		if len(j.base) > 150 {
			j.base = j.base[:150]
		}
		if j.base == "" {
			j.base = "document"
		}
		ext = strings.ToLower(ext)
		if len(ext) > 12 || safe.MatchString(ext) {
			return bad("Invalid extension")
		}
		j.input = filepath.Join(root, "uploads", j.id, "document"+ext)
		f, e := os.OpenFile(j.input, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
		if e != nil {
			return e
		}
		n, e := io.Copy(j.uploadWriter(f), io.LimitReader(p, maxFile+1))
		closeErr := f.Close()
		if n > maxFile {
			return problem{413, "File too large. Maximum size is 25MB."}
		}
		if closeErr != nil {
			return closeErr
		}
		if e != nil {
			return bad("Incomplete upload")
		}
	}
	if !valid(j.route) {
		return bad("Unknown conversion type")
	}
	if j.input == "" {
		return bad("No file uploaded")
	}
	expected := ".pdf"
	if after, ok := strings.CutPrefix(j.route, "convert/"); ok {
		expected = "." + strings.Split(after, "-")[0]
	}
	ext := filepath.Ext(j.input)
	if size(j.input) == 0 || ext != expected && !(expected == ".html" && ext == ".htm") {
		return bad("Upload a non-empty file in the required format.")
	}
	if expected == ".pdf" {
		f, err := os.Open(j.input)
		if err != nil {
			return err
		}
		var header [1024]byte
		n, err := f.Read(header[:])
		f.Close()
		if err != nil || !bytes.Contains(header[:n], []byte("%PDF-")) {
			return bad("Upload a valid PDF file.")
		}
	}
	switch j.route {
	case "compress-pdf":
		j.level = fields["level"]
		if j.level == "" {
			j.level = r.URL.Query().Get("level")
		}
		if j.level == "" {
			j.level = "recommended"
		}
		if settings[j.level] == "" {
			return bad("Invalid compression level")
		}
	case "split-pdf":
		j.merge = fields["mergeRanges"] == "true"
		if json.Unmarshal([]byte(fields["ranges"]), &j.ranges) != nil || len(j.ranges) == 0 || len(j.ranges) > 5000 {
			return bad("Expected valid page ranges")
		}
		for _, v := range j.ranges {
			if v.From < 1 || v.To < v.From || v.To > 2147483647 {
				return bad("Expected valid page ranges")
			}
		}
	}
	return nil
}

func handle(w http.ResponseWriter, r *http.Request, route, ip, origin string) {
	select {
	case admission <- struct{}{}:
		defer func() { <-admission }()
	default:
		rejected.Add(1)
		w.Header().Set("Retry-After", "15")
		fail(w, 503, "All conversion slots are busy. Retry in 15 seconds.")
		return
	}
	id := uuid()
	p := &progress{id: id, origin: origin, ip: ip}
	p.phase.Store("uploading")
	if ticket := r.Header.Get("X-Conversion-Ticket"); origin != "" && ticket != "" {
		transfers.Store(ticket, p)
		defer transfers.Delete(ticket)
	}
	j := job{progress: p, id: id, route: route, dir: filepath.Join(root, "outputs", id)}
	active.Store(id, true)
	defer active.Delete(id)
	in := filepath.Join(root, "uploads", id)
	if os.Mkdir(in, 0700) != nil {
		fail(w, 500, "Storage unavailable")
		return
	}
	defer os.RemoveAll(in)
	defer os.RemoveAll(j.dir)
	defer os.RemoveAll(filepath.Join(root, "lo-profile-"+id))
	err := j.read(w, r)
	if err == nil {
		err = os.Mkdir(j.dir, 0700)
	}
	if err == nil {
		p.phase.Store("queued")
		err = j.run(r.Context())
	}
	if err != nil {
		var p problem
		switch {
		case errors.As(err, &p):
			fail(w, p.code, p.msg)
		case errors.Is(err, unavailable):
			fail(w, 503, "Conversion queue unavailable. Please try again shortly.")
		case errors.Is(err, context.DeadlineExceeded):
			fail(w, 504, "Conversion timed out")
		case !errors.Is(err, context.Canceled):
			fail(w, 500, "Conversion failed. Check the file and try again.")
		}
		return
	}
	p.phase.Store("downloading")
	if err = j.send(w); err != nil {
		panic(http.ErrAbortHandler)
	}
}
func copyFile(w io.Writer, path string) error {
	f, e := os.Open(path)
	if e != nil {
		return e
	}
	defer f.Close()
	_, e = io.Copy(w, f)
	return e
}

type download struct{ http.ResponseWriter }

func (d download) Write(b []byte) (int, error) {
	http.NewResponseController(d.ResponseWriter).SetWriteDeadline(time.Now().Add(time.Minute))
	return d.ResponseWriter.Write(b)
}
func (j *job) send(w http.ResponseWriter) error {
	h := w.Header()
	name := j.downloadName
	typ := "application/pdf"
	if filepath.Ext(name) == ".zip" {
		typ = "application/zip"
	} else if t := officeTypes[filepath.Ext(name)]; t != "" {
		typ = t
	}
	h.Set("Content-Type", typ)
	h.Set("Content-Disposition", fmt.Sprintf("attachment; filename=%q", name))
	h.Set("X-Original-Name", name)
	stream := download{w}
	if typ != "application/zip" {
		path := j.output
		n := size(path)
		h.Set("Content-Length", strconv.FormatInt(n, 10))
		if j.route == "compress-pdf" {
			original := size(j.input)
			h.Set("X-Original-Size", fmt.Sprint(original))
			h.Set("X-Compressed-Size", fmt.Sprint(n))
			h.Set("X-Savings-Percent", fmt.Sprint(((original-n)*100+original/2)/original))
		}
		return copyFile(stream, path)
	}
	archive, err := zip.OpenReader(j.output)
	if err != nil {
		return err
	}
	defer archive.Close()
	entries := make(map[string]*zip.File, len(archive.File))
	for _, f := range archive.File {
		entries[f.Name] = f
	}
	// Validate the complete archive before committing the first response byte.
	// Copy compressed entries directly, including repeated user selections.
	parts := make([]zip.File, 0, len(j.ranges))
	counts := make(map[pageRange]int)
	for _, v := range j.ranges {
		id := fmt.Sprintf("%d-%d", v.From, v.To)
		src := entries[id+".pdf"]
		if src == nil || src.UncompressedSize64 == 0 {
			return errors.New("missing split output")
		}
		counts[v]++
		part := *src
		part.Name = j.base + "_pages_" + id
		if n := counts[v]; n > 1 {
			part.Name += fmt.Sprintf("_%d", n)
		}
		part.Name += ".pdf"
		parts = append(parts, part)
	}
	z := zip.NewWriter(stream)
	for i := range parts {
		if err := z.Copy(&parts[i]); err != nil {
			return err
		}
	}
	return z.Close()
}

func (j *job) uploadWriter(f io.Writer) io.Writer {
	if j.progress == nil {
		return f
	}
	return io.MultiWriter(f, j.progress)
}
