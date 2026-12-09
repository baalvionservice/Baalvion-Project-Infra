// Package prepaid decides whether an organization still has paid-for bandwidth.
//
// Unlike the quota flag (which fails open), this gate fails CLOSED: every
// gigabyte is bought from an upstream supplier, so traffic is carried only when
// we can positively confirm that it is paid for and that usage is being charged.
package prepaid

import (
	"context"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/redis/go-redis/v9"
)

// HeartbeatKey is refreshed by the control plane's charging worker. If it
// expires, nobody is debiting balances, so no traffic is allowed.
const HeartbeatKey = "meter:heartbeat"

// An org may use the gateway when its rupee wallet is above zero, or it has a
// current paid subscription with included bandwidth left.
const query = `
SELECT
  COALESCE((SELECT SUM(CASE WHEN entry_type = 'credit' THEN amount ELSE -amount END)
              FROM public.credit_ledger
             WHERE org_id = $1::uuid AND expired = false AND currency = 'INR'), 0) > 0
  OR EXISTS (
    SELECT 1
      FROM public.subscriptions s
      JOIN public.organizations o ON o.id = s.org_id
     WHERE s.org_id = $1::uuid
       AND s.status = 'active'
       AND s.current_period_end > (now() AT TIME ZONE 'UTC')
       AND COALESCE(s.plan_slug, '') <> 'pay-as-you-go'
       AND o.bandwidth_limit_gb * 1073741824::numeric >
           (SELECT COALESCE(SUM(e.included_bytes), 0)
              FROM public.payg_usage_events e
             WHERE e.org_id = s.org_id
               AND e.created_at >= (s.current_period_start AT TIME ZONE 'UTC'))
  )`

type entry struct {
	allowed bool
	until   time.Time
}

// Gate caches each org's answer briefly so a busy customer costs one query per TTL.
type Gate struct {
	ttl    time.Duration
	meter  func(context.Context) bool
	lookup func(context.Context, string) (bool, error)
	now    func() time.Time

	mu    sync.Mutex
	cache map[string]entry
}

// New builds a Gate backed by Postgres (balances) and Redis (worker heartbeat).
func New(pool *pgxpool.Pool, rdb *redis.Client, ttl time.Duration) *Gate {
	return newGate(ttl,
		func(ctx context.Context) bool {
			n, err := rdb.Exists(ctx, HeartbeatKey).Result()
			return err == nil && n == 1
		},
		func(ctx context.Context, org string) (bool, error) {
			// The usage table is tenant-isolated, so read it as this tenant.
			var ok bool
			err := pgx.BeginFunc(ctx, pool, func(tx pgx.Tx) error {
				if _, err := tx.Exec(ctx, "SELECT set_config('app.current_tenant', $1, true)", org); err != nil {
					return err
				}
				return tx.QueryRow(ctx, query, org).Scan(&ok)
			})
			return ok, err
		})
}

func newGate(ttl time.Duration, meter func(context.Context) bool, lookup func(context.Context, string) (bool, error)) *Gate {
	return &Gate{ttl: ttl, meter: meter, lookup: lookup, now: time.Now, cache: map[string]entry{}}
}

// Allowed reports whether the org may move more traffic right now.
func (g *Gate) Allowed(ctx context.Context, org string) bool {
	if org == "" {
		return false
	}
	cctx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	if !g.meter(cctx) {
		return false
	}

	g.mu.Lock()
	e, hit := g.cache[org]
	g.mu.Unlock()
	if hit && g.now().Before(e.until) {
		return e.allowed
	}

	ok, err := g.lookup(cctx, org)
	if err != nil {
		return false // never cached: the next call retries
	}
	g.mu.Lock()
	g.cache[org] = entry{allowed: ok, until: g.now().Add(g.ttl)}
	g.mu.Unlock()
	return ok
}
