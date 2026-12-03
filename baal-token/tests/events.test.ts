import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { EVENT_IDS, TGE_DEFINITION_TEXT, validateEvents } from '../token/src/events.ts';
import { load, mutate } from './helpers.ts';

const good = load('token', 'events.json');
const errorsOf = (doc: unknown): string => {
  const r = validateEvents(doc);
  assert.equal(r.ok, false);
  return r.errors.join('\n');
};

describe('TGE definition and event separation', () => {
  it('committed events are valid', () => {
    assert.equal(validateEvents(good).ok, true);
  });

  it('the TGE definition is the explicit founder wording', () => {
    assert.equal(good['tgeDefinition'].text, TGE_DEFINITION_TEXT);
    assert.match(good['tgeDefinition'].text, /fixed 1,000,000,000 BAAL supply has been minted/);
    assert.match(good['tgeDefinition'].text, /Public trading\/liquidity is a separate event/);
    assert.match(
      errorsOf(mutate(good, (d) => (d['tgeDefinition'].text = 'TGE is launch'))),
      /founder-approved wording/,
    );
  });

  it('has the seven events, in order, none occurred', () => {
    assert.deepEqual(
      good['events'].map((e: { id: string }) => e.id),
      [...EVENT_IDS],
    );
    assert.ok(good['events'].every((e: { status: string }) => e.status === 'not-occurred'));
    assert.match(
      errorsOf(mutate(good, (d) => (d['events'][0].status = 'occurred'))),
      /not-occurred/,
    );
  });

  it('liquidity, trading and market data are never TGE prerequisites', () => {
    for (const id of ['liquidity-creation', 'trading-opening', 'market-data-submission']) {
      assert.match(
        errorsOf(mutate(good, (d) => d['tgeDefinition'].prerequisites.push(id))),
        new RegExp(`must not include ${id}`),
      );
    }
    assert.match(
      errorsOf(mutate(good, (d) => (d['tgeDefinition'].excludes = []))),
      /must explicitly exclude liquidity-creation/,
    );
  });

  it('rejects merged or reordered events and a bare "launch" label', () => {
    assert.match(
      errorsOf(mutate(good, (d) => d['events'].splice(3, 1))),
      /events must be exactly, in order/,
    );
    assert.match(
      errorsOf(mutate(good, (d) => (d['events'][6].label = 'Launch'))),
      /not a bare "launch"/,
    );
  });

  it('records the remaining ambiguity, including the TGE timestamp circularity', () => {
    const ids = good['ambiguities'].map((a: { id: string }) => a.id);
    assert.ok(ids.includes('tge-timestamp'));
    assert.match(
      errorsOf(mutate(good, (d) => (d['ambiguities'] = []))),
      /record the remaining ambiguity/,
    );
  });

  it('token generation explicitly does not imply liquidity, trading, price or demand', () => {
    const tg = good['events'][0].doesNotImply as string[];
    for (const x of ['liquidity', 'trading', 'price or demand']) assert.ok(tg.includes(x), x);
    for (const e of good['events']) assert.ok(e.doesNotImply.length > 0, e.id);
  });
});
