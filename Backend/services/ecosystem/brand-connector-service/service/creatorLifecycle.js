'use strict';
// Which status may follow which. Anything not listed is refused.
const TRANSITIONS = {
    applied: ['screening', 'archived'],
    screening: ['approved', 'archived'],
    approved: ['onboarding', 'archived'],
    onboarding: ['active', 'paused', 'archived'],
    active: ['paused', 'offboarding'],
    paused: ['active', 'offboarding'],
    offboarding: ['archived'],
    archived: [],
};

const nextStatuses = (status) => TRANSITIONS[status] || [];

module.exports = { TRANSITIONS, nextStatuses };
