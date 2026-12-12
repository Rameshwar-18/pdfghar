package main

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
	"time"
)

// A single serialized, preheated desktop for the 1-vCPU machine.
// Restart on failure, timeout or every 20 documents to bound resident memory.
type desktop struct {
	cmd     *exec.Cmd
	profile string
	in      io.WriteCloser
	replies chan string
	count   int
}

var office = make(chan *desktop, 1)

func startOffice() *desktop {
	d := &desktop{profile: filepath.Join(root, "lo-profile-"+uuid()), replies: make(chan string, 2)}
	if os.Mkdir(d.profile, 0700) != nil {
		return nil
	}
	cmd := exec.Command("python3", "office.py")
	cmd.Env = append(workerEnv(), "HOME="+d.profile, "TMPDIR="+d.profile, "SAL_USE_VCLPLUGIN=svp")
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	d.cmd = cmd
	var err error
	d.in, err = cmd.StdinPipe()
	if err != nil {
		d.stop()
		return nil
	}
	out, err := cmd.StdoutPipe()
	if err != nil || cmd.Start() != nil {
		d.stop()
		return nil
	}
	active.Store(filepath.Base(d.profile)[11:], true)
	go func() {
		defer close(d.replies)
		s := bufio.NewScanner(out)
		for s.Scan() {
			d.replies <- s.Text()
		}
	}()
	select {
	case msg := <-d.replies:
		if msg == "ready" {
			return d
		}
	case <-time.After(25 * time.Second):
	}
	d.stop()
	return nil
}
func (d *desktop) stop() {
	if d.cmd.Process != nil {
		syscall.Kill(-d.cmd.Process.Pid, syscall.SIGKILL)
		d.cmd.Wait()
	}
	os.RemoveAll(d.profile)
	active.Delete(filepath.Base(d.profile)[11:])
}
func warm() {
	d := startOffice()
	if d == nil {
		log.Print("LibreOffice warmup failed, using isolated CLI fallback")
	}
	office <- d
}
func officePDF(ctx context.Context, j *job, out string) error {
	var d *desktop
	select {
	case <-ctx.Done():
		return ctx.Err()
	case d = <-office:
	}
	if d != nil {
		data, _ := json.Marshal([]string{j.input, out})
		if _, err := d.in.Write(append(data, '\n')); err == nil {
			select {
			case msg := <-d.replies:
				if msg == "done" && size(out) > 0 {
					d.count++
					log.Printf("Warm Office conversion %d completed", d.count)
					if d.count >= 20 {
						d.stop()
						go warm()
					} else {
						office <- d
					}
					return nil
				}
			case <-ctx.Done():
			}
		}
		d.stop()
	}
	defer func() { go warm() }()
	if ctx.Err() != nil {
		return ctx.Err()
	}
	log.Print("Retrying with isolated LibreOffice")
	os.Remove(out)
	p := filepath.Join(root, "lo-profile-"+j.id)
	cmd := exec.CommandContext(ctx, "libreoffice", "--headless", "--norestore", "-env:UserInstallation=file://"+p, "--convert-to", "pdf", "--outdir", j.dir, j.input)
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	cmd.Env = append(workerEnv(), "HOME="+j.dir, "TMPDIR="+j.dir)
	cmd.Cancel = func() error { return syscall.Kill(-cmd.Process.Pid, syscall.SIGKILL) }
	if err := cmd.Run(); err != nil || size(out) == 0 {
		return errors.New("office conversion failed")
	}
	return nil
}

// Conversion processes do not need the Redis or service credentials.
func workerEnv() []string {
	return []string{"PATH=" + os.Getenv("PATH"), "LANG=C.UTF-8"}
}
