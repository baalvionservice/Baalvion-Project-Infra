'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { rewardFor, accrualCap, rewardDelta } = require('../lib/money');
const { postId } = require('../lib/platforms');

const RATE = 1_000_000; // Rs 10,000 per million views, in paise

test('the plan table: proportional accrual', () => {
  assert.equal(rewardFor(100_000, RATE), 100_000);      // Rs 1,000
  assert.equal(rewardFor(500_000, RATE), 500_000);      // Rs 5,000
  assert.equal(rewardFor(1_000_000, RATE), 1_000_000);  // Rs 10,000
  assert.equal(rewardFor(2_400_000, RATE), 2_400_000);  // Rs 24,000
  assert.equal(rewardFor(10_000_000, RATE), 10_000_000);
  assert.equal(rewardFor(999_999, RATE), 999_999);      // no cliff at one million
});

test('rounds down and refuses nonsense', () => {
  assert.equal(rewardFor(1, 999_999), 0);
  assert.throws(() => rewardFor(-1, RATE));
  assert.throws(() => rewardFor(1.5, RATE));
  assert.throws(() => rewardFor(10, 0));
});

test('cap follows the money actually received', () => {
  const c = { creator_pool_paise: 25_000_000, service_fee_paise: 17_500_000, operations_paise: 7_500_000 };
  assert.equal(accrualCap({ ...c, funded_paise: 0 }), 0);
  assert.equal(accrualCap({ ...c, funded_paise: 25_000_000 }), 12_500_000);
  assert.equal(accrualCap({ ...c, funded_paise: 50_000_000 }), 25_000_000);
});

test('a reward never passes the cap and corrections take back', () => {
  assert.equal(rewardDelta({ views: 5_000_000, rate: RATE, earned: 0, cap: 1_000_000, accrued: 400_000 }), 600_000);
  assert.equal(rewardDelta({ views: 5_000_000, rate: RATE, earned: 0, cap: 1_000_000, accrued: 1_000_000 }), 0);
  assert.equal(rewardDelta({ views: 200_000, rate: RATE, earned: 500_000, cap: 1_000_000, accrued: 500_000 }), -300_000);
  assert.equal(rewardDelta({ views: 500_000, rate: RATE, earned: 500_000, cap: 1_000_000, accrued: 500_000 }), 0);
});

test('the same video is recognised under different links', () => {
  const id = 'dQw4w9WgXcQ';
  for (const url of [`https://www.youtube.com/watch?v=${id}&t=3`, `https://youtu.be/${id}`, `https://youtube.com/shorts/${id}/`]) {
    assert.equal(postId('youtube', url), id);
  }
  assert.equal(postId('instagram', 'https://www.instagram.com/reel/Cabc_12/?igsh=x'), 'Cabc_12');
  assert.equal(postId('instagram', 'https://instagram.com/someone/p/Cabc_12'), 'Cabc_12');
  assert.equal(postId('tiktok', 'https://www.tiktok.com/@a/video/7300000000'), '7300000000');
  assert.equal(postId('facebook', 'https://www.facebook.com/page/videos/123456'), '123456');
  assert.equal(postId('youtube', 'https://evil.example.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(postId('instagram', 'https://www.instagram.com/someone'), null);
});
