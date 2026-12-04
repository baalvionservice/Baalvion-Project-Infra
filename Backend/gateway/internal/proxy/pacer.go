package proxy

import (
	"sync"
	"time"
)

// Pacer caps each organization's throughput across all of its connections.
// Usage is charged a moment after it happens, so the cap bounds how much a
// customer can move beyond what was paid for before being cut off.
type Pacer struct {
	perSec float64
	mu     sync.Mutex
	next   map[string]time.Time
}

// pacerBurst lets short transfers run at full speed.
const pacerBurst = 200 * time.Millisecond

// NewPacer returns nil (no limit) when bytesPerSec is not positive.
func NewPacer(bytesPerSec int64) *Pacer {
	if bytesPerSec <= 0 {
		return nil
	}
	return &Pacer{perSec: float64(bytesPerSec), next: map[string]time.Time{}}
}

// reserve books n bytes for org and returns how long to wait before sending them.
func (p *Pacer) reserve(org string, n int, now time.Time) time.Duration {
	p.mu.Lock()
	defer p.mu.Unlock()
	at := p.next[org]
	if floor := now.Add(-pacerBurst); at.Before(floor) {
		at = floor
	}
	at = at.Add(time.Duration(float64(n) / p.perSec * float64(time.Second)))
	p.next[org] = at
	return at.Sub(now)
}

// Wait blocks until org may send n more bytes.
func (p *Pacer) Wait(org string, n int) {
	if p == nil {
		return
	}
	if d := p.reserve(org, n, time.Now()); d > 0 {
		time.Sleep(d)
	}
}
