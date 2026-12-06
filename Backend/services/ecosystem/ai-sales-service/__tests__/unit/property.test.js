'use strict';
const { score, spokenConfiguration, amount, readUnits } = require('../../domain/property');
const { briefFor } = require('../../domain/agentTools');

test('places a buyer by facts on record and says why', () => {
    expect(score({ stage: 'eligible', profile: null, matches: 0 })).toEqual({ points: 0, band: 'early', reasons: [] });
    const keen = score({ stage: 'visit_completed', profile: { timeline: 'now', financing: 'loan_approved', configurations: ['2bhk'], budgetMax: '5000000' }, matches: 2 });
    expect(keen).toMatchObject({ points: 100, band: 'hot' });
    expect(keen.reasons).toContain('A home you have fits the budget');
    expect(score({ stage: 'qualified', profile: { timeline: '3_months', configurations: [], budgetMax: '100' }, matches: 0 }).band).toBe('warm');
});

test('reads the kinds of home people write', () => {
    expect(['2BHK', '2 bhk', '2-B.H.K', '3 bedroom', '5 BHK', 'Shop', 'castle'].map(spokenConfiguration))
        .toEqual(['2bhk', '2bhk', '2bhk', '3bhk', '4bhk', 'shop', null]);
    expect(['45,00,000', '5000000.50', '45 lakh', '0', '-5'].map(amount)).toEqual(['4500000', '5000000.50', null, null, null]);
});

test('reads a price list and reports the rows it cannot read exactly', () => {
    const { units, problems } = readUnits('Unit,Type,Carpet Area,Price,Floor\nA1,2BHK,640,"48,00,000",1\nA2,2BHK,,45 lakh,1\nA1,1BHK,400,3000000,2\n,1BHK,,,\n');
    expect(units).toEqual([{ row: 2, code: 'A1', configuration: '2bhk', area: '640', price: '4800000', floor: '1', note: '' }]);
    expect(problems.map((p) => p.row)).toEqual([3, 4, 5]);
    expect(() => readUnits('Name,Phone\nx,1\n')).toThrow('"unit" column');
});

test('tells a property assistant about homes, and nobody else', () => {
    expect(briefFor('real_estate')).toContain('find_homes');
    expect(briefFor('dental')).not.toContain('find_homes');
    expect(briefFor('dental')).toContain('book_appointment, find_my_appointments');
});
