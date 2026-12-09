// The post-sign-up questions. Start the service with TRUST_PROXY_HOPS=2 on a fresh database with migrations 001-025.
const { token, call, expect, check, done } = require('./lib');

(async () => {
  const me = '/media/me/research';
  const db = require('../models');
  await db.MediaResearchSetting.upsert({ key: 'trial_days', value: 0 });
  const fay = token('fay'); const gus = token('gus');

  expect('needs sign-in', await call(null, 'GET', `${me}/profile`), 401);
  const empty = expect('empty profile', await call(fay, 'GET', `${me}/profile`), 200);
  check('starts blank and not onboarded', empty.role === null && empty.focuses.length === 0 && empty.onboarded === false);

  expect('unknown role refused', await call(fay, 'PUT', `${me}/profile`, { role: 'wizard' }), 400);
  expect('unknown focus refused', await call(fay, 'PUT', `${me}/profile`, { focuses: ['everything'] }), 400);
  expect('unknown field refused', await call(fay, 'PUT', `${me}/profile`, { is_admin: true }), 400);
  expect('country must be two letters', await call(fay, 'PUT', `${me}/profile`, { country: 'India' }), 400);

  const step1 = expect('step 1', await call(fay, 'PUT', `${me}/profile`, { role: 'creator', experience: 'growing', focuses: ['keywords', 'brand_deals'] }), 200);
  check('answers kept, still not finished', step1.role === 'creator' && step1.focuses.length === 2 && step1.onboarded === false);
  check('brand-deal work suggests the creator plan', step1.suggested_plan === 'creator');
  const team = expect('team need', await call(fay, 'PUT', `${me}/profile`, { focuses: ['team'] }), 200);
  check('a team need suggests the team plan', team.suggested_plan === 'agency');
  const solo = expect('plain keyword work', await call(gus, 'PUT', `${me}/profile`, { role: 'creator', focuses: ['keywords', 'titles'] }), 200);
  check('keyword-only work suggests the starter plan', solo.suggested_plan === 'starter');

  const fin = expect('finish', await call(fay, 'PUT', `${me}/profile`, { channel_name: 'Fay Travels', country: 'in', finish: true }), 200);
  check('finished, with channel profile and upper-cased country', fin.onboarded === true && fin.skipped === false && fin.country === 'IN' && fin.channel_name === 'Fay Travels');

  const sk = expect('skip', await call(gus, 'PUT', `${me}/profile`, { skip: true }), 200);
  check('skipping counts as done but is remembered, and keeps earlier answers', sk.onboarded === true && sk.skipped === true && sk.role === 'creator');
  check('nothing leaks across users', (await call(fay, 'GET', `${me}/profile`)).data.focuses.join() === 'team');

  const exp = expect('data export includes it', await call(fay, 'GET', `${me}/export`), 200);
  check('export carries the answers', exp && exp.about_you && exp.about_you.channel_name === 'Fay Travels');
  done();
  process.exit();
})();
