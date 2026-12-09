// Creator workspace: planner, team roles, approvals, privacy, limits, erase and export.
// Start the service with RESEARCH_PLANNER_ITEMS=3 and TRUST_PROXY_HOPS=2 on a database with migrations 001-021.
const { token, call, expect, check, done } = require('./lib');
const db = require('../models');

const me = '/media/me/research';
let n = 100;
const net = (k) => ({ 'X-Forwarded-For': `10.2.0.${k}, 9.9.9.9` });
const who = {};
const user = (name) => { who[name] = { t: token(name), ip: ++n }; return who[name]; };
const g = (u, url) => call(u.t, 'GET', url, undefined, net(u.ip));
const p = (u, url, body) => call(u.t, 'POST', url, body === undefined ? {} : body, net(u.ip));
const code = (r) => r.error && r.error.code;

(async () => {
  // ---- Free plan: the limits apply (the trial is off so the user really is on Free) ----
  await db.MediaResearchSetting.upsert({ key: 'trial_days', value: 0 });
  const fred = user('fred');
  const w0 = expect('workspaces', await g(fred, `${me}/workspaces`), 200);
  check('a personal workspace is made on first use', w0.items.length === 1 && w0.items[0].personal && w0.items[0].role === 'owner');
  check('free limits shown', w0.limits.workspaces === 1 && w0.limits.seats === 1 && w0.limits.items === 3);
  const fws = w0.items[0].id;
  check('free cannot add workspaces', code(await p(fred, `${me}/workspaces`, { name: 'Team' })) === 'LIMIT');
  check('personal workspace cannot invite', code(await p(fred, `${me}/workspaces/${fws}/invites`, { role: 'editor' })) === 'CONFLICT');
  for (const t of ['one', 'two', 'three']) expect('item ' + t, await p(fred, `${me}/workspaces/${fws}/items`, { title: t }), 201);
  check('item limit', code(await p(fred, `${me}/workspaces/${fws}/items`, { title: 'four' })) === 'LIMIT');
  await db.MediaResearchSetting.destroy({ where: { key: 'trial_days' } });

  // ---- A team on a Pro (trial) owner ----
  const olga = user('olga'); const ed = user('ed'); const rev = user('rev'); const vi = user('vi'); const out = user('out');
  for (const u of [olga, ed, rev, vi, out]) await g(u, `${me}/plan`); // starts each trial
  const ws = expect('create team', await p(olga, `${me}/workspaces`, { name: 'Studio', display_name: 'Olga' }), 201).id;
  check('bad name refused', (await p(olga, `${me}/workspaces`, { name: '<b>' })).status === 400);

  // Invites: roles, single use, expiry, seat limit.
  check('editor cannot invite', (await p(ed, `${me}/workspaces/${ws}/invites`, { role: 'viewer' })).status === 404); // not a member yet
  check('cannot invite as owner', (await p(olga, `${me}/workspaces/${ws}/invites`, { role: 'owner' })).status === 400);
  const inv = expect('invite', await p(olga, `${me}/workspaces/${ws}/invites`, { role: 'editor' }), 201);
  check('invite link goes to the workspace page', inv.link.includes('/workspace?join='));
  check('wrong code', code(await p(ed, `${me}/workspaces/join`, { code: 'x'.repeat(24), display_name: 'Ed' })) === 'NOT_FOUND');
  expect('join as editor', await p(ed, `${me}/workspaces/join`, { code: inv.code, display_name: 'Ed' }), 200);
  check('invite is single use', code(await p(rev, `${me}/workspaces/join`, { code: inv.code, display_name: 'Rev' })) === 'NOT_FOUND');
  const inv2 = (await p(olga, `${me}/workspaces/${ws}/invites`, { role: 'reviewer' })).data;
  expect('join as reviewer', await p(rev, `${me}/workspaces/join`, { code: inv2.code, display_name: 'Rev' }), 200);
  check('seat limit (3 on Creator)', code(await p(olga, `${me}/workspaces/${ws}/invites`, { role: 'viewer' })) === 'LIMIT');
  const exp = await db.MediaResearchInvite.create({ workspace_id: ws, code: 'expired-code-0123456789', role: 'viewer', created_by: 'olga', expires_at: new Date(Date.now() - 1000) });
  check('expired invite', code(await p(vi, `${me}/workspaces/join`, { code: exp.code, display_name: 'Vi' })) === 'NOT_FOUND');
  // Make room for a viewer by raising the seat count through direct membership (as if on a bigger plan).
  await db.MediaResearchMember.create({ workspace_id: ws, user_id: 'vi', role: 'viewer', display_name: 'Vi' });

  // Privacy: outsiders learn nothing.
  const item = expect('create item', await p(olga, `${me}/workspaces/${ws}/items`, { title: 'Desk build', kind: 'video', script: 'secret script text', due_on: '2026-12-20', publish_on: '2026-12-25', tags: ['diy'], targets: [{ platform: 'instagram', caption: 'Reel', scheduled_for: '2026-12-26' }] }), 201);
  check('outsider: no workspace', (await g(out, `${me}/workspaces/${ws}/items`)).status === 404);
  check('outsider: no item', (await g(out, `${me}/content/${item.id}`)).status === 404);
  check('outsider: cannot edit, move, comment, delete, create', (await Promise.all([
    p(out, `${me}/content/${item.id}`, { title: 'x' }), p(out, `${me}/content/${item.id}/move`, { status: 'review' }), p(out, `${me}/content/${item.id}/comments`, { body: 'hi' }),
    p(out, `${me}/content/${item.id}/remove`), p(out, `${me}/workspaces/${ws}/items`, { title: 'x' }), p(out, `${me}/workspaces/${ws}/members/olga/remove`),
  ])).every((r) => r.status === 404));
  check('outsider: nothing in reminders or workspace list', (await g(out, `${me}/planner/reminders`)).data.items.length === 0 && (await g(out, `${me}/workspaces`)).data.items.every((w) => w.id !== ws));
  check('anonymous refused', (await call(null, 'GET', `${me}/workspaces`)).status === 401);
  check('list view omits the script body', !('script' in (await g(ed, `${me}/workspaces/${ws}/items`)).data[0]) && (await g(ed, `${me}/workspaces/${ws}/items`)).data[0].has_script === true);

  // Roles.
  check('viewer can read', (await g(vi, `${me}/content/${item.id}`)).data.script === 'secret script text');
  check('viewer cannot edit/move/comment/delete', (await Promise.all([p(vi, `${me}/content/${item.id}`, { title: 'x' }), p(vi, `${me}/content/${item.id}/move`, { status: 'review' }), p(vi, `${me}/content/${item.id}/comments`, { body: 'x' }), p(vi, `${me}/content/${item.id}/remove`)])).every((r) => r.status === 403));
  check('reviewer can comment but not edit', (await p(rev, `${me}/content/${item.id}/comments`, { body: 'Nice hook' })).status === 201 && (await p(rev, `${me}/content/${item.id}`, { title: 'x' })).status === 403);
  expect('editor edits', await p(ed, `${me}/content/${item.id}`, { notes: 'Film Saturday', checklist: [{ text: 'Shoot', done: false }] }), 200);
  check('markup refused', (await p(ed, `${me}/content/${item.id}`, { notes: '<img>' })).status === 400);
  check('assignee must be a member', (await p(ed, `${me}/content/${item.id}`, { assignee_id: 'out' })).status === 400);
  expect('assign to a member', await p(ed, `${me}/content/${item.id}`, { assignee_id: 'ed' }), 200);
  check('someone else\'s channel refused', (await p(ed, `${me}/content/${item.id}`, { connection_id: 999999 })).status === 400);
  check('editor cannot change settings or roles or delete the workspace', (await Promise.all([p(ed, `${me}/workspaces/${ws}/settings`, { require_approval: true }), p(ed, `${me}/workspaces/${ws}/members/rev/role`, { role: 'viewer' }), p(ed, `${me}/workspaces/${ws}/remove`)])).every((r) => r.status === 403));

  // Approvals.
  expect('owner requires approval', await p(olga, `${me}/workspaces/${ws}/settings`, { require_approval: true }), 200);
  check('cannot schedule without approval', code(await p(ed, `${me}/content/${item.id}/move`, { status: 'scheduled' })) === 'CONFLICT');
  check('reviewer cannot approve before it is asked', (await p(rev, `${me}/content/${item.id}/approval`, { action: 'approve' })).status === 409);
  expect('editor asks', await p(ed, `${me}/content/${item.id}/approval`, { action: 'request' }), 200);
  check('editor cannot approve own work', (await p(ed, `${me}/content/${item.id}/approval`, { action: 'approve' })).status === 403);
  expect('reviewer asks for changes', await p(rev, `${me}/content/${item.id}/approval`, { action: 'changes', note: 'Shorter intro' }), 200);
  expect('editor asks again', await p(ed, `${me}/content/${item.id}/approval`, { action: 'request' }), 200);
  expect('reviewer approves', await p(rev, `${me}/content/${item.id}/approval`, { action: 'approve' }), 200);
  expect('now it can be scheduled', await p(ed, `${me}/content/${item.id}/move`, { status: 'scheduled' }), 200);
  const edited = expect('editing approved text', await p(ed, `${me}/content/${item.id}`, { script: 'changed script' }), 200);
  check('approval removed by the change', edited.approval_reset === true && edited.approval === 'none');
  const detail = (await g(vi, `${me}/content/${item.id}`)).data;
  check('history shows who did what, by name', detail.comments.some((c) => c.by === 'Rev' && /Asked for changes: Shorter intro/.test(c.body)) && detail.comments.some((c) => c.by === 'Ed' && c.kind === 'approval'));

  // Publishing is never faked; marking done is the person's statement.
  expect('owner approves-self allowed', await p(olga, `${me}/content/${item.id}/approval`, { action: 'request' }), 200);
  expect('owner approves', await p(olga, `${me}/content/${item.id}/approval`, { action: 'approve' }), 200);
  const pub = expect('mark published', await p(olga, `${me}/content/${item.id}/move`, { status: 'published' }), 200);
  check('published date recorded by us as today', pub.status === 'published' && pub.published_on === new Date().toISOString().slice(0, 10));
  const plat = (await g(ed, `${me}/planner/platforms`)).data;
  check('no platform can publish', plat.items.every((i) => i.publish === false) && /Nothing is ever shown as published/.test(plat.note));
  check('bad platform refused', (await p(ed, `${me}/content/${item.id}`, { targets: [{ platform: 'myspace', caption: 'x' }] })).status === 400);

  // Templates and duplicates.
  const tpl = expect('template', await p(ed, `${me}/workspaces/${ws}/items`, { title: 'Weekly vlog', is_template: true, script: 'Intro, story, outro', checklist: [{ text: 'Thumbnail', done: true }] }), 201);
  check('template cannot be moved on', (await p(ed, `${me}/content/${tpl.id}/move`, { status: 'production' })).status === 409);
  const made = expect('use template', await p(ed, `${me}/content/${tpl.id}/duplicate`, {}), 201);
  check('copy is a fresh idea with unticked checklist', made.status === 'idea' && !made.is_template && made.title === 'Weekly vlog' && made.checklist[0].done === false && made.approval === 'none');
  check('templates not in normal list', !(await g(ed, `${me}/workspaces/${ws}/items`)).data.some((i) => i.id === tpl.id) && (await g(ed, `${me}/workspaces/${ws}/items?templates=1`)).data.some((i) => i.id === tpl.id));

  // Calendar filter, reminders, report.
  const cal = (await g(ed, `${me}/workspaces/${ws}/items?from=2026-12-24&to=2026-12-31`)).data;
  check('calendar range', cal.length === 1 && cal[0].id === item.id);
  const late = expect('overdue item', await p(ed, `${me}/workspaces/${ws}/items`, { title: 'Late one', due_on: '2020-01-01', assignee_id: 'ed', status: 'production' }), 201);
  const rem = (await g(ed, `${me}/planner/reminders`)).data;
  check('reminder for the assigned overdue item', rem.items.some((r) => r.item_id === late.id && r.state === 'overdue') && /Email reminders are not switched on/.test(rem.note));
  check('reviewer gets none for ed\'s items', !(await g(rev, `${me}/planner/reminders`)).data.items.some((r) => r.item_id === late.id));
  const rep = (await g(vi, `${me}/workspaces/${ws}/report`)).data;
  check('report from real rows', rep.published_in_period === 1 && rep.overdue >= 1 && rep.by_status.published === 1 && Array.isArray(rep.channels) && rep.channels.length === 0);
  check('outsider cannot read the report', (await g(out, `${me}/workspaces/${ws}/report`)).status === 404);

  // Members leave / are removed; their assignments clear.
  check('member cannot remove others', (await p(rev, `${me}/workspaces/${ws}/members/ed/remove`)).status === 403);
  expect('editor leaves', await p(ed, `${me}/workspaces/${ws}/members/ed/remove`), 200);
  check('lost access immediately', (await g(ed, `${me}/content/${item.id}`)).status === 404);
  check('assignment cleared', (await db.MediaResearchContent.findByPk(late.id)).assignee_id === null);
  check('owner cannot be removed', (await p(olga, `${me}/workspaces/${ws}/members/olga/remove`)).status === 409);

  // Export and erase cover the planner, the risk checker and the rest.
  await p(olga, `${me}/risk/check`, { title: 'A check' });
  await p(olga, `${me}/rights`, { kind: 'music', title: 'Track' });
  const ex = (await g(olga, `${me}/export`)).data;
  check('export has workspaces, risk reports, rights', ex.workspaces.some((w) => w.name === 'Studio' && w.items.length >= 3) && ex.content_risk_reports.length === 1 && ex.rights_records.length === 1);
  check('export has no fingerprint or token', !JSON.stringify(ex).includes('"fingerprint"') && !JSON.stringify(ex).includes('token_enc'));
  expect('erase', await p(olga, `${me}/erase`), 200);
  check('workspace gone for everyone', (await g(rev, `${me}/content/${item.id}`)).status === 404 && (await g(rev, `${me}/workspaces/${ws}/members`)).status === 404);
  check('her data is gone', (await db.MediaResearchContent.count({ where: { workspace_id: ws } })) === 0 && (await db.MediaResearchRiskReport.count({ where: { user_id: 'olga' } })) === 0 && (await db.MediaResearchRight.count({ where: { user_id: 'olga' } })) === 0 && (await db.MediaResearchComment.count({ where: { content_id: item.id } })) === 0);
  check('the reviewer\'s own personal workspace is untouched', (await g(rev, `${me}/workspaces`)).data.items.length >= 1);
  done(); await db.sequelize.close();
})().catch((e) => { console.error(e); process.exit(1); });
