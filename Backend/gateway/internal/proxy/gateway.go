package proxy

import (
	"context"
	"errors"
	"net"
	"strconv"
	"time"

	"github.com/baalvion/gateway/internal/auth"
	"github.com/baalvion/gateway/internal/enforce"
	"github.com/baalvion/gateway/internal/metering"
	"github.com/baalvion/gateway/internal/metrics"
	"github.com/baalvion/gateway/internal/model"
	"github.com/baalvion/gateway/internal/orchestrator"
	"github.com/baalvion/gateway/internal/provider"
	"github.com/baalvion/gateway/internal/quota"
	"github.com/baalvion/gateway/internal/ratelimit"
	"github.com/baalvion/gateway/internal/security"
	"github.com/baalvion/gateway/internal/session"
)

var (
	ErrBlockedDest   = errors.New("destination blocked")
	ErrConcurrency   = errors.New("concurrency limit reached")
	ErrRateLimited   = errors.New("rate limit exceeded")
	ErrUpstreamDial  = errors.New("no upstream available")
	ErrQuotaExceeded = errors.New("quota exhausted")
	ErrEnforced      = errors.New("blocked by enforcement")
	ErrGeoRestricted = errors.New("geo restricted")
)

// Gateway holds the shared data-plane dependencies used by both the HTTP/CONNECT
// and SOCKS5 servers.
type Gateway struct {
	Auth         *auth.Authenticator
	Orchestrator *orchestrator.Orchestrator
	Sessions     *session.Allocator
	Meter        *metering.Emitter
	Limiter      *ratelimit.Limiter
	Guard        *security.Guard
	Quota        *quota.Checker
	Enforce      *enforce.Checker
	Idle         time.Duration
	// Credit says whether an org still has paid-for bandwidth. It is consulted
	// before dialing and again while a tunnel is open.
	Credit CreditGate
	// MeterInterval is how often an open tunnel reports usage and re-checks credit.
	MeterInterval time.Duration
	// Pace caps each org's throughput (nil = unlimited).
	Pace *Pacer
}

// CreditGate is satisfied by *prepaid.Gate.
type CreditGate interface {
	Allowed(ctx context.Context, org string) bool
}

// authorizeAndDial runs SSRF, concurrency, rate, geo-session and routing checks
// and returns a live upstream connection plus a release func to call when done.
func (g *Gateway) authorizeAndDial(ctx context.Context, ac model.AuthContext, dirs model.Directives, host string, port int, clientIP string) (*provider.UpstreamConnection, func(), error) {
	if err := g.Guard.CheckDestination(host); err != nil {
		return nil, nil, ErrBlockedDest
	}

	// Threat intelligence — block known malware/phishing/botnet/sanctioned dests.
	if cat, blocked := g.Enforce.DestinationBlocked(ctx, host); blocked {
		metrics.BlockedDestinations.WithLabelValues(cat).Inc()
		return nil, nil, ErrBlockedDest
	}

	// Quota gate — consulted BEFORE any upstream connection (Redis flag set by
	// the billing/metering service). Fails open on Redis trouble.
	if g.Quota.Blocked(ctx, ac.OrgID) {
		metrics.QuotaDenials.Inc()
		return nil, nil, ErrQuotaExceeded
	}

	// Prepaid gate — fails CLOSED: unpaid bandwidth is never bought upstream.
	if g.Credit == nil || !g.Credit.Allowed(ctx, ac.OrgID) {
		metrics.QuotaDenials.Inc()
		return nil, nil, ErrQuotaExceeded
	}

	// Trust & Safety enforcement — org sanctions (suspend/ban/geo).
	if d := g.Enforce.Org(ctx, ac.OrgID); d.Blocked {
		metrics.EnforcementBlocks.WithLabelValues("org_blocked").Inc()
		return nil, nil, ErrEnforced
	} else if !d.GeoAllowed(dirs.Country) {
		metrics.EnforcementBlocks.WithLabelValues("geo_restricted").Inc()
		return nil, nil, ErrGeoRestricted
	}

	limits := ratelimit.Limits(ac.Plan)

	if !g.Limiter.AllowRPM(ctx, "proxy:"+ac.OrgID, limits.RequestsPerMin, time.Minute) {
		return nil, nil, ErrRateLimited
	}

	ok, _ := g.Limiter.AcquireConcurrency(ctx, ac.OrgID, limits.Concurrency)
	if !ok {
		return nil, nil, ErrConcurrency
	}
	release := func() { g.Limiter.ReleaseConcurrency(context.Background(), ac.OrgID) }

	req := model.ProxyRequest{
		Auth:       ac,
		Directives: dirs,
		DestHost:   host,
		DestPort:   port,
		Network:    "tcp",
		ClientIP:   clientIP,
	}

	preferred := ""
	if dirs.Rotation == "sticky" {
		if alloc, ok := g.Sessions.Get(ctx, ac.OrgID, dirs.Session); ok {
			preferred = alloc.Provider
		}
	}

	upstream, err := g.Orchestrator.Dial(ctx, req, preferred)
	if err != nil {
		release()
		return nil, nil, ErrUpstreamDial
	}

	if dirs.Rotation == "sticky" && dirs.Session != "" {
		g.Sessions.Pin(ctx, ac.OrgID, dirs.Session, session.Allocation{
			Provider: upstream.Provider, Country: dirs.Country, ExitIP: upstream.ExitIP,
		})
	}
	return upstream, release, nil
}

