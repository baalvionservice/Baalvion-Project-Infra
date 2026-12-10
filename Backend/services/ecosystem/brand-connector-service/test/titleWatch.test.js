'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { observe } = require('../service/titleWatch');

test('only a changed title keeps the old one and the views at the change', () => {
    assert.strictEqual(observe({ title: 'Old' }, { title: 'Old', views: 5 }, 0).old_title, undefined);
    const next = observe({ title: 'Old' }, { title: 'New', views: 7 }, 0);
    assert.deepStrictEqual([next.title, next.old_title, next.views_at_change], ['New', 'Old', 7]);
});
