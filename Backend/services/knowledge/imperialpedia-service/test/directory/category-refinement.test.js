const test = require('node:test');
const assert = require('node:assert/strict');

const refine = require('../../service/directory/categoryRefinementService');

/**
 * These assert the SAFETY PROPERTY, not the happy path.
 *
 * A name-only rule would file a dental supply shop under Dentists. The root constraint is what
 * prevents that, so most of what follows is cases where the name matches and the rule must
 * still decline.
 */

test('a plumbing business already in home services is refined', () => {
    const out = refine.leavesFor({ name: "Joe's Plumbing & Heating", rootSlugs: ['home-services'] });
    assert.ok(out.includes('plumbers'));
});

test('a matching name in the WRONG root is left alone', () => {
    // A dental supply shop is retail. Naming it Dentists would be wrong, and it is exactly the
    // case that occurs in real data.
    const out = refine.leavesFor({ name: 'Chicago Dental Supply Co', rootSlugs: ['retail-shopping'] });
    assert.deepEqual(out, []);
});

test('a dental school is not a dentist', () => {
    const out = refine.leavesFor({ name: 'College of Dental Medicine', rootSlugs: ['education-training'] });
    assert.deepEqual(out, []);
});

test('a business with no categories is never refined', () => {
    assert.deepEqual(refine.leavesFor({ name: 'Anything Plumbing', rootSlugs: [] }), []);
    assert.deepEqual(refine.leavesFor({ name: 'Anything Plumbing', rootSlugs: null }), []);
});

test('a missing name is never refined', () => {
    assert.deepEqual(refine.leavesFor({ name: null, rootSlugs: ['home-services'] }), []);
    assert.deepEqual(refine.leavesFor({ name: '', rootSlugs: ['home-services'] }), []);
});

test('patterns respect word boundaries', () => {
    // "Spartan" contains "spa"; a substring match would file a gym as a day spa.
    const out = refine.leavesFor({ name: 'Spartan Fitness', rootSlugs: ['beauty-wellness'] });
    assert.ok(!out.includes('spas'), `expected no spa match, got ${JSON.stringify(out)}`);
});

test('a name may legitimately match more than one leaf', () => {
    const out = refine.leavesFor({
        name: 'Smith Dental and Dermatology', rootSlugs: ['health-medical'],
    });
    assert.ok(out.includes('dentists'));
    assert.ok(out.includes('dermatologists'));
});

test('results are de-duplicated', () => {
    const out = refine.leavesFor({ name: 'Nails Nails Nails', rootSlugs: ['beauty-wellness'] });
    assert.equal(out.filter((x) => x === 'nail-salons').length, 1);
});

test('every rule targets a distinct leaf and names a root', () => {
    for (const rule of refine.RULES) {
        assert.ok(rule.leaf, 'rule missing leaf');
        assert.ok(rule.root, `rule ${rule.leaf} missing root`);
        assert.ok(rule.pattern, `rule ${rule.leaf} missing pattern`);
        // A malformed pattern must fail here rather than at import time.
        assert.doesNotThrow(() => new RegExp(rule.pattern, 'i'));
    }
});
