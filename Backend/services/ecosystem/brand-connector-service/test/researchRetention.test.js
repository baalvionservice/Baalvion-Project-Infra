'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { policy } = require('../service/researchRetention');

test('default policy is the 30-day rule for everything', () => {
    const p = policy({});
    assert.deepEqual([p.storage_days, p.stats_days, p.approved, p.dry_run], [30, 30, false, false]);
});
test('storage window can be shortened but never lengthened past 30 days', () => {
    assert.equal(policy({ RESEARCH_RETENTION_DAYS: '7' }).storage_days, 7);
    assert.equal(policy({ RESEARCH_RETENTION_DAYS: '90' }).storage_days, 30);
    assert.equal(policy({ RESEARCH_RETENTION_DAYS: 'abc' }).storage_days, 30);
    assert.equal(policy({ RESEARCH_RETENTION_DAYS: '0' }).storage_days, 1);
});
test('the long statistics window needs the explicit approval switch', () => {
    assert.equal(policy({ RESEARCH_STATS_RETENTION_DAYS: '1095' }).stats_days, 30);
    assert.equal(policy({ RESEARCH_DERIVED_METRICS_APPROVED: 'true' }).stats_days, 1095);
    assert.equal(policy({ RESEARCH_DERIVED_METRICS_APPROVED: 'true', RESEARCH_STATS_RETENTION_DAYS: '5000' }).stats_days, 1095);
    assert.equal(policy({ RESEARCH_DERIVED_METRICS_APPROVED: 'true', RESEARCH_STATS_RETENTION_DAYS: '90' }).stats_days, 90);
});
test('dry run and batch size', () => {
    assert.equal(policy({ RESEARCH_RETENTION_DRY_RUN: 'true' }).dry_run, true);
    assert.equal(policy({ RESEARCH_RETENTION_BATCH: '1' }).batch, 100);
    assert.equal(policy({}).batch, 5000);
});

test('the deletion job has its own switch and does not need RESEARCH_AUTO', () => {
    const { scheduled } = require('../service/researchRetention');
    assert.equal(scheduled({}), false);
    assert.equal(scheduled({ RESEARCH_AUTO: 'false' }), false);
    assert.equal(scheduled({ RESEARCH_AUTO: 'false', RESEARCH_RETENTION: 'on' }), true);
    assert.equal(scheduled({ RESEARCH_AUTO: 'true' }), true);
});
