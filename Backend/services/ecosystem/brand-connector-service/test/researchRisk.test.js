'use strict';
const test = require('node:test');
const assert = require('node:assert');

const { analyze, assessDisclosure, fingerprint, similarity } = require('../service/researchRisk');

const cats = (r) => r.findings.map((f) => `${f.category}:${f.classification}`);
const has = (r, category, classification) => r.findings.some((f) => f.category === category && (!classification || f.classification === classification));
const lorem = (n, seed = 'alpha') => Array.from({ length: n }, (_, i) => `${seed}${(i * 7919) % 997} walks ${(i * 31) % 113}`).join(' ');
const GOOD = {
    title: 'How I fixed a leaking tap in ten minutes',
    description: 'In this video I show the tools I used to fix my leaking tap, step by step. Tools: spanner, washer.',
    script: 'Today I want to show how I fixed the leaking tap in my kitchen. I started by turning off the water under the sink. Then I used a spanner to remove the handle. Inside I found a worn washer. I replaced the washer with a new one that cost two dollars. After putting everything back the leak stopped. If your tap leaks, check the washer first. Which tool do you find hardest to use? Tell me below. The whole job took ten minutes and I saved about fifty dollars compared with a plumber. My tap has been fine for a month now.',
    tags: ['tap repair', 'diy plumbing'],
    thumbnail_text: 'Fix a leaking tap',
    disclosure: { uses_ai_assistance: false },
    declarations: { script_by_ai: false },
};

test('an ordinary honest video raises no concerns, and still says what was not checked', () => {
    const r = analyze(GOOD);
    assert.strictEqual(r.attention, 'nothing_flagged');
    assert.ok(!r.findings.some((f) => f.classification === 'potential'), cats(r).join(' '));
    assert.ok(has(r, 'rights', 'unknown'), 'it admits it did not scan audio, video or images');
    assert.ok(has(r, 'monetization_readiness', 'unknown'), 'it does not judge monetisation');
});

test('every finding carries the fields the report promises, and nothing says "safe"', () => {
    const r = analyze({ ...GOOD, title: 'GUARANTEED RETURNS SHOCKING!!!', description: 'double your money #a', declarations: { script_by_ai: true, uses_music: true } });
    for (const f of r.findings) {
        for (const k of ['category', 'severity', 'classification', 'title', 'evidence', 'explanation', 'action', 'confidence']) assert.ok(f[k] !== undefined, `${f.title} lacks ${k}`);
        assert.ok(['verified', 'potential', 'recommendation', 'unknown'].includes(f.classification));
        assert.ok(f.policy === null || (f.policy.name && 'url' in f.policy));
        assert.ok(!/\bsafe\b|guarantee(d)? (approval|monetis)/i.test(`${f.title} ${f.explanation}`) || /not|nothing|cannot|guarantee(d)? returns/i.test(f.explanation));
    }
});

test('exact limits are "verified" facts, with the numbers as evidence', () => {
    const r = analyze({ ...GOOD, title: 'x'.repeat(120), tags: Array.from({ length: 70 }, (_, i) => `tagnumber${i}`) });
    const limits = r.findings.filter((f) => f.category === 'metadata_limits');
    assert.strictEqual(limits.length, 2);
    assert.ok(limits.every((f) => f.classification === 'verified' && f.evidence[0].includes('limit')));
});

test('a title whose subject never appears in the content is flagged as a possible misleading title', () => {
    const r = analyze({ ...GOOD, title: 'Celebrity divorce scandal revealed', thumbnail_text: 'Celebrity scandal', script: GOOD.script });
    assert.ok(has(r, 'misleading_metadata', 'potential'));
    assert.ok(!analyze(GOOD).findings.some((f) => f.title.includes('promises')));
});

test('scam wording, engagement bait and stacked hashtags are caught', () => {
    const r = analyze({ ...GOOD, description: `guaranteed returns! sub4sub ${Array.from({ length: 20 }, (_, i) => '#t' + i).join(' ')}` });
    assert.ok(has(r, 'scam_patterns', 'potential'));
    assert.ok(has(r, 'engagement_bait', 'potential'));
    assert.ok(r.findings.some((f) => f.category === 'metadata_spam' && f.classification === 'verified'));
    assert.strictEqual(r.attention, 'review_needed');
});

test('sensitive topics are labelled as low-confidence potential concerns, never as violations', () => {
    const r = analyze({ ...GOOD, script: `${GOOD.script} This documentary covers the school shooting and the aftermath.` });
    const f = r.findings.find((x) => x.category === 'advertiser_suitability');
    assert.ok(f && f.classification === 'potential' && f.confidence === 'low');
    assert.ok(/context/.test(f.explanation));
});

