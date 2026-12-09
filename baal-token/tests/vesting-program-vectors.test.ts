import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { OUTPUT, vectorsJson } from '../scripts/export-vesting-vectors.ts';

describe('vesting program: shared Option A vectors', () => {
  it('the JSON consumed by the Rust suite is exactly the frozen TypeScript vectors', () => {
    assert.equal(readFileSync(OUTPUT, 'utf8'), vectorsJson());
  });
});
