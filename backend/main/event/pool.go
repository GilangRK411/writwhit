// Package event — pool.go is a bounded goroutine worker pool used by the bus
// to dispatch events to subscribers without spawning unbounded goroutines.
//
// The pool is intentionally simple: a buffered channel acts as a job queue,
// a fixed number of worker goroutines drain it. Submit never blocks (the
// queue is sized generously; if it ever fills, jobs are dropped with a log
// warning rather than blocking the publisher — event dispatch is best-
// effort, not mission-critical, and the recorder is append-only so a
// dropped event is recoverable from the source-of-truth tables).
package event

import (
	"context"
	"sync"

	"go.uber.org/zap"

	"github.com/writwhit/backend/main/logger"
)

// jobQueueSize is the buffer depth of the dispatcher queue. At 1024 with
// 32 workers, the pool can absorb ~1k events in flight before dropping.
// Tune up if your dispatch burst exceeds this.
const jobQueueSize = 1024

// workerPool is a fixed-size goroutine pool. Construct via newWorkerPool,
// submit closures via submit, drain via shutdown.
type workerPool struct {
	jobs    chan func()
	wg      sync.WaitGroup
	workers int
	once    sync.Once
}

// newWorkerPool spawns n workers draining a shared job channel.
func newWorkerPool(n int) *workerPool {
	p := &workerPool{
		jobs:    make(chan func(), jobQueueSize),
		workers: n,
	}
	for i := 0; i < n; i++ {
		p.wg.Add(1)
		go p.loop()
	}
	return p
}

// loop is the worker main loop. It drains jobs until the channel is closed.
func (p *workerPool) loop() {
	defer p.wg.Done()
	for job := range p.jobs {
		if job != nil {
			job()
		}
	}
}

// submit enqueues a job. If the queue is full the job is dropped with a log
// warning (best-effort dispatch — see package doc).
func (p *workerPool) submit(job func()) bool {
	if p == nil {
		return false
	}
	select {
	case p.jobs <- job:
		return true
	default:
		// Queue full — drop. We log via the package-level logger so this
		// surfaces without needing a Bus receiver.
		if l := logger.L; l != nil {
			l.Warn("event: worker pool queue full, dropping event",
				zap.Int("workers", p.workers),
				zap.Int("queue_size", jobQueueSize))
		}
		return false
	}
}

// shutdown closes the job channel and waits for in-flight workers to
// finish. The ctx deadline bounds the wait; once it elapses, remaining
// workers are abandoned (they will finish their current job but no new
// jobs are accepted).
func (p *workerPool) shutdown(ctx context.Context) error {
	p.once.Do(func() { close(p.jobs) })
	done := make(chan struct{})
	go func() {
		p.wg.Wait()
		close(done)
	}()
	select {
	case <-done:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

// size returns the configured worker count.
func (p *workerPool) size() int {
	if p == nil {
		return 0
	}
	return p.workers
}
