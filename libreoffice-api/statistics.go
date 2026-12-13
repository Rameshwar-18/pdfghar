package main

import (
	"bytes"
	"context"
	"encoding/json"
	"log"
	"net/http"
	"os"
	"strings"
	"sync/atomic"
	"time"
)

// An allowlisted route, never a job or request, crosses the statistics boundary.
type statistic struct {
	ID       string    `json:"id"`
	Route    string    `json:"job_type"`
	Status   string    `json:"status"`
	Duration int64     `json:"processing_time_ms"`
	Created  time.Time `json:"created_at"`
}

var reports chan statistic
var dropped atomic.Int64

func queueStatistic(route string, ms int64, success bool) {
	if reports == nil || !valid(route) {
		return
	}
	status := "failed"
	if success {
		status = "completed"
	}
	select {
	case reports <- statistic{uuid(), strings.TrimPrefix(route, "convert/"), status, ms, time.Now().UTC()}:
	default:
		dropped.Add(1)
		log.Print("Statistics queue full")
	}
}

func startStatistics() {
	base, key := strings.TrimRight(os.Getenv("SUPABASE_URL"), "/"), os.Getenv("SUPABASE_SERVICE_ROLE_KEY")
	if !strings.HasPrefix(base, "https://") || key == "" {
		return
	}
	reports = make(chan statistic, 128)
	go func() {
		for event := range reports {
			if !postStatistic(base, key, event) {
				time.Sleep(time.Second)
				if !postStatistic(base, key, event) {
					dropped.Add(1)
					log.Print("Could not save conversion statistic")
				}
			}
		}
	}()
}

func postStatistic(base, key string, event statistic) bool {
	payload, err := json.Marshal(event)
	if err != nil {
		return false
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, "POST", base+"/rest/v1/file_processing_jobs", bytes.NewReader(payload))
	if err != nil {
		return false
	}
	req.Header.Set("apikey", key)
	if !strings.HasPrefix(key, "sb_secret_") {
		req.Header.Set("Authorization", "Bearer "+key)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Prefer", "resolution=ignore-duplicates,return=minimal")
	res, err := client.Do(req)
	if err != nil {
		return false
	}
	defer res.Body.Close()
	if res.StatusCode/100 != 2 {
		log.Printf("Statistics HTTP status %d", res.StatusCode)
		return false
	}
	return true
}
