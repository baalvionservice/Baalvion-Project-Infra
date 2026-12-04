package proxy

import (
	"testing"
	"time"
)

func TestPacerSharesRatePerOrg(t *testing.T) {
	p := NewPacer(1_000_000)
	now := time.Unix(1000, 0)
	if d := p.reserve("a", 100_000, now); d > 0 {
		t.Fatalf("a short burst should not wait, got %v", d)
	}
	// Two more connections of the same org queue behind each other.
	p.reserve("a", 1_000_000, now)
	if d := p.reserve("a", 1_000_000, now); d < 1800*time.Millisecond {
		t.Fatalf("expected the org to be held to its rate, got %v", d)
	}
	if d := p.reserve("b", 100_000, now); d > 0 {
		t.Fatalf("another org must be unaffected, got %v", d)
	}
	if NewPacer(0) != nil {
		t.Fatal("zero means unlimited")
	}
}
