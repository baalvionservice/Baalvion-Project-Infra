import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from '../dist/index.mjs';

const AT = new Date('2026-09-06T00:00:00Z');

test('seafarer injury on a Panamanian ship applies MLC and names the flag forum', () => {
  const r = resolve({
    vessel: { imoNumber: '9123456', flagCountry: 'PA', operatorName: 'Oceanic Bulk SA' },
    incident: {
      type: 'seafarer_injury',
      claimantRole: 'seafarer',
      incidentDate: '2026-03-01',
      locationType: 'high_seas',
      claimantNationality: 'PH',
    },
  }, AT);

  assert.equal(r.flagState, 'PA');
  assert.equal(r.flagStateName, 'Panama');
  assert.ok(r.instruments.some((i) => i.id === 'MLC_2006'), 'MLC 2006 should apply');
  assert.ok(r.forums.some((f) => f.basis === 'flag_state' && f.country === 'PA'));
  // High seas has no coastal state, and the engine must say so rather than
  // quietly returning a shorter forum list.
  assert.ok(r.cautions.some((c) => c.includes('high seas')));
});

test('the Jones Act is not applied without a single US contact', () => {
  const r = resolve({
    vessel: { flagCountry: 'LR' },
    incident: {
      type: 'seafarer_injury',
      claimantRole: 'seafarer',
      claimantNationality: 'PH',
      operatorDomicile: 'GR',
      incidentDate: '2026-01-10',
    },
  }, AT);

  assert.ok(!r.instruments.some((i) => i.id === 'JONES_ACT'));
  assert.ok(r.cautions.some((c) => c.includes('Jones Act')), 'it must say why it was excluded');
});

test('the Jones Act is offered where US contacts exist, without deciding the weighing', () => {
  const r = resolve({
    vessel: { flagCountry: 'US' },
    incident: {
      type: 'seafarer_injury',
      claimantRole: 'seafarer',
      claimantNationality: 'US',
      operatorDomicile: 'US',
      incidentDate: '2026-01-10',
    },
  }, AT);

  const jones = r.instruments.find((i) => i.id === 'JONES_ACT');
  assert.ok(jones, 'Jones Act should be offered');
  assert.match(jones.basis, /Lauritzen/, 'it must flag that the factors are weighed, not decided');
  const bar = r.limitations.find((l) => l.instrumentId === 'JONES_ACT');
  assert.equal(bar.months, 36);
  assert.equal(bar.expiresOn, '2029-01-10');
});

test('Athens applies through the departure port even when the flag is not a party', () => {
  const r = resolve({
    vessel: { flagCountry: 'VU' }, // Vanuatu: not in the Athens party list
    incident: {
      type: 'passenger_injury',
      claimantRole: 'passenger',
      incidentDate: '2026-02-01',
      departureCountry: 'ES',
      destinationCountry: 'IT',
    },
  }, AT);

  const athens = r.instruments.find((i) => i.id === 'ATHENS_2002');
  assert.ok(athens, 'Athens should apply via Article 2 departure');
  assert.match(athens.basis, /departed a State Party/);
  const bar = r.limitations.find((l) => l.instrumentId === 'ATHENS_2002');
  assert.equal(bar.months, 24);
  assert.equal(bar.expiresOn, '2028-02-01');
});

test('a US-flag passenger claim excludes Athens and says why', () => {
  const r = resolve({
    vessel: { flagCountry: 'US' },
    incident: {
      type: 'passenger_injury',
      claimantRole: 'passenger',
      incidentDate: '2026-02-01',
      departureCountry: 'US',
      destinationCountry: 'US',
    },
  }, AT);

  assert.ok(!r.instruments.some((i) => i.id === 'ATHENS_2002'));
  assert.ok(r.cautions.some((c) => c.includes('Athens')));
});

test('cargo claim under Hague-Visby carries the one-year bar and flags the alternative regime', () => {
  const r = resolve({
    vessel: { flagCountry: 'SG' },
    incident: {
      type: 'cargo_damage',
      claimantRole: 'cargo_interest',
      incidentDate: '2026-01-15',
      contractForum: 'GB',
    },
  }, AT);

  const hv = r.limitations.find((l) => l.instrumentId === 'HAGUE_VISBY');
  assert.equal(hv.months, 12);
  assert.equal(hv.expiresOn, '2027-01-15');
  assert.equal(r.earliestDeadline.instrumentId, 'HAGUE_VISBY');
  assert.ok(r.forums.some((f) => f.basis === 'contract_forum' && f.country === 'GB'));
});

test('the Rotterdam Rules are excluded as not in force, visibly', () => {
  const r = resolve({
    vessel: { flagCountry: 'NL' },
    incident: { type: 'cargo_loss', claimantRole: 'cargo_interest', incidentDate: '2026-01-01' },
  }, AT);

  assert.ok(!r.instruments.some((i) => i.id === 'ROTTERDAM'));
  assert.ok(r.cautions.some((c) => c.includes('Rotterdam')));
});

test('an expired time bar is reported as expired rather than silently passing', () => {
  const r = resolve({
    vessel: { flagCountry: 'SG' },
    incident: {
      type: 'cargo_damage',
      claimantRole: 'cargo_interest',
      incidentDate: '2024-01-15', // more than a year before the evaluation date
    },
  }, AT);

  const hv = r.limitations.find((l) => l.instrumentId === 'HAGUE_VISBY');
  assert.equal(hv.expired, true);
  assert.ok(r.cautions.some((c) => c.includes('expired')));
});

test('a missing flag state is reported, not guessed around', () => {
  const r = resolve({
    vessel: {},
    incident: { type: 'seafarer_injury', claimantRole: 'seafarer' },
  }, AT);

  assert.equal(r.flagState, undefined);
  assert.ok(r.unresolved.some((u) => u.includes('Flag state is unknown')));
  assert.ok(r.unresolved.some((u) => u.includes('Incident date is unknown')));
});

test('month arithmetic does not roll a month-end date into the following month', () => {
  const r = resolve({
    vessel: { flagCountry: 'SG' },
    // 31 Aug + 12 months must be 31 Aug, and 31 Jan + 1 month must not become 3 Mar.
    incident: { type: 'cargo_damage', claimantRole: 'cargo_interest', incidentDate: '2026-08-31' },
  }, AT);
  const hv = r.limitations.find((l) => l.instrumentId === 'HAGUE_VISBY');
  assert.equal(hv.expiresOn, '2027-08-31');
});

test('oil pollution excludes CLC for a US flag and keeps it for a party', () => {
  const us = resolve({
    vessel: { flagCountry: 'US' },
    incident: { type: 'oil_pollution', claimantRole: 'third_party', incidentDate: '2026-01-01' },
  }, AT);
  assert.ok(!us.instruments.some((i) => i.id === 'CLC_1992'));
  assert.ok(us.cautions.some((c) => c.includes('CLC 1992')));

  const gr = resolve({
    vessel: { flagCountry: 'GR' },
    incident: { type: 'oil_pollution', claimantRole: 'third_party', incidentDate: '2026-01-01' },
  }, AT);
  const clc = gr.instruments.find((i) => i.id === 'CLC_1992');
  assert.ok(clc);
  assert.equal(clc.flagStateStatus, 'party');
});

test('every result carries the disclaimer', () => {
  const r = resolve({
    vessel: { flagCountry: 'MT' },
    incident: { type: 'salvage', claimantRole: 'salvor', incidentDate: '2026-05-01' },
  }, AT);
  assert.match(r.disclaimer, /not legal advice/);
});
