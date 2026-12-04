'use strict';
const slots = require('../../domain/slots');

const clinic = { slotMinutes: 30, hours: [{ day: 5, start: 600, end: 720 }, { day: 5, start: 960, end: 1000 }] };
const friday = '2026-12-04';
const iso = (list) => list.map((s) => s.startsAt.toISOString());
const before = new Date('2026-12-01T00:00:00Z');

describe('turning working hours into slots', () => {
    test('fills each range with whole slots on the right weekday', () => {
        expect(iso(slots.slotsOn(clinic, friday, 'Asia/Kolkata'))).toEqual([
            '2026-12-04T04:30:00.000Z', '2026-12-04T05:00:00.000Z', '2026-12-04T05:30:00.000Z', '2026-12-04T06:00:00.000Z',
            '2026-12-04T10:30:00.000Z',
        ]);
        expect(slots.slotsOn(clinic, '2026-12-05', 'Asia/Kolkata')).toEqual([]);
    });

    test('a booking blocks every slot it touches, and neighbours stay free', () => {
        const taken = [{ startsAt: new Date('2026-12-04T05:10:00Z'), endsAt: new Date('2026-12-04T05:30:00Z') }];
        expect(iso(slots.freeSlots(clinic, friday, 'Asia/Kolkata', { taken, now: before }))).toEqual([
            '2026-12-04T04:30:00.000Z', '2026-12-04T05:30:00.000Z', '2026-12-04T06:00:00.000Z', '2026-12-04T10:30:00.000Z',
        ]);
    });

    test('past times and days off offer nothing', () => {
        expect(iso(slots.freeSlots(clinic, friday, 'Asia/Kolkata', { now: new Date('2026-12-04T06:00:00Z') })))
            .toEqual(['2026-12-04T10:30:00.000Z']);
        expect(slots.freeSlots(clinic, friday, 'Asia/Kolkata', { daysOff: [friday], now: before })).toEqual([]);
    });

    test('keeps local clock times across a clock change, and skips times that do not exist', () => {
        const night = { slotMinutes: 30, hours: [{ day: 0, start: 60, end: 240 }] };
        const found = slots.slotsOn(night, '2027-03-14', 'America/New_York');
        expect(iso(found)).toEqual([
            '2027-03-14T06:00:00.000Z', '2027-03-14T06:30:00.000Z', '2027-03-14T07:00:00.000Z', '2027-03-14T07:30:00.000Z',
        ]);
        expect(slots.instantAt('2027-03-14', 150, 'America/New_York')).toBeNull();
        expect(slots.instantAt('2027-07-01', 600, 'America/New_York').toISOString()).toBe('2027-07-01T14:00:00.000Z');
    });

    test('knows the local date and clashing ranges', () => {
        expect(slots.localDate(new Date('2026-12-03T20:00:00Z'), 'Asia/Kolkata')).toBe('2026-12-04');
        expect(slots.addDays('2026-12-31', 1)).toBe('2027-01-01');
        expect(slots.rangesClash(clinic.hours)).toBe(false);
        expect(slots.rangesClash([{ day: 1, start: 0, end: 100 }, { day: 1, start: 90, end: 200 }])).toBe(true);
    });
});
