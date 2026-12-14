'use strict';
const DAY = 24 * 60 * 60 * 1000;

// Where a member stands. Staff are exempt; approved or submitted (under review) KYC is never blocked; otherwise the
// deadline decides. Pure so it can be tested without a database.
function evaluate({ now = Date.now(), deadlineAt, rowState, kycStatus, exempt }) {
    if (exempt) return { state: 'exempt', daysLeft: null };
    if (kycStatus === 'approved') return { state: 'verified', daysLeft: null };
    if (kycStatus === 'submitted') return { state: 'under_review', daysLeft: null };
    const left = new Date(deadlineAt).getTime() - now;
    if (rowState === 'blocked' || left <= 0) return { state: 'blocked', daysLeft: 0 };
    return { state: 'open', daysLeft: Math.max(1, Math.ceil(left / DAY)) };
}

// What to change on a member's clock when the period is now longer than the one they started with. A clock the
// team reopened is left alone.
function extension({ started_at: started, deadline_at: deadline, renewals }, graceDays, now = Date.now()) {
    if (renewals || !started) return null;
    const due = new Date(started).getTime() + graceDays * DAY;
    if (due <= new Date(deadline).getTime() || due <= now) return null;
    return { deadline_at: new Date(due), state: 'open', blocked_at: null };
}

module.exports = { evaluate, extension, DAY };
