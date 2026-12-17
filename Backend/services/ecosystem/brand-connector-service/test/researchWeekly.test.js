'use strict';
const test = require('node:test');
const assert = require('node:assert');

process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'test';
const weekly = require('../service/researchWeekly');

const digest = { from: '2026-12-07', to: '2026-12-14', channels: [{ title: 'My channel', views: 1400, views_before: 700, views_change: 100, subs: 7, best_day: { day: '2026-12-10', views: 300 } }] };

test('the email shows real figures, the stop link and the company address', () => {
  const mail = weekly.render(digest, 'a'.repeat(48));
  assert.match(mail.body, /1,400 views/);
  assert.match(mail.body, /up 100%/);
  assert.match(mail.body, /unsubscribe\?token=a{48}/);
  assert.match(mail.body, /Koraput/);
  assert.ok(mail.body.length <= 6000);
});

test('a drop and a lost subscriber read correctly', () => {
  const mail = weekly.render({ ...digest, channels: [{ ...digest.channels[0], views_change: -20, subs: -3, best_day: null }] }, 'b'.repeat(48));
  assert.match(mail.body, /down 20%/);
  assert.match(mail.body, /-3 subscribers/);
});

test('an invalid stop token is refused before any lookup', async () => {
  assert.strictEqual(await weekly.unsubscribe('nope'), false);
  assert.strictEqual(await weekly.unsubscribe(undefined), false);
});

test('the weekly job is off unless switched on', () => {
  delete process.env.RESEARCH_WEEKLY_EMAIL;
  assert.strictEqual(weekly.enabled(), false);
});
