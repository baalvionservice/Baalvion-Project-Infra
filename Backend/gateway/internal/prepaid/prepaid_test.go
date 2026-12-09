package prepaid

import (
	"context"
	"errors"
	"testing"
	"time"
)

func TestAllowedFailsClosed(t *testing.T) {
	up := func(context.Context) bool { return true }
	down := func(context.Context) bool { return false }
	paid := func(context.Context, string) (bool, error) { return true, nil }
	broken := func(context.Context, string) (bool, error) { return true, errors.New("db down") }

	if newGate(time.Second, down, paid).Allowed(context.Background(), "org") {
		t.Fatal("must refuse when nothing is charging usage")
	}
	if newGate(time.Second, up, broken).Allowed(context.Background(), "org") {
		t.Fatal("must refuse when the balance cannot be read")
	}
	if newGate(time.Second, up, paid).Allowed(context.Background(), "") {
		t.Fatal("must refuse an empty org")
	}
	if !newGate(time.Second, up, paid).Allowed(context.Background(), "org") {
		t.Fatal("must allow a paid org")
	}
}

func TestAllowedCachesBriefly(t *testing.T) {
	balance := true
	calls := 0
	g := newGate(time.Second, func(context.Context) bool { return true },
		func(context.Context, string) (bool, error) { calls++; return balance, nil })
	clock := time.Unix(1000, 0)
	g.now = func() time.Time { return clock }

	g.Allowed(context.Background(), "org")
	balance = false
	if !g.Allowed(context.Background(), "org") || calls != 1 {
		t.Fatalf("expected cached answer, calls=%d", calls)
	}
	clock = clock.Add(2 * time.Second)
	if g.Allowed(context.Background(), "org") {
		t.Fatal("expected refusal once the cache expires")
	}
}
