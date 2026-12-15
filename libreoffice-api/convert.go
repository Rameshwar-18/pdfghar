package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/textproto"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

var settings = map[string]string{"extreme": "/screen", "recommended": "/ebook", "less": "/printer"}
var officeTypes = map[string]string{
	".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
	".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
	".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
}

func isOfficeType(t string) bool {
	for _, v := range officeTypes {
		if v == t {
			return true
		}
	}
	return false
}
func valid(route string) bool {
	switch route {
	case "compress-pdf", "split-pdf", "convert/docx-to-pdf", "convert/doc-to-pdf", "convert/xlsx-to-pdf", "convert/xls-to-pdf", "convert/pptx-to-pdf", "convert/ppt-to-pdf", "convert/html-to-pdf", "convert/pdf-to-pdfa", "convert/pdf-to-docx", "convert/pdf-to-xlsx", "convert/pdf-to-pptx":
		return true
	}
	return false
}
func (j *job) gs(ctx context.Context, out string, options ...string) error {
	c, cancel := context.WithTimeout(ctx, 2*time.Minute)
	defer cancel()
	args := append([]string{"-sDEVICE=pdfwrite", "-dNOPAUSE", "-dBATCH", "-dSAFER"}, options...)
	cmd := exec.CommandContext(c, "gs", append(args, "-sOutputFile="+out, j.input)...)
	cmd.Env = append(workerEnv(), "TMPDIR="+j.dir)
	err := cmd.Run()
	if c.Err() != nil {
		return c.Err()
	}
	if _, failed := err.(*exec.ExitError); failed {
		return bad("Could not process this PDF. Check that it is readable and unlocked.")
	}
	return err
}
func (j *job) convert(ctx context.Context) error {
	ctx, cancel := context.WithTimeout(ctx, 2*time.Minute)
	defer cancel()
	if j.route == "split-pdf" {
		return j.split(ctx)
	}
	suffix := ".pdf"
	out := filepath.Join(j.dir, "document.pdf")
	var err error
	switch j.route {
	case "compress-pdf":
		suffix = "_compressed.pdf"
		err = j.gs(ctx, out, "-dCompatibilityLevel=1.4", "-dPDFSETTINGS="+settings[j.level], "-dCompressFonts=true", "-dSubsetFonts=true", "-dColorImageDownsampleType=/Bicubic", "-dGrayImageDownsampleType=/Bicubic", "-dMonoImageDownsampleType=/Bicubic")
		if size(out) >= size(j.input) {
			out = j.input
		}
	case "convert/pdf-to-pdfa":
		err = j.gs(ctx, out, "-dPDFA=2", "-sColorConversionStrategy=UseDeviceIndependentColor", "-dPDFACompatibilityPolicy=2")
	case "convert/pdf-to-docx", "convert/pdf-to-xlsx", "convert/pdf-to-pptx":
		suffix = "." + strings.TrimPrefix(j.route, "convert/pdf-to-")
		out = filepath.Join(j.dir, "document"+suffix)
		err = j.proxy(ctx, out)
	default:
		err = officePDF(ctx, j, out)
	}
	if err != nil {
		return err
	}
	if size(out) == 0 {
		return errors.New("empty result")
	}
	j.output, j.downloadName = out, j.base+suffix
	return nil
}

// Split once in the PDF engine. Keep user filenames out of the worker.
func (j *job) split(ctx context.Context) error {
	name := "_split.pdf"
	out := "split.pdf"
	if !j.merge {
		if len(j.ranges) == 1 {
			v := j.ranges[0]
			name = fmt.Sprintf("_pages_%d-%d.pdf", v.From, v.To)
		} else {
			name, out = "_split.zip", "parts.zip"
		}
	}
	j.output = filepath.Join(j.dir, out)
	j.downloadName = j.base + name
	if err := j.proxy(ctx, j.output); err != nil {
		return err
	}
	if size(j.output) == 0 {
		return errors.New("empty split result")
	}
	return nil
}

var client = &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}

func (j *job) proxy(ctx context.Context, out string) error {
	f, err := os.Open(j.input)
	if err != nil {
		return err
	}
	defer f.Close()
	var b bytes.Buffer
	m := multipart.NewWriter(&b)
	if j.route == "split-pdf" {
		ranges, err := json.Marshal(j.ranges)
		if err != nil {
			return err
		}
		if err = m.WriteField("ranges", string(ranges)); err != nil {
			return err
		}
		if j.merge {
			if err = m.WriteField("mergeRanges", "true"); err != nil {
				return err
			}
		}
	}
	_, err = m.CreatePart(textproto.MIMEHeader{"Content-Disposition": {`form-data; name="file"; filename="document.pdf"`}, "Content-Type": {"application/pdf"}})
	if err != nil {
		return err
	}
	n := b.Len()
	if err = m.Close(); err != nil {
		return err
	}
	body := io.MultiReader(bytes.NewReader(b.Bytes()[:n]), f, bytes.NewReader(b.Bytes()[n:]))
	req, err := http.NewRequestWithContext(ctx, "POST", python+"/"+j.route, body)
	if err != nil {
		return err
	}
	req.ContentLength = int64(b.Len()) + size(j.input)
	req.Header.Set("Content-Type", m.FormDataContentType())
	res, err := client.Do(req)
	if err != nil {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		return problem{502, "The PDF converter is unavailable. Please try again shortly."}
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		var data struct{ Error string }
		if res.StatusCode >= 400 && json.NewDecoder(io.LimitReader(res.Body, 4096)).Decode(&data) == nil && data.Error != "" {
			return problem{res.StatusCode, data.Error}
		}
		return errors.New("python conversion failed")
	}
	dst, err := os.Create(out)
	if err != nil {
		return err
	}
	_, err = io.Copy(dst, res.Body)
	closeErr := dst.Close()
	if err != nil {
		return err
	}
	return closeErr
}
