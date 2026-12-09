'use strict';
const { CLOSED } = require('./stages');
const { isOpen, nextOpen } = require('./contactWindow');

const PHONE_CHANNELS = ['voice', 'whatsapp', 'sms'];

/**
 * The person's own time zone. The workspace's zone is only assumed for numbers from the
 * workspace's country: guessing for a foreign number could ring someone at night.
 */
function timeZoneFor(workspace, lead, channel) {
    if (lead.timezone) return lead.timezone;
    if (!PHONE_CHANNELS.includes(channel)) return workspace.timezone;
    return lead.phone?.startsWith(`+${workspace.defaultCallingCode}`) ? workspace.timezone : null;
}

/**
 * The single answer to "may this person be contacted on this channel right now?".
 * Anything that sends or dials must ask here first.
 */
function evaluate({ workspace, lead, channel, consent, suppressed, compliance, now }) {
    const blockers = [];
    if (workspace.isDemo) blockers.push('demo_workspace');
    if (suppressed) blockers.push('on_do_not_contact_list');
    if (CLOSED.includes(lead.stage)) blockers.push('lead_closed');
    if (lead.duplicateReview === 'pending') blockers.push('duplicate_not_reviewed');
    if (lead.duplicateReview === 'duplicate') blockers.push('duplicate_lead');
    if (consent[channel].status === 'unknown') blockers.push('no_consent');
    if (consent[channel].status === 'withdrawn') blockers.push('opted_out');
    if (PHONE_CHANNELS.includes(channel) ? !lead.phone : !lead.email) {
        blockers.push(PHONE_CHANNELS.includes(channel) ? 'no_phone' : 'no_email');
    }

    // Missing information counts as not approved.
    if (channel === 'voice' && !workspace.isDemo) {
        if (!compliance?.approved) blockers.push('compliance_not_approved');
        if (compliance?.preference === 'blocked') blockers.push('on_preference_register');
        if (compliance?.preference === 'missing') blockers.push('preference_check_missing');
    }

    let nextAllowedAt = null;
    const timeZone = timeZoneFor(workspace, lead, channel);
    if (!timeZone) blockers.push('time_zone_unknown');
    else {
        const window = {
            timeZone,
            startMinute: workspace.contactStartMinute,
            endMinute: workspace.contactEndMinute,
            days: workspace.contactDays,
        };
        if (!isOpen(now, window)) {
            blockers.push('quiet_hours');
            nextAllowedAt = nextOpen(now, window);
        }
    }

    return { allowed: blockers.length === 0, blockers, nextAllowedAt };
}

module.exports = { evaluate, timeZoneFor, PHONE_CHANNELS };
