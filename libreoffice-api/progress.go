package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"sync"
	"sync/atomic"
	"time"

	"github.com/redis/go-redis/v9"
)

// Bound temporary storage even while clients are uploading or downloading.
var admission = make(chan struct{}, concurrency+number("QUEUE_MAX_WAITING", 5))
var transfers sync.Map
var completed, failures, elapsedMs, rejected atomic.Int64

type progress struct {
	id, origin, ip string
	received       atomic.Int64
	phase          atomic.Value
}

func (p *progress) Write(b []byte) (int, error) {
	p.received.Add(int64(len(b)))
	return len(b), nil
}

func status(w http.ResponseWriter, r *http.Request, ip, origin string) {
	value, ok := transfers.Load(r.Header.Get("X-Conversion-Ticket"))
	if !ok || origin == "" || value.(*progress).origin != origin || value.(*progress).ip != ip {
		fail(w, 404, "No active upload")
		return
	}
	p := value.(*progress)
	phase := p.phase.Load()
	result := object{"phase": phase, "received": p.received.Load()}
	if phase == "queued" && db != nil {
		ctx, cancel := context.WithTimeout(r.Context(), time.Second)
		defer cancel()
		if n, e := db.LPos(ctx, queueName, p.id, redis.LPosArgs{}).Result(); e == nil {
			result["position"] = n + 1
		}
	}
	reply(w, 200, result)
}

func record(route string, start time.Time, err error) {
	ms := time.Since(start).Milliseconds()
	outcome := "success"
	if errors.Is(err, context.Canceled) {
		outcome = "cancelled"
	} else if err != nil {
		outcome = "failed"
		failures.Add(1)
	} else {
		elapsedMs.Add(ms)
		completed.Add(1)
	}
	log.Printf("route=%s outcome=%s conversion_ms=%d", route, outcome, ms)
	if outcome != "cancelled" {
		queueStatistic(route, ms, err == nil)
	}
}

var cpu atomic.Int64

func sampleResources() {
	// Linux cgroup v2 includes LibreOffice subprocesses.
	var last int64
	prev := time.Now()
	for {
		data, e := os.ReadFile("/sys/fs/cgroup/cpu.stat")
		var usage int64
		if _, err := fmt.Sscanf(string(data), "usage_usec %d", &usage); e != nil || err != nil {
			return
		}
		now := time.Now()
		if last > 0 {
			cpu.Store((usage - last) * 100 / now.Sub(prev).Microseconds())
			log.Printf("api_metrics %v", metrics())
		}
		last, prev = usage, now
		time.Sleep(30 * time.Second)
	}
}
func metrics() object {
	var mem int64
	data, _ := os.ReadFile("/sys/fs/cgroup/memory.current")
	fmt.Sscan(string(data), &mem)
	n := completed.Load()
	return object{"cpuPercent": cpu.Load(), "containerMB": mem >> 20, "inFlight": len(admission), "capacity": cap(admission), "completed": n, "failed": failures.Load(), "rejected": rejected.Load(), "averageMs": elapsedMs.Load() / max(n, 1)}
}