// finishTunnel streams data, records metrics, emits a metering event, and
// releases resources. It takes ownership of both connections.
// counters carries bytes already sent upstream before streaming began; with
// downloadOnly nothing more is accepted from the client (plain HTTP requests).
func (g *Gateway) finishTunnel(client net.Conn, upstream *provider.UpstreamConnection, ac model.AuthContext, dirs model.Directives, host string, protocol string, start time.Time, release func(), counters *Counters, downloadOnly bool) {
	metrics.ActiveConnections.Inc()
	defer metrics.ActiveConnections.Dec()
	defer release()
	defer upstream.Conn.Close()

	if counters == nil {
		counters = &Counters{}
	}
	report := func(bytesIn, bytesOut int64) {
		g.Meter.Emit(model.MeterEvent{
			Ts:        time.Now(),
			OrgID:     ac.OrgID,
			APIKeyID:  ac.APIKeyID,
			SessionID: dirs.Session,
			Provider:  upstream.Provider,
			Country:   dirs.Country,
			DestHost:  host,
			BytesIn:   bytesIn,
			BytesOut:  bytesOut,
			LatencyMs: time.Since(start).Milliseconds(),
			Success:   true,
		})
	}
	stop := make(chan struct{})
	done := make(chan struct{})
	var sentIn, sentOut int64
	go func() {
		defer close(done)
		g.watchTunnel(stop, ac.OrgID, counters, func(in, out int64) {
			report(in-sentIn, out-sentOut)
			sentIn, sentOut = in, out
		}, func() {
			metrics.QuotaDenials.Inc()
			_ = client.Close()
			_ = upstream.Conn.Close()
		})
	}()

	pace := func(n int) { g.Pace.Wait(ac.OrgID, n) }
	if downloadOnly {
		Download(client, upstream.Conn, g.Idle, counters, pace)
	} else {
		Tunnel(client, upstream.Conn, g.Idle, counters, pace)
	}
	close(stop)
	<-done
	bytesOut, bytesIn := counters.Up.Load(), counters.Down.Load()

	metrics.BytesTransferred.WithLabelValues("out", upstream.Provider).Add(float64(bytesOut))
	metrics.BytesTransferred.WithLabelValues("in", upstream.Provider).Add(float64(bytesIn))
	metrics.ProxyRequests.WithLabelValues(upstream.Provider, protocol, "success").Inc()

	g.Limiter.AddBandwidth(context.Background(), ac.OrgID, bytesIn+bytesOut, 0, time.Hour)
	g.Sessions.Refresh(context.Background(), ac.OrgID, dirs.Session)

	// Whatever the watcher has not reported yet.
	if bytesIn > sentIn || bytesOut > sentOut {
		report(bytesIn-sentIn, bytesOut-sentOut)
	}
}

// meterChunk forces an early report on fast tunnels, bounding unpaid traffic.
const meterChunk = 4 << 20

// watchTunnel reports usage while a tunnel is open and cuts it when the org runs
// out of credit. report receives running totals.
func (g *Gateway) watchTunnel(stop <-chan struct{}, org string, c *Counters, report func(in, out int64), cut func()) {
	interval := g.MeterInterval
	if interval <= 0 {
		interval = time.Second
	}
	tick := time.NewTicker(interval / 8)
	defer tick.Stop()
	last := time.Now()
	var seen int64
	for {
		select {
		case <-stop:
			return
		case <-tick.C:
			in, out := c.Down.Load(), c.Up.Load()
			due := time.Since(last) >= interval
			if !due && in+out-seen < meterChunk {
				continue
			}
			last = time.Now()
			if in+out > seen {
				report(in, out)
				seen = in + out
			}
			if g.Credit == nil || !g.Credit.Allowed(context.Background(), org) {
				cut()
				return
			}
		}
	}
}

func clientIPOf(conn net.Conn) string {
	if h, _, err := net.SplitHostPort(conn.RemoteAddr().String()); err == nil {
		return h
	}
	return ""
}

func atoiPort(s string, def int) int {
	if n, err := strconv.Atoi(s); err == nil && n > 0 && n < 65536 {
		return n
	}
	return def
}
