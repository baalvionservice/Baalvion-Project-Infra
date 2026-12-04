package proxy

import (
	"net"
	"sync"
	"sync/atomic"
	"time"
)

// 32KiB pooled buffers keep per-connection allocations near zero at high
// concurrency (target: 10k+ simultaneous tunnels).
var bufPool = sync.Pool{New: func() any { b := make([]byte, 32*1024); return &b }}

type halfCloser interface{ CloseWrite() error }

// Counters holds a tunnel's live byte totals: Up is client→upstream, Down is
// upstream→client.
type Counters struct{ Up, Down atomic.Int64 }

// Tunnel streams bytes bidirectionally between client and upstream until either
// side closes or goes idle, counting into c as it goes.
func Tunnel(client, upstream net.Conn, idle time.Duration, c *Counters, pace func(int)) {
	var wg sync.WaitGroup
	wg.Add(2)

	go func() { defer wg.Done(); copyDir(upstream, client, idle, &c.Up, pace) }()
	go func() { defer wg.Done(); copyDir(client, upstream, idle, &c.Down, pace) }()

	wg.Wait()
}

// Download streams only upstream→client.
func Download(client, upstream net.Conn, idle time.Duration, c *Counters, pace func(int)) {
	copyDir(client, upstream, idle, &c.Down, pace)
}

func copyDir(dst, src net.Conn, idle time.Duration, counter *atomic.Int64, pace func(int)) {
	bufp := bufPool.Get().(*[]byte)
	buf := *bufp
	defer bufPool.Put(bufp)

	for {
		if idle > 0 {
			_ = src.SetReadDeadline(time.Now().Add(idle))
		}
		n, rerr := src.Read(buf)
		if n > 0 {
			counter.Add(int64(n))
			if pace != nil {
				pace(n)
			}
			if _, werr := dst.Write(buf[:n]); werr != nil {
				break
			}
		}
		if rerr != nil {
			break
		}
	}
	// Signal EOF downstream so the peer can finish gracefully.
	if hc, ok := dst.(halfCloser); ok {
		_ = hc.CloseWrite()
	} else {
		_ = dst.SetReadDeadline(time.Now())
	}
}
