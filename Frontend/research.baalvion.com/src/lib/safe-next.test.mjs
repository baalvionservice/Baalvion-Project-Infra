// Run: node --test src/lib/
import assert from 'node:assert/strict';
import test from 'node:test';
import { safeNext } from './safe-next.ts';

test('a login link can only lead to a page on this site', () => {
  assert.equal(safeNext('/explore?q=a'), '/explore?q=a');
  assert.equal(safeNext('/account'), '/account');
  assert.equal(safeNext(null), '/dashboard');
  for (const bad of ['//evil.example', 'https://evil.example', '/\\evil.example', '/\t/evil.example', '/\n/evil.example', '/\r/evil.example', 'javascript:alert(1)', 'evil.example', '', null, undefined]) {
    assert.equal(safeNext(bad), '/dashboard', String(bad));
  }
});