test('repeated sentences are noticed', () => {
    const line = 'This is the amazing secret that nobody will ever tell you today.';
    const r = analyze({ ...GOOD, script: Array.from({ length: 12 }, () => line).join(' ') });
    assert.ok(has(r, 'repetitive_content', 'potential'));
});

test('a script copied from an earlier check is flagged, a different one is not, and only a fingerprint is kept', () => {
    const a = lorem(300); const fp = fingerprint(a);
    assert.strictEqual(fp.length, 64);
    assert.ok(similarity(fp, fingerprint(a)) === 1);
    const prev = [{ id: 7, title: 'Earlier video', created_at: '2026-11-01T00:00:00Z', fingerprint: fp }];
    const same = analyze({ ...GOOD, script: a }, { previous: prev });
    const f = same.findings.find((x) => x.category === 'self_similarity');
    assert.ok(f && f.severity === 'high' && f.evidence[0].includes('check #7'));
    assert.ok(/not with the wider internet/.test(f.explanation), 'says it is not an internet-wide scan');
    assert.ok(!has(analyze({ ...GOOD, script: lorem(300, 'zeta') }, { previous: prev }), 'self_similarity'));
    assert.strictEqual(fingerprint('too short'), null);
});

test('declared AI-only scripts and unchanged third-party footage are potential concerns; human input removes the first', () => {
    assert.ok(has(analyze({ ...GOOD, declarations: { script_by_ai: true } }), 'low_originality', 'potential'));
    assert.ok(!has(analyze({ ...GOOD, declarations: { script_by_ai: true, human_edited: true } }), 'low_originality'));
    assert.ok(has(analyze({ ...GOOD, declarations: { uses_third_party_footage: true } }), 'reused_content', 'potential'));
    assert.ok(!has(analyze({ ...GOOD, declarations: { uses_third_party_footage: true, adds_commentary: true } }), 'reused_content'));
});

test('rights: using music with no record is a concern; a record is noted but never treated as proof; an expired one is a concern', () => {
    const now = Date.parse('2026-12-02T00:00:00Z');
    assert.ok(has(analyze({ ...GOOD, declarations: { uses_music: true } }, { now }), 'rights', 'potential'));
    const ok = analyze({ ...GOOD, declarations: { uses_music: true } }, { now, rights: [{ id: 1, kind: 'music', title: 'Track', expires_on: '2027-01-01' }] });
    assert.ok(!ok.findings.some((f) => f.category === 'rights' && f.classification === 'potential'));
    assert.ok(ok.findings.some((f) => f.classification === 'recommendation' && /cannot confirm/.test(f.explanation)));
    const old = analyze({ ...GOOD, declarations: { uses_music: true } }, { now, rights: [{ id: 1, kind: 'music', title: 'Track', expires_on: '2026-06-01' }] });
    assert.ok(old.findings.some((f) => f.category === 'rights' && /expired/.test(f.title)));
});

test('disclosure: realistic altered content is flagged, plain AI assistance is not', () => {
    assert.strictEqual(assessDisclosure({ real_person_likeness: true }).outcome, 'required');
    assert.strictEqual(assessDisclosure({ realistic_scene_fabricated: true }).outcome, 'required');
    assert.strictEqual(assessDisclosure({ synthetic_voice_realistic: true }).outcome, 'likely');
    const ai = assessDisclosure({ uses_ai_assistance: true });
    assert.strictEqual(ai.outcome, 'not_needed');
    assert.ok(/does not on its own need/.test(ai.explanation), 'says AI use is not itself a violation');
    assert.strictEqual(assessDisclosure(undefined).outcome, 'unanswered');
    assert.ok(has(analyze({ ...GOOD, disclosure: { real_person_likeness: true } }), 'disclosure', 'potential'));
    assert.ok(has(analyze({ ...GOOD, disclosure: undefined }), 'disclosure', 'unknown'));
    assert.ok(has(analyze({ ...GOOD, description: 'voiceover is an AI voice', disclosure: { uses_ai_assistance: false } }), 'disclosure', 'potential'));
});

test('findings are ordered most severe first', () => {
    const r = analyze({ ...GOOD, description: 'guaranteed returns', declarations: { uses_music: true } });
    const rank = { high: 3, medium: 2, low: 1, info: 0 };
    for (let i = 1; i < r.findings.length; i++) assert.ok(rank[r.findings[i - 1].severity] >= rank[r.findings[i].severity]);
});
