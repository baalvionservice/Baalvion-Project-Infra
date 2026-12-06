'use strict';

const REASON = {
    demo_workspace: 'Demo account',
    on_do_not_contact_list: 'On a do-not-contact list',
    lead_closed: 'The lead is closed',
    duplicate_not_reviewed: 'Possible duplicate waiting for review',
    duplicate_lead: 'Confirmed duplicate',
    no_consent: 'No consent on record',
    opted_out: 'Opted out',
    no_phone: 'No phone number',
    time_zone_unknown: 'Time zone not known for this number',
    quiet_hours: 'Outside calling hours',
    compliance_not_approved: 'Phone calls are not approved yet',
    on_preference_register: 'On the do-not-disturb register',
    preference_check_missing: 'No recent do-not-disturb check',
};

const reasons = (blockers) => blockers.map((b) => REASON[b] ?? b).join('; ');

// Used only until calls of this campaign have measured lengths of their own.
const ASSUMED_SECONDS = 120;

/** How long the rest would take with every line busy. An estimate, and said to be one. */
function estimate({ remaining, lines, averageSeconds }) {
    if (!remaining) return null;
    const seconds = averageSeconds ?? ASSUMED_SECONDS;
    return { minutes: Math.max(1, Math.ceil((remaining * seconds) / lines / 60)), secondsPerCall: Math.round(seconds), measured: averageSeconds !== null };
}

module.exports = { reasons, estimate, ASSUMED_SECONDS };
