package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"time"
)

func stats(dir string) (object, int64) {
	var n int
	var bytes int64
	filepath.WalkDir(dir, func(path string, d fs.DirEntry, err error) error {
		if err == nil && d.Type().IsRegular() {
			if info, e := d.Info(); e == nil {
				n++
				bytes += info.Size()
			}
		}
		return nil
	})
	return object{"path": dir, "bytes": bytes, "files": n}, bytes
}
func admin(w http.ResponseWriter, r *http.Request) {
	auth := strings.Fields(r.Header.Get("Authorization"))
	if len(auth) != 2 || !strings.EqualFold(auth[0], "Bearer") {
		fail(w, 401, "Admin sign-in required")
		return
	}
	base, secret := os.Getenv("SUPABASE_URL"), os.Getenv("SUPABASE_SERVICE_ROLE_KEY")
	if base == "" || secret == "" {
		fail(w, 503, "Server-side Supabase is not configured")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()
	req, e := http.NewRequestWithContext(ctx, "GET", strings.TrimRight(base, "/")+"/auth/v1/user", nil)
	if e != nil {
		fail(w, 503, "Could not verify administrator access")
		return
	}
	req.Header.Set("apikey", secret)
	req.Header.Set("Authorization", "Bearer "+auth[1])
	res, e := client.Do(req)
	if e != nil {
		fail(w, 503, "Could not verify administrator access")
		return
	}
	defer res.Body.Close()
	var user struct {
		Meta struct{ Role string } `json:"app_metadata"`
	}
	if res.StatusCode != 200 || json.NewDecoder(io.LimitReader(res.Body, 1<<20)).Decode(&user) != nil || user.Meta.Role != "admin" {
		fail(w, 403, "Administrator access required")
		return
	}
	start := time.Now()
	py := object{"status": "error", "service": "python-api"}
	c, stop := context.WithTimeout(r.Context(), 5*time.Second)
	defer stop()
	if probe, err := http.NewRequestWithContext(c, "GET", python+"/health", nil); err == nil {
		if resp, err := client.Do(probe); err == nil {
			defer resp.Body.Close()
			var details object
			json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&details)
			py["details"] = details
			py["httpStatus"] = resp.StatusCode
			if resp.StatusCode == 200 {
				py["status"] = "ok"
			}
		} else if c.Err() != nil {
			py["status"] = "timeout"
		}
	}
	py["responseTimeMs"] = time.Since(start).Milliseconds()
	up, a := stats(filepath.Join(root, "uploads"))
	out, b := stats(filepath.Join(root, "outputs"))
	var total, rss int64
	data, _ := os.ReadFile("/proc/self/statm")
	fmt.Sscan(string(data), &total, &rss)
	status := "ok"
	if py["status"] != "ok" || !ready(r.Context()) {
		status = "degraded"
	}
	// Preserve the historical wire key for existing dashboards.
	reply(w, 200, object{"status": status, "checkedAt": time.Now().UTC(), "overallResponseTimeMs": time.Since(start).Milliseconds(),
		"metrics": metrics(), "host": hostResources(), "droppedStats": dropped.Load(),
		"nodeApi":   object{"service": "libreoffice-api", "status": "ok", "uptimeSeconds": int(time.Since(started).Seconds()), "memoryMb": rss * int64(os.Getpagesize()) >> 20, "activeJobs": running.Load(), "concurrency": concurrency},
		"pythonApi": py, "storage": object{"uploadDir": up, "outputDir": out, "totalBytes": a + b}})
}

func cpuTicks() (uint64, uint64) {
	raw, _ := os.ReadFile("/proc/stat")
	var user, nice, system, idle, wait, irq, soft, steal uint64
	if n, _ := fmt.Sscanf(string(raw), "cpu %d %d %d %d %d %d %d %d", &user, &nice, &system, &idle, &wait, &irq, &soft, &steal); n != 8 {
		return 0, 0
	}
	return user + nice + system + idle + wait + irq + soft + steal, idle + wait
}

func hostResources() object {
	result := object{}
	total, idle := cpuTicks()
	raw, _ := os.ReadFile("/proc/meminfo")
	var ram, available uint64
	for _, line := range strings.Split(string(raw), "\n") {
		if strings.HasPrefix(line, "MemTotal:") {
			fmt.Sscanf(line, "MemTotal: %d", &ram)
		}
		if strings.HasPrefix(line, "MemAvailable:") {
			fmt.Sscanf(line, "MemAvailable: %d", &available)
		}
	}
	if ram >= available && available > 0 {
		result["ramTotal"], result["ramUsed"] = ram*1024, (ram-available)*1024
	}
	var disk syscall.Statfs_t
	if syscall.Statfs("/", &disk) == nil && disk.Blocks > 0 {
		result["diskTotal"], result["diskUsed"] = disk.Blocks*uint64(disk.Bsize), (disk.Blocks-disk.Bfree)*uint64(disk.Bsize)
	}
	time.Sleep(250 * time.Millisecond)
	t, i := cpuTicks()
	if total > 0 && t > total && i >= idle && i-idle <= t-total {
		result["cpuPercent"] = 100 - float64(i-idle)*100/float64(t-total)
	}
	return result
}
