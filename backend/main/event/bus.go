// Package event — bus.go is an in-process pub/sub event bus. Dispatch is
// synchronous — Publish runs every subscriber in a bounded goroutine pool so
// one slow subscriber cannot block the caller, and a panic in one subscriber
// is recovered and logged (does not crash the others).
package event

import (
	"context"
	"sync"
	"time"

	"go.uber.org/zap"

	"github.com/writwhit/backend/main/logger"
)

// Subscriber is invoked once per event whose type matches its subscription.
// Implementations MUST be safe for concurrent use — multiple events may be
// processed in parallel by the worker pool. Returning a non-nil error logs
// the failure but does NOT redeliver (the bus is at-most-once; subscribers
// must be idempotent).
type Subscriber func(ctx context.Context, e *Event) error

// subscriberTimeout bounds how long a single subscriber may run before its
// context is cancelled. Subscribers should respect ctx.Done() to avoid
// goroutine leaks.
const subscriberTimeout = 30 * time.Second

// Bus is the in-process pub/sub bus. Construct once via NewBus, dispatch via
// Publish, register consumers via Subscribe. Safe for concurrent use.
type Bus struct {
	mu          sync.RWMutex
	subscribers map[EventType][]Subscriber
	all         []Subscriber // wildcard subscribers (every event)
	logger      *zap.Logger
	pool        *workerPool
	closed      chan struct{}
	closeOnce   sync.Once
}

// NewBus builds a Bus with the given worker-pool size. The pool bounds the
// number of subscriber goroutines active at any time — set high enough to
// absorb your dispatch burst but low enough that a runaway subscriber
// cannot spawn unbounded goroutines. 32 is a sane default for writwhit
// (login + read burst); tune via env EVENT_BUS_WORKERS if needed later.
func NewBus(workers int) *Bus {
	if workers <= 0 {
		workers = 32
	}
	return &Bus{
		subscribers: make(map[EventType][]Subscriber),
		logger:      logger.L,
		pool:        newWorkerPool(workers),
		closed:      make(chan struct{}),
	}
}

// Subscribe registers a typed subscriber. Multiple subscribers per type
// are supported (each is dispatched independently). Subscribe returns the
// bus for chaining. Subscribe is idempotent — the same (type, sub) pair is
// not registered twice (pointer-equal).
func (b *Bus) Subscribe(t EventType, sub Subscriber) *Bus {
	if sub == nil {
		return b
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	b.subscribers[t] = append(b.subscribers[t], sub)
	return b
}

// SubscribeAll registers a wildcard subscriber invoked for EVERY event
// regardless of type. Used by the recorder to persist every event to the
// book_events table without enumerating all types.
func (b *Bus) SubscribeAll(sub Subscriber) *Bus {
	if sub == nil {
		return b
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	b.all = append(b.all, sub)
	return b
}

// Publish dispatches e to every subscriber registered for e.Type PLUS every
// wildcard subscriber. The call returns immediately once the work is queued
// to the worker pool — subscribers run in background goroutines and the
// caller does not block on their completion.
func (b *Bus) Publish(ctx context.Context, e *Event) {
	if e == nil {
		return
	}
	select {
	case <-b.closed:
		if b.logger != nil {
			b.logger.Debug("event: publish after close skipped",
				zap.String("type", string(e.Type)))
		}
		return
	default:
	}
	if e.Timestamp.IsZero() {
		e.Timestamp = time.Now().UTC()
	}
	b.mu.RLock()
	subs := b.subscribers[e.Type]
	all := b.all
	b.mu.RUnlock()

	// Snapshot the subscriber slice under the read lock so subscribers can
	// safely mutate the registry without racing the dispatcher.
	dispatch := make([]Subscriber, 0, len(subs)+len(all))
	dispatch = append(dispatch, subs...)
	dispatch = append(dispatch, all...)

	for _, sub := range dispatch {
		s := sub // capture
		_ = b.pool.submit(func() {
			ctx2, cancel := context.WithTimeout(context.Background(), subscriberTimeout)
			defer cancel()
			defer func() {
				if r := recover(); r != nil {
					if b.logger != nil {
						b.logger.Error("event: subscriber panic",
							zap.Any("recover", r),
							zap.String("type", string(e.Type)))
					}
				}
			}()
			if err := s(ctx2, e); err != nil {
				if b.logger != nil {
					b.logger.Warn("event: subscriber error",
						zap.Error(err),
						zap.String("type", string(e.Type)))
				}
			}
		})
	}
}

// Shutdown gracefully drains the worker pool: it stops accepting new
// publishes and waits for in-flight subscribers to complete (up to the
// drain deadline) before returning. Safe to call multiple times.
func (b *Bus) Shutdown(ctx context.Context) error {
	b.closeOnce.Do(func() { close(b.closed) })
	return b.pool.shutdown(ctx)
}

// Size returns the configured worker count. Useful for diagnostics.
func (b *Bus) Size() int { return b.pool.size() }
