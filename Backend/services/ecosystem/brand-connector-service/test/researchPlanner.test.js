'use strict';
const test = require('node:test');
const assert = require('node:assert');

const r = require('../service/researchPlanner');

test('roles: viewers read only, reviewers comment and decide, editors write but cannot decide, only owners manage', () => {
    assert.ok(!r.can('viewer', 'edit') && !r.can('viewer', 'comment'));
    assert.ok(r.can('reviewer', 'comment') && r.can('reviewer', 'decide') && !r.can('reviewer', 'edit'));
    assert.ok(r.can('editor', 'edit') && r.can('editor', 'requestApproval') && !r.can('editor', 'decide') && !r.can('editor', 'manage'));
    assert.ok(['edit', 'comment', 'requestApproval', 'decide', 'manage'].every((a) => r.can('owner', a)));
});

test('approval flow: editors ask, reviewers decide, nobody decides what was not asked for', () => {
    const item = { approval: 'none' };
    assert.deepStrictEqual(r.approvalStep({ role: 'editor', item, action: 'request' }), { approval: 'requested' });
    assert.ok(r.approvalStep({ role: 'editor', item: { approval: 'requested' }, action: 'approve' }).error, 'an editor cannot approve their own work');
    assert.ok(r.approvalStep({ role: 'reviewer', item, action: 'approve' }).error, 'nothing was requested');
    assert.deepStrictEqual(r.approvalStep({ role: 'reviewer', item: { approval: 'requested' }, action: 'approve' }), { approval: 'approved' });
    assert.deepStrictEqual(r.approvalStep({ role: 'reviewer', item: { approval: 'requested' }, action: 'changes' }), { approval: 'changes_requested' });
    assert.ok(r.approvalStep({ role: 'viewer', item, action: 'request' }).error);
    assert.ok(r.approvalStep({ role: 'reviewer', item, action: 'request' }).error, 'reviewers do not request');
});

test('scheduling and publishing need approval only when the workspace asks for it', () => {
    const item = { approval: 'none', is_template: false };
    assert.ok(r.moveBlocked({ workspace: { require_approval: true }, item, to: 'scheduled' }));
    assert.ok(r.moveBlocked({ workspace: { require_approval: true }, item, to: 'published' }));
    assert.strictEqual(r.moveBlocked({ workspace: { require_approval: true }, item, to: 'review' }), null);
    assert.strictEqual(r.moveBlocked({ workspace: { require_approval: true }, item: { ...item, approval: 'approved' }, to: 'scheduled' }), null);
    assert.strictEqual(r.moveBlocked({ workspace: { require_approval: false }, item, to: 'published' }), null);
    assert.ok(r.moveBlocked({ workspace: {}, item, to: 'nonsense' }));
    assert.ok(r.moveBlocked({ workspace: {}, item: { is_template: true }, to: 'production' }));
});

test('changing approved content removes the approval; changing a date does not', () => {
    const item = { approval: 'approved', title: 'A', script: 'one', tags: ['x'] };
    assert.ok(r.resetsApproval(item, { script: 'two' }));
    assert.ok(r.resetsApproval(item, { tags: ['y'] }));
    assert.ok(!r.resetsApproval(item, { script: 'one' }), 'the same text is not a change');
    assert.ok(!r.resetsApproval(item, { publish_on: '2027-01-01', assignee_id: 'u' }));
    assert.ok(!r.resetsApproval({ ...item, approval: 'none' }, { script: 'two' }));
});

test('no platform claims it can publish or schedule', () => {
    const caps = r.capabilities();
    assert.strictEqual(caps.length, 7);
    assert.ok(caps.every((c) => c.publish === false && c.schedule === false && c.reason && c.manual));
    assert.ok(caps.find((c) => c.id === 'youtube').analytics, 'YouTube analytics comes through the connect flow');
});

const T = '2026-12-10';
test('reminders: overdue, today and soon are found; finished, templates and far-off items are not', () => {
    const items = [
        { id: 1, workspace_id: 1, title: 'late', status: 'production', due_on: '2026-12-08' },
        { id: 2, workspace_id: 1, title: 'today', status: 'scripting', publish_on: T },
        { id: 3, workspace_id: 1, title: 'soon', status: 'review', due_on: '2026-12-12' },
        { id: 4, workspace_id: 1, title: 'far', status: 'idea', due_on: '2026-12-30' },
        { id: 5, workspace_id: 1, title: 'done', status: 'published', due_on: '2026-12-01' },
        { id: 6, workspace_id: 1, title: 'tpl', status: 'idea', is_template: true, due_on: '2026-12-01' },
    ];
    const out = r.reminders(items, T);
    assert.deepStrictEqual(out.map((x) => [x.item_id, x.state]), [[1, 'overdue'], [2, 'today'], [3, 'soon']]);
});

