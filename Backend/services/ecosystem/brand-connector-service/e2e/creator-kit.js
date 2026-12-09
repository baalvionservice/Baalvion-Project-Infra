// The creator media kit: a creator gives their figures, staff check them, and a verified brand chooses by them.
const { token, call, expect, check, done } = require('./lib');

(async () => {
  const boss = token('boss', ['super_admin']); const mia = token('mia'); const tom = token('tom'); const br = token('b1'); const fresh = token('new', ['member'], { email_verified: false });
  const person = (name, url) => ({ display_name: name, email: name.toLowerCase() + '@example.com', channel_url: url, niche: 'Travel', country: 'IN', listed_consent: true });
  const insta = { platform: 'instagram', url: 'https://www.instagram.com/mia', followers: 20000, handle: '@mia', monthly_views: 90000, avg_likes: 900, avg_comments: 100, posts_per_month: 12 };
  const kit = (platforms, extra = {}) => ({ platforms, audience: { countries: [{ code: 'in', percent: 60 }], languages: ['Hindi'], ages: { '18_24': 55 }, genders: { female: 70, male: 30 } }, commercial: { currency: 'INR', rate_post: 5000, rate_video: 15000, brand_work: 'Two hotel reels.' }, phone: '+91 98765 43210', ...extra });

  expect('signed out', await call(null, 'GET', '/media-creators/me/kit'), 401);
  expect('no profile yet', await call(mia, 'PUT', '/media-creators/me/kit', kit([insta])), 409);
  expect('profile', await call(mia, 'PUT', '/media-creators/me', person('Mia', 'https://instagram.com/mia')), 200);
  expect('second profile', await call(tom, 'PUT', '/media-creators/me', person('Tom', 'https://youtube.com/@real')), 200);
  expect('an unproved address cannot publish figures', await call(fresh, 'PUT', '/media-creators/me/kit', kit([insta])), 403);
  expect('no platforms', await call(mia, 'PUT', '/media-creators/me/kit', kit([])), 400);
  expect('a link on the wrong platform', await call(mia, 'PUT', '/media-creators/me/kit', kit([{ ...insta, url: 'https://evil.example/mia' }])), 400);
  expect('the same profile twice', await call(mia, 'PUT', '/media-creators/me/kit', kit([insta, { ...insta, url: insta.url + '/' }])), 400);
  expect('country shares over 100%', await call(mia, 'PUT', '/media-creators/me/kit', kit([insta], { audience: { countries: [{ code: 'IN', percent: 80 }, { code: 'US', percent: 40 }] } })), 400);
  expect('a phone that is not a phone', await call(mia, 'PUT', '/media-creators/me/kit', kit([insta], { phone: 'call me' })), 400);
  expect('they cannot set their own engagement', await call(mia, 'PUT', '/media-creators/me/kit', kit([{ ...insta, engagement_rate: 99 }])), 400);
  expect('nor claim to be checked', await call(mia, 'PUT', '/media-creators/me/kit', kit([insta], { kit_checked_at: '2026-01-01' })), 400);

  const saved = expect('save the kit', await call(mia, 'PUT', '/media-creators/me/kit', kit([insta])), 200);
  check('engagement and total are worked out', saved.kit.platforms[0].engagement_rate === 5 && saved.kit.total_followers === 20000 && saved.kit.checked_at === null);
  const yt = expect('youtube', await call(tom, 'PUT', '/media-creators/me/kit', kit([{ platform: 'youtube', url: 'https://youtube.com/@real', followers: 999999 }])), 200);
  check('a YouTube figure is kept as the creator\'s own', yt.kit.platforms[0].followers === 999999 && yt.kit.platforms[0].source === 'self_reported' && !('title' in yt.kit.platforms[0]));
  expect('a screenshot goes in as an insights document', await call(mia, 'POST', '/media/documents?kind=insights&name=insta.png', Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'), { 'Content-Type': 'image/png' }), 201);

  const all = expect('staff list', await call(boss, 'GET', '/media-creators?sort=-total_followers'), 200);
  const m = all.find((c) => c.user_id === 'mia'); const t = all.find((c) => c.user_id === 'tom');
  check('staff see figures, phone and order', all[0].user_id === 'tom' && m.phone === '+91 98765 43210' && m.total_followers === 20000);
  const files = expect('staff see her files only', await call(boss, 'GET', '/media/staff/documents?owner=mia'), 200);
  check('one file, hers', files.length === 1 && files[0].kind === 'insights');
  check('and none for him', (await call(boss, 'GET', '/media/staff/documents?owner=tom')).data.length === 0);
  expect('a member cannot mark figures checked', await call(mia, 'POST', '/media-creators/' + m.id + '/kit-check', { checked: true }), 403);
  expect('staff mark them checked', await call(boss, 'POST', '/media-creators/' + m.id + '/kit-check', { checked: true }), 200);
  const same = expect('saving the same figures keeps the check', await call(mia, 'PUT', '/media-creators/me/kit', kit([insta])), 200);
  check('still checked, and who checked is not shown', Boolean(same.kit.checked_at) && !('kit_checked_by' in (await call(mia, 'GET', '/media-creators/me')).data.profile));

  for (const row of [m, t]) for (const status of ['screening', 'approved', 'onboarding', 'active']) expect(row.user_id + ' ' + status, await call(boss, 'PATCH', '/media-creators/' + row.id, { status }), 200);
  expect('brand', await call(br, 'PUT', '/media/brand/me', { company_name: 'Brand One', website: 'https://example.com', contact_name: 'Bee', email: 'b1@example.com' }), 201);
  const bid = (await call(boss, 'GET', '/media/staff/brands')).data[0].id;
  expect('verify brand', await call(boss, 'PATCH', '/media/staff/brands/' + bid, { status: 'verified' }), 200);
  const found = expect('brand search', await call(br, 'GET', '/media/brand/creators?sort=followers'), 200);
  const seen = found.find((c) => c.id === m.id);
  check('the brand sees figures, audience, rates and the check', seen.total_followers === 20000 && seen.platforms[0].engagement_rate === 5 && seen.audience.genders.female === 70 && seen.commercial.rate_video === 15000 && Boolean(seen.figures_checked_at));
  check('but never contact details', !/98765|@example\.com|"phone"|"email"|kit_checked_by|user_id/.test(JSON.stringify(found)));
  check('biggest first', found[0].id === t.id && found[1].id === m.id);
  check('by platform', (await call(br, 'GET', '/media/brand/creators?platform=youtube')).data.map((c) => c.id).join() === String(t.id));
  check('by size', (await call(br, 'GET', '/media/brand/creators?min_followers=500000')).data.map((c) => c.id).join() === String(t.id));
  check('by country', (await call(br, 'GET', '/media/brand/creators?country=us')).data.length === 0);
  expect('nonsense filters are ignored', await call(br, 'GET', '/media/brand/creators?min_followers=abc&platform=__proto__&country=zzz&sort=drop'), 200);
  expect('shortlist', await call(br, 'PUT', '/media/brand/shortlist/' + m.id), 201);
  check('the shortlist shows the same figures', (await call(br, 'GET', '/media/brand/shortlist')).data[0].total_followers === 20000);

  const moved = expect('new figures', await call(mia, 'PUT', '/media-creators/me/kit', kit([{ ...insta, followers: 90000 }])), 200);
  check('need checking again', moved.kit.checked_at === null && (await call(br, 'GET', '/media/brand/creators?sort=followers')).data.find((c) => c.id === m.id).figures_checked_at === null);
  expect('the account download still works', await call(mia, 'GET', '/media/account/export'), 200);

  done();
})().catch((e) => { console.log('CRASH', e.stack.slice(0, 600)); process.exit(1); });
