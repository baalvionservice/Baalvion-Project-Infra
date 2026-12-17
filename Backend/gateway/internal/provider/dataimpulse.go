package provider

import (
	"crypto/sha256"
	"encoding/hex"
	"strings"

	"github.com/baalvion/gateway/internal/model"
)

// dataImpulsePlaceholder, used as "LOGIN{dataimpulse}" in a username template,
// expands to DataImpulse's optional targeting suffix:
// __cr.<country>;sessid.<id>. Either part, or the whole suffix, may be absent.
//
// State, city, ZIP and ASN targeting are deliberately never forwarded: the
// supplier bills them at double rate while the customer pays the normal price.
const dataImpulsePlaceholder = "{dataimpulse}"

func dataImpulseSuffix(d model.Directives, orgID string) string {
	var params []string
	// Only a plain two-letter code is forwarded, so customer input can never
	// add further supplier parameters.
	if c := strings.ToLower(d.Country); isCountryCode(c) {
		params = append(params, "cr."+c)
	}
	if d.Session != "" {
		// Scoped to the organization so two customers who pick the same session
		// name do not share an exit IP.
		sum := sha256.Sum256([]byte(orgID + "\x00" + d.Session))
		params = append(params, "sessid."+hex.EncodeToString(sum[:8]))
	}
	if len(params) == 0 {
		return ""
	}
	return "__" + strings.Join(params, ";")
}

func isCountryCode(s string) bool {
	return len(s) == 2 && s[0] >= 'a' && s[0] <= 'z' && s[1] >= 'a' && s[1] <= 'z'
}
