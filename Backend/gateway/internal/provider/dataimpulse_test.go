package provider

import (
	"strings"
	"testing"

	"github.com/baalvion/gateway/internal/model"
)

func TestDataImpulseUsername(t *testing.T) {
	const tmpl = "mylogin{dataimpulse}"
	cases := []struct {
		name string
		d    model.Directives
		want string
	}{
		{"no targeting", model.Directives{}, "mylogin"},
		{"country", model.Directives{Country: "US"}, "mylogin__cr.us"},
		{"any country is not forwarded", model.Directives{Country: "any"}, "mylogin"},
		{"costlier targeting is dropped", model.Directives{Country: "de", State: "x", City: "berlin", ASN: 7922}, "mylogin__cr.de"},
		{"injection through country", model.Directives{Country: "us;city.berlin"}, "mylogin"},
	}
	for _, c := range cases {
		if got := formatUsername(tmpl, c.d, "org-a"); got != c.want {
			t.Errorf("%s: got %q want %q", c.name, got, c.want)
		}
	}
}

func TestDataImpulseSession(t *testing.T) {
	const tmpl = "mylogin{dataimpulse}"
	d := model.Directives{Country: "in", Session: "abc;city.berlin"}
	a := formatUsername(tmpl, d, "org-a")
	if !strings.HasPrefix(a, "mylogin__cr.in;sessid.") || strings.Contains(a, "city") {
		t.Fatalf("unexpected username %q", a)
	}
	if a != formatUsername(tmpl, d, "org-a") {
		t.Fatal("same organization and session must keep the same id")
	}
	if a == formatUsername(tmpl, d, "org-b") {
		t.Fatal("organizations must not share a session id")
	}
	only := formatUsername(tmpl, model.Directives{Session: "s1"}, "org-a")
	if !strings.HasPrefix(only, "mylogin__sessid.") {
		t.Fatalf("unexpected username %q", only)
	}
}

func TestPlaceholderTemplateStillWorks(t *testing.T) {
	got := formatUsername("u-country-{country}-session-{session}", model.Directives{Country: "us", Session: "s1"}, "org-a")
	if got != "u-country-us-session-s1" {
		t.Fatalf("got %q", got)
	}
}