test('report counts only real rows: on-time rate, weekly throughput, overdue, no invented numbers', () => {
    const items = [
        { id: 1, kind: 'video', status: 'published', publish_on: '2026-12-01', published_on: '2026-12-01' },
        { id: 2, kind: 'short', status: 'published', publish_on: '2026-12-02', published_on: '2026-12-04' },
        { id: 3, kind: 'video', status: 'published', published_on: '2026-12-03' },
        { id: 4, kind: 'video', status: 'published', publish_on: '2026-01-01', published_on: '2026-01-01' },
        { id: 5, kind: 'video', status: 'production', due_on: '2026-12-05' },
        { id: 6, kind: 'video', status: 'idea', is_template: true, due_on: '2020-01-01' },
        { id: 7, kind: 'video', status: 'idea' },
    ];
    const out = r.report(items, { today: T, days: 30 });
    assert.strictEqual(out.published_in_period, 3);
    assert.deepStrictEqual(out.on_time, { of: 2, on_time: 1, rate: 50 });
    assert.strictEqual(out.overdue, 1);
    assert.strictEqual(out.by_status.idea, 1, 'templates are not counted');
    assert.strictEqual(out.pipeline, 1);
    assert.deepStrictEqual(out.published_by_kind, { video: 2, short: 1 });
    assert.strictEqual(out.per_week.reduce((a, w) => a + w.published, 0), 3);
    assert.strictEqual(r.report([], { today: T }).on_time, null, 'no plan dates means no rate, not 0%');
});

test('30-day plan dates: the right number a week, inside 30 days, never repeated', () => {
    const n = (k) => r.plan30Dates('2027-01-01', k);
    assert.deepStrictEqual([1, 2, 3, 4, 5, 6, 7].map((k) => n(k).length), [5, 9, 13, 18, 22, 26, 30]);
    for (const k of [1, 3, 5, 7]) {
        const d = n(k);
        assert.strictEqual(new Set(d).size, d.length);
        assert.ok(d[0] === '2027-01-01' && d.at(-1) <= '2027-01-30' && d.every((x, i) => i === 0 || x > d[i - 1]));
    }
    assert.deepStrictEqual(n(3).slice(0, 3), ['2027-01-01', '2027-01-03', '2027-01-05']);
    assert.strictEqual(r.plan30Dates('2027-01-30', 7).at(-1), '2027-02-28');
    assert.strictEqual(r.plan30Dates('2027-01-01', 99).length, 30);
    assert.strictEqual(r.plan30Dates('2027-01-01', 'x').length, 13);
});

test('30-day plan progress: done, overdue, weeks, and only the chosen plan', () => {
    const item = (id, status, on, start = '2027-01-01', more = []) => ({ id, status, publish_on: on, tags: ['plan30', 'plan30:' + start, ...more], is_template: false });
    const rows = [item(1, 'published', '2027-01-01'), item(2, 'production', '2027-01-03'), item(3, 'idea', '2027-01-09'), item(4, 'archived', '2027-01-10'), item(5, 'idea', '2027-01-20'),
        item(6, 'idea', '2026-12-01', '2026-12-01'), { id: 7, status: 'idea', publish_on: '2027-01-05', tags: ['other'] }];
    const p = r.plan30Progress(rows, { today: '2027-01-08' });
    assert.strictEqual(p.start, '2027-01-01');
    assert.deepStrictEqual(p.starts, ['2027-01-01', '2026-12-01']);
    assert.deepStrictEqual([p.total, p.done, p.percent, p.overdue], [4, 1, 25, 1]);
    assert.deepStrictEqual(p.weeks.map((w) => [w.week, w.items.length]), [[1, 2], [2, 2], [3, 1]]);
    assert.strictEqual(r.plan30Progress(rows, { today: '2027-01-08', start: '2026-12-01' }).total, 1);
    const none = r.plan30Progress([], { today: '2027-01-08' });
    assert.deepStrictEqual([none.start, none.total, none.percent], [null, 0, 0]);
});
