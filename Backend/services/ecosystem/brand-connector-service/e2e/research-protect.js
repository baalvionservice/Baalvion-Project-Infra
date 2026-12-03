// Risk checker, rights records, policy log. Start the service with RESEARCH_RISK_MONTHLY_CHECKS=3 on a database with migrations 001-020.
const { token, call, expect, check, done } = require('./lib');
const db = require('../models');

const me = '/media/me/research';
const staff = '/media/staff/research';
const code = (r) => r.error && r.error.code;
const SCRIPT = 'Today I show how I rebuilt my studio desk from scrap wood. First I measured the wall and drew the plan. Then I cut the boards and sanded every edge. I made a mistake with the second shelf and had to redo it. Finally I painted it and mounted the lights. The total cost was forty dollars and the desk has held up for months. If you try this, tell me what you would change. I learned that measuring twice really matters.';

(async () => {
  await db.MediaResearchSetting.upsert({ key: 'trial_days', value: 0 }); // so the Free plan's limit of 3 applies
  const boss = token('boss', ['super_admin']);
  await call(boss, 'POST', '/staff', { user_id: 'pm1', display_name: 'Manager', role: 'creator_manager' });
  const manager = token('pm1'); const ann = token('ann'); const bo = token('bo'); const unv = token('unv', ['member'], { email_verified: false });

  // Policy references are honest about their review state.
  const p0 = expect('policies', await call(ann, 'GET', `${me}/risk/policies`), 200);
  check('policy list has official links and a version date', p0.items.length >= 8 && p0.items.some((i) => i.url && i.url.startsWith('https://support.google.com/youtube/')) && /^\d{4}-\d{2}-\d{2}$/.test(p0.version));
  check('not confirmed until staff confirm', p0.staff_reviewed === false);

  // A check.
  expect('unverified cannot check', await call(unv, 'POST', `${me}/risk/check`, { title: 'x' }), 403);
  check('title required', (await call(ann, 'POST', `${me}/risk/check`, {})).status === 400);
  check('unknown declaration refused', (await call(ann, 'POST', `${me}/risk/check`, { title: 'x', declarations: { is_safe: true } })).status === 400);
  check('markup refused', (await call(ann, 'POST', `${me}/risk/check`, { title: '<script>' })).status === 400);
  const r1 = expect('check', await call(ann, 'POST', `${me}/risk/check`, { title: 'Studio desk from scrap wood', script: SCRIPT, description: 'My desk build', declarations: { uses_music: true }, disclosure: { uses_ai_assistance: false } }), 201);
  check('report has findings with the promised fields', r1.findings.length > 0 && r1.findings.every((f) => f.category && f.severity && f.classification && f.explanation && f.action && f.confidence && 'policy' in f));
  check('music without a record is flagged', r1.findings.some((f) => f.category === 'rights' && f.classification === 'potential'));
  check('states policy version and that links are unconfirmed', r1.policy.version === p0.version && r1.policy.staff_reviewed === false && /not yet been confirmed/.test(r1.policy.note));
  check('says what it did not check and does not promise safety', r1.not_checked.length >= 3 && /cannot guarantee/.test(r1.disclaimer));
  check('counts the check', r1.checks_left === 2);

  // The script itself is not stored, only a fingerprint.
  const raw = JSON.stringify(await db.MediaResearchRiskReport.findAll({ where: { user_id: 'ann' }, raw: true }));
  check('script text is not kept', !raw.includes('scrap wood and') && !raw.includes('measuring twice'));

  // Rights record fixes the music finding.
  const right = expect('add right', await call(ann, 'POST', `${me}/rights`, { kind: 'music', title: 'Track A', source: 'Artlist', license: 'Standard', license_url: 'https://example.com/licence', expires_on: '2030-01-01', proof: 'Receipt #123' }), 201);
  check('bad url refused', (await call(ann, 'POST', `${me}/rights`, { kind: 'music', title: 'T', license_url: 'javascript:alert(1)' })).status === 400);
  const r2 = expect('check again', await call(ann, 'POST', `${me}/risk/check`, { title: 'Studio desk, take two', script: SCRIPT, declarations: { uses_music: true }, disclosure: { uses_ai_assistance: false } }), 201);
  check('music finding now only a note', !r2.findings.some((f) => f.category === 'rights' && f.classification === 'potential') && r2.findings.some((f) => f.category === 'rights' && /rights record/.test(f.title)));
  check('same script flagged as similar to the earlier check', r2.findings.some((f) => f.category === 'self_similarity' && f.evidence[0].includes(`check #${r1.id}`)));

  // Monthly limit on the Free plan.
  expect('third check', await call(ann, 'POST', `${me}/risk/check`, { title: 'Third' }), 201);
  check('fourth refused with the limit', code(await call(ann, 'POST', `${me}/risk/check`, { title: 'Fourth' })) === 'LIMIT');
  const plan = (await call(ann, 'GET', `${me}/plan`)).data;
  check('plan page shows the usage', plan.limits.risk_checks === 3 && plan.usage.risk_checks === 3);

  // Privacy: another user sees none of it.
  check('another user cannot read a report', (await call(bo, 'GET', `${me}/risk/reports/${r1.id}`)).status === 404);
  check('another user cannot delete a report', (await call(bo, 'POST', `${me}/risk/reports/${r1.id}/remove`, {})).status === 404);
  check('another user sees no reports or rights', (await call(bo, 'GET', `${me}/risk/reports`)).data.length === 0 && (await call(bo, 'GET', `${me}/rights`)).data.length === 0);
  check('another user cannot delete a right', (await call(bo, 'POST', `${me}/rights/${right.id}/remove`, {})).status === 404);
  check('anonymous refused', (await call(null, 'GET', `${me}/risk/reports`)).status === 401);
  check('own reports listed', (await call(ann, 'GET', `${me}/risk/reports`)).data.length === 3);
  expect('own report readable', await call(ann, 'GET', `${me}/risk/reports/${r1.id}`), 200);

  // Words that are also object property names count like any other word.
  const odd = require('../service/researchRisk');
  const analyze = odd.analyze || odd;
  const repeated = analyze({ title: 'Notes', description: 'constructor __proto__ toString '.repeat(20), script: '' });
  check('property-like words are counted, not mistaken for object members', repeated.findings.some((f) => f.title === 'One word dominates the description' && /[0-9]+%/.test(f.evidence[0]) && !/NaN/.test(f.evidence[0])));

  // Disclosure assistant (nothing stored).
  const dis = expect('disclosure', await call(ann, 'POST', `${me}/risk/disclosure`, { real_person_likeness: true }), 200);
  check('says disclosure is likely needed, with the official page', dis.outcome === 'required' && new URL(dis.policy.url).hostname === 'support.google.com');
  const dis2 = (await call(ann, 'POST', `${me}/risk/disclosure`, { uses_ai_assistance: true })).data;
  check('AI use alone is not a violation', dis2.outcome === 'not_needed' && /does not on its own need/.test(dis2.explanation));

  // Policy log is self-reported and private.
  const ev = expect('log an entry', await call(ann, 'POST', `${me}/policy-log`, { kind: 'copyright_claim', happened_on: '2026-11-20', video: 'Desk build', notes: 'Song claim' }), 201);
  check('bad kind refused', (await call(ann, 'POST', `${me}/policy-log`, { kind: 'banned', happened_on: '2026-11-20' })).status === 400);
  check('bad date refused', (await call(ann, 'POST', `${me}/policy-log`, { kind: 'other', happened_on: 'yesterday' })).status === 400);
  const log = (await call(ann, 'GET', `${me}/policy-log`)).data;
  check('log says it is self-reported', /what you tell us/.test(log.source_note) && log.open_count === 1 && log.history.length === 3);
  check('guidance for claims', Boolean(log.guidance.copyright_claim));
  expect('resolve entry', await call(ann, 'POST', `${me}/policy-log/${ev.id}/status`, { status: 'resolved' }), 200);
  check('open count drops', (await call(ann, 'GET', `${me}/policy-log`)).data.open_count === 0);
  check('other user sees an empty log', (await call(bo, 'GET', `${me}/policy-log`)).data.items.length === 0);
  check('other user cannot change it', (await call(bo, 'POST', `${me}/policy-log/${ev.id}/status`, { status: 'open' })).status === 404);

  // Staff confirm the policy links; reports then say so; members cannot.
  check('member cannot confirm', (await call(ann, 'POST', `${staff}/policies/reviewed`, { note: 'checked' })).status === 403);
  expect('staff confirm', await call(manager, 'POST', `${staff}/policies/reviewed`, { note: 'Checked all links against live pages' }), 200);
  check('policy status updated', (await call(bo, 'GET', `${me}/risk/policies`)).data.staff_reviewed === true);
  const r3 = expect('bo checks', await call(bo, 'POST', `${me}/risk/check`, { title: 'A video' }), 201);
  check('report no longer says unconfirmed', r3.policy.staff_reviewed === true && r3.policy.note === null);

  // Removing a report removes it.
  expect('remove report', await call(ann, 'POST', `${me}/risk/reports/${r1.id}/remove`, {}), 200);
  check('gone', (await call(ann, 'GET', `${me}/risk/reports/${r1.id}`)).status === 404);
  done(); await db.sequelize.close();
})().catch((e) => { console.error(e); process.exit(1); });
