import { checkKeys, isRecord, readJson, report, ValidationError } from './guards.ts';
import type { ValidationReport } from './guards.ts';

export const EVENT_IDS = [
  'token-generation',
  'allocation-vesting-initialization',
  'public-announcement',
  'liquidity-creation',
  'trading-opening',
  'market-data-submission',
  'public-product-launch',
] as const;

export type EventId = (typeof EVENT_IDS)[number];

export interface LifecycleEvent {
  readonly id: EventId;
  readonly order: number;
  readonly label: string;
  readonly status: 'not-occurred';
  readonly means: string;
  readonly doesNotImply: readonly string[];
}

export interface EventsDocument {
  readonly schemaVersion: 1;
  readonly tgeDefinition: {
    readonly text: string;
    readonly prerequisites: readonly EventId[];
    readonly excludes: readonly EventId[];
  };
  readonly events: readonly LifecycleEvent[];
  readonly ambiguities: readonly { readonly id: string; readonly description: string }[];
}

/** The founder-approved wording. Changing it needs a founder decision, not an edit. */
export const TGE_DEFINITION_TEXT =
  'The TGE occurs when the fixed 1,000,000,000 BAAL supply has been minted, the approved initial allocation structure has been established, all required initial allocation/vesting arrangements have been completed, and the project is technically ready for the public launch event. Public trading/liquidity is a separate event and must not be treated as evidence that the token supply was created.';

const MARKET_EVENTS: readonly EventId[] = [
  'liquidity-creation',
  'trading-opening',
  'market-data-submission',
];

export function validateEvents(doc: unknown): ValidationReport {
  const errors: string[] = [];
  if (
    !checkKeys(doc, ['schemaVersion', 'tgeDefinition', 'events', 'ambiguities'], 'events', errors)
  )
    return report(errors);
  if (doc['schemaVersion'] !== 1) errors.push('events.schemaVersion must be 1');

  const def = doc['tgeDefinition'];
  if (checkKeys(def, ['text', 'prerequisites', 'excludes'], 'events.tgeDefinition', errors)) {
    if (def['text'] !== TGE_DEFINITION_TEXT)
      errors.push('events.tgeDefinition.text must be the founder-approved wording');
    const pre = Array.isArray(def['prerequisites']) ? (def['prerequisites'] as unknown[]) : [];
    const exc = Array.isArray(def['excludes']) ? (def['excludes'] as unknown[]) : [];
    for (const id of ['token-generation', 'allocation-vesting-initialization']) {
      if (!pre.includes(id)) errors.push(`TGE prerequisites must include ${id}`);
    }
    for (const id of MARKET_EVENTS) {
      if (pre.includes(id)) errors.push(`TGE prerequisites must not include ${id}`);
      if (!exc.includes(id)) errors.push(`TGE must explicitly exclude ${id}`);
    }
  }

  const events = doc['events'];
  if (!Array.isArray(events)) {
    errors.push('events.events must be an array');
  } else {
    const ids = events.map((e: unknown) => (isRecord(e) ? e['id'] : undefined));
    if (JSON.stringify(ids) !== JSON.stringify(EVENT_IDS))
      errors.push(`events must be exactly, in order: ${EVENT_IDS.join(', ')}`);
    events.forEach((e: unknown, i) => {
      const path = `events[${i}]`;
      if (!checkKeys(e, ['id', 'order', 'label', 'status', 'means', 'doesNotImply'], path, errors))
        return;
      if (e['order'] !== i + 1) errors.push(`${path}.order must be ${i + 1}`);
      if (e['status'] !== 'not-occurred')
        errors.push(`${path}.status must be "not-occurred": nothing has happened`);
      if (typeof e['label'] !== 'string' || /^\s*launch\s*$/i.test(e['label']))
        errors.push(`${path}.label must be specific, not a bare "launch"`);
      if (typeof e['means'] !== 'string' || e['means'].length < 20)
        errors.push(`${path}.means must be a meaningful sentence`);
      if (!Array.isArray(e['doesNotImply']) || e['doesNotImply'].length === 0)
        errors.push(`${path}.doesNotImply must list what this event does not imply`);
    });
  }

  const amb = doc['ambiguities'];
  if (!Array.isArray(amb) || amb.length === 0) {
    errors.push('events.ambiguities must record the remaining ambiguity');
  } else {
    amb.forEach((a: unknown, i) => {
      checkKeys(a, ['id', 'description'], `ambiguities[${i}]`, errors);
    });
  }
  return report(errors);
}

export function loadEvents(path: string): EventsDocument {
  const raw = readJson(path);
  const result = validateEvents(raw);
  if (!result.ok) throw new ValidationError('events', result.errors);
  return raw as EventsDocument;
}
