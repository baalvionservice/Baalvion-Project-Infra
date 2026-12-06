'use strict';

const STATUSES = ['queued', 'ringing', 'in_progress', 'completed', 'no_answer', 'busy', 'failed', 'cancelled'];
const FINAL = ['completed', 'no_answer', 'busy', 'failed', 'cancelled'];
const PROGRESS = { queued: 0, ringing: 1, in_progress: 2 };

/** What a finished call means for the queue. A cancelled call was never an attempt to judge. */
const OUTCOME_FOR = { completed: 'reached', no_answer: 'no_answer', busy: 'busy', failed: 'failed' };

/** How a result recorded by hand reads as a call. */
const STATUS_FOR = {
    reached: 'completed', opted_out: 'completed', no_answer: 'no_answer', busy: 'busy', failed: 'failed', invalid_contact: 'failed',
};

const isFinal = (status) => FINAL.includes(status);

/** Providers deliver late and out of order: a finished call never reopens or goes backwards. */
const moves = (from, to) => !isFinal(from) && (isFinal(to) || PROGRESS[to] > PROGRESS[from]);

function durationSeconds({ answeredAt, endedAt, reported }) {
    if (Number.isInteger(reported) && reported >= 0) return reported;
    if (!answeredAt || !endedAt) return null;
    return Math.max(0, Math.ceil((endedAt - answeredAt) / 1000));
}

/** The call as it stands after one report, or null when the report changes nothing. */
function advance(call, { status, at, reportedDuration, failureReason }) {
    if (!moves(call.status, status)) return null;
    const answeredAt = call.answeredAt ?? (status === 'in_progress' ? at : null);
    const endedAt = isFinal(status) ? at : null;
    return {
        status,
        answeredAt,
        endedAt,
        durationSeconds: endedAt ? durationSeconds({ answeredAt, endedAt, reported: reportedDuration }) : null,
        failureReason: status === 'failed' ? failureReason ?? null : null,
    };
}

module.exports = { STATUSES, OUTCOME_FOR, STATUS_FOR, isFinal, advance };
