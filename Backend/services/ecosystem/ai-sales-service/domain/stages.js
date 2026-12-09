'use strict';

// The lead lifecycle from the product plan.
const STAGES = [
    'new', 'consent_pending', 'eligible', 'queued', 'contacting', 'connected', 'qualified',
    'follow_up', 'visit_booked', 'visit_completed', 'won', 'lost', 'do_not_contact',
];

const CLOSED = ['won', 'lost'];

/**
 * Moves a person may make by hand. Every other change follows from consent, the
 * do-not-contact list or the outcome of a contact attempt.
 */
const MANUAL = {
    queued: ['eligible'],
    connected: ['qualified', 'follow_up', 'lost'],
    qualified: ['follow_up', 'visit_booked', 'lost'],
    follow_up: ['visit_booked', 'lost'],
    visit_booked: ['visit_completed', 'follow_up'],
    visit_completed: ['won', 'lost'],
    lost: ['follow_up'],
};

const canMove = (from, to) => (MANUAL[from] || []).includes(to);

// Reopening a lead that was given up on is a manager's call.
const needsManager = (from) => from === 'lost';

const QUEUEABLE = ['eligible', 'follow_up'];

/**
 * Where a lead belongs after its consent, suppression or duplicate status changed.
 * Won and lost are history and stay put; the contact gate still blocks them.
 */
function settledStage({ stage, consent, suppressed, confirmedDuplicate }) {
    if (CLOSED.includes(stage)) return stage;
    if (suppressed || confirmedDuplicate) return 'do_not_contact';
    const answers = Object.values(consent).map((c) => c.status);
    if (!answers.includes('granted')) {
        if (answers.includes('withdrawn')) return 'do_not_contact';
        return ['new', 'eligible', 'queued', 'do_not_contact'].includes(stage) ? 'consent_pending' : stage;
    }
    return ['new', 'consent_pending', 'do_not_contact'].includes(stage) ? 'eligible' : stage;
}

module.exports = { STAGES, CLOSED, MANUAL, QUEUEABLE, canMove, needsManager, settledStage };
