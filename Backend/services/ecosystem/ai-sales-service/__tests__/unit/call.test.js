'use strict';
const { advance, STATUSES, STATUS_FOR, OUTCOME_FOR } = require('../../domain/call');

const at = (seconds) => new Date(Date.UTC(2026, 11, 9, 6, 0, seconds));

describe('the life of a call', () => {
    test('is timed from answer to end', () => {
        const ringing = advance({ status: 'queued' }, { status: 'ringing', at: at(0) });
        const live = advance(ringing, { status: 'in_progress', at: at(5) });
        const done = advance(live, { status: 'completed', at: new Date(at(35).getTime() + 200) });
        expect(done).toMatchObject({ status: 'completed', durationSeconds: 31 });
    });

    test('prefers the duration the provider billed', () => {
        const done = advance({ status: 'in_progress', answeredAt: at(0) }, { status: 'completed', at: at(40), reportedDuration: 37 });
        expect(done.durationSeconds).toBe(37);
    });

    test('has no duration when nobody answered', () => {
        expect(advance({ status: 'ringing' }, { status: 'no_answer', at: at(30) }).durationSeconds).toBeNull();
    });

    test('never goes backwards or reopens', () => {
        expect(advance({ status: 'in_progress' }, { status: 'ringing', at: at(1) })).toBeNull();
        expect(advance({ status: 'completed' }, { status: 'failed', at: at(1) })).toBeNull();
    });

    test('keeps a failure reason only for failures', () => {
        expect(advance({ status: 'queued' }, { status: 'failed', at: at(1), failureReason: 'no route' }).failureReason).toBe('no route');
    });

    test('maps to and from queue results using known values', () => {
        for (const status of Object.values(STATUS_FOR)) expect(STATUSES).toContain(status);
        expect(OUTCOME_FOR.cancelled).toBeUndefined();
    });
});
