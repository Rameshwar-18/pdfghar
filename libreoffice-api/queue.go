package main

import (
	"context"
	"errors"
	"log"
	"os"
	"sync"
	"sync/atomic"
	"time"

	"github.com/redis/go-redis/v9"
)

var (
	db          *redis.Client
	queueName   = "pdfghar:pending:" + uuid()
	pending     sync.Map
	running     atomic.Int32
	concurrency = number("QUEUE_CONCURRENCY", 1)
	slots       = make(chan struct{}, concurrency)
	unavailable = errors.New("conversion queue unavailable")
)

func ready(ctx context.Context) bool {
	if db == nil {
		return true
	}
	c, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()
	return db.Ping(c).Err() == nil
}
func initQueue() {
	addr := os.Getenv("REDIS_URL")
	if addr == "" {
		return
	}
	opts, err := redis.ParseURL(addr)
	if err != nil {
		log.Fatal("Invalid Redis URL")
	}
	if pw := os.Getenv("REDIS_PASSWORD"); pw != "" {
		opts.Password = pw
	}
	opts.ContextTimeoutEnabled = true
	db = redis.NewClient(opts)
	for i := 0; i < concurrency; i++ {
		go worker()
	}
}

// A conversion belongs to its live HTTP connection. Only opaque identifiers
// enter Redis. An expired instance cannot hand stale files to a new worker.
type work struct {
	start chan struct{}
	done  chan struct{}
}

func worker() {
	for {
		ids, err := db.BLPop(context.Background(), 5*time.Second, queueName).Result()
		if err != nil {
			if err != redis.Nil {
				time.Sleep(time.Second)
			}
			continue
		}
		if v, ok := pending.LoadAndDelete(ids[1]); ok {
			w := v.(*work)
			close(w.start)
			<-w.done
		}
	}
}
func (j *job) run(ctx context.Context) error {
	// Return before Nginx's 300-second upstream deadline, including queue time.
	ctx, cancel := context.WithTimeout(ctx, 280*time.Second)
	defer cancel()
	if db != nil {
		w := &work{make(chan struct{}), make(chan struct{})}
		pending.Store(j.id, w)
		defer func() {
			if _, waiting := pending.LoadAndDelete(j.id); waiting {
				cleanup, stop := context.WithTimeout(context.Background(), time.Second)
				defer stop()
				db.LRem(cleanup, queueName, 1, j.id)
			}
		}()
		defer close(w.done)
		_, err := db.TxPipelined(ctx, func(p redis.Pipeliner) error {
			p.RPush(ctx, queueName, j.id)
			p.Expire(ctx, queueName, 11*time.Minute)
			return nil
		})
		if err != nil {
			return unavailable
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-w.start:
		}
	} else {
		select {
		case <-ctx.Done():
			return ctx.Err()
		case slots <- struct{}{}:
		}
		defer func() { <-slots }()
	}
	if err := ctx.Err(); err != nil {
		return err
	}
	running.Add(1)
	defer running.Add(-1)
	if j.progress != nil {
		j.progress.phase.Store("converting")
	}
	start := time.Now()
	err := j.convert(ctx)
	record(j.route, start, err)
	return err
}
