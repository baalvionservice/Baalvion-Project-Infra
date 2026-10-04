import { checkKeys, isRecord, readJson, report, ValidationError } from './guards.ts';
import type { ValidationReport } from './guards.ts';

export const AUTHORITY_STATE_IDS = [
  'pre-creation',
  'devnet-rehearsal',
  'mainnet-initial',
  'mainnet-final',
] as const;

export interface AuthorityState {
  readonly id: (typeof AUTHORITY_STATE_IDS)[number];
  readonly updateAuthority: string;
  readonly isMutable: boolean | null;
  readonly description: string;
}

export interface MetadataArchitecture {
  readonly schemaVersion: 1;
  readonly status: 'design';
  readonly asOf: string;
  readonly researchStatus: 'not-verified-no-network' | 'verified-online';
  readonly currentState: (typeof AUTHORITY_STATE_IDS)[number];
  readonly finalization: { readonly status: 'not-occurred' | 'occurred'; readonly note: string };
  readonly verifiedFacts: readonly {
    readonly id: string;
    readonly source: string;
    readonly retrievedOn: string;
    readonly fact: string;
  }[];
  readonly recommendedV1: Record<string, string>;
  readonly authorityStates: readonly AuthorityState[];
  readonly fields: readonly { name: string; decision: string; note: string }[];
  readonly unknowns: readonly { id: string; description: string }[];
}

const SINGLE_KEY = /single|transient|mint-key|deployer|personal/i;

export function validateMetadataArchitecture(doc: unknown): ValidationReport {
  const errors: string[] = [];
  const keys = [
    'schemaVersion',
    'status',
    'asOf',
    'researchStatus',
    'currentState',
    'finalization',
    'verifiedFacts',
    'recommendedV1',
    'authorityStates',
    'fields',
    'unknowns',
  ];
  if (!checkKeys(doc, keys, 'metadataArchitecture', errors)) return report(errors);
  if (doc['status'] !== 'design') errors.push('status must be "design": nothing is implemented');
  if (
    doc['researchStatus'] !== 'not-verified-no-network' &&
    doc['researchStatus'] !== 'verified-online'
  )
    errors.push('researchStatus must be not-verified-no-network or verified-online');
  if (doc['researchStatus'] === 'verified-online') {
    const vf = doc['verifiedFacts'];
    if (!Array.isArray(vf) || vf.length === 0) {
      errors.push('verified-online research must list its verifiedFacts');
    } else {
      vf.forEach((x: unknown, i) => {
        const p = `verifiedFacts[${i}]`;
        if (!checkKeys(x, ['id', 'source', 'retrievedOn', 'fact'], p, errors)) return;
        if (typeof x['source'] !== 'string' || !/^https:\/\//.test(x['source']))
          errors.push(`${p}.source must be an https URL`);
        if (typeof x['retrievedOn'] !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x['retrievedOn']))
          errors.push(`${p}.retrievedOn must be YYYY-MM-DD`);
      });
    }
  }

  const fin = doc['finalization'];
  const finalized = isRecord(fin) && fin['status'] === 'occurred';
  if (!isRecord(fin) || (fin['status'] !== 'occurred' && fin['status'] !== 'not-occurred'))
    errors.push('finalization.status must be occurred or not-occurred');
  if (doc['currentState'] === 'mainnet-final' && !finalized)
    errors.push('metadata cannot be mainnet-final before the finalization event has occurred');
  if (finalized && doc['currentState'] !== 'mainnet-final')
    errors.push('a finalization event can only be recorded in the mainnet-final state');
  if (doc['currentState'] !== 'pre-creation')
    errors.push('currentState must be pre-creation: nothing exists on-chain in this phase');

  const states = doc['authorityStates'];
  if (!Array.isArray(states)) {
    errors.push('authorityStates must be an array');
  } else {
    const ids = states.map((s: unknown) => (isRecord(s) ? s['id'] : undefined));
    if (JSON.stringify(ids) !== JSON.stringify(AUTHORITY_STATE_IDS))
      errors.push(`authorityStates must be exactly, in order: ${AUTHORITY_STATE_IDS.join(', ')}`);
    for (const s of states as unknown[]) {
      if (
        !checkKeys(
          s,
          ['id', 'updateAuthority', 'isMutable', 'description'],
          'authorityState',
          errors,
        )
      )
        continue;
      const id = String(s['id']);
      if (typeof s['updateAuthority'] !== 'string' || s['updateAuthority'] === '')
        errors.push(`${id}: updateAuthority must be stated explicitly`);
      if (id === 'mainnet-final' && s['isMutable'] !== false)
        errors.push('mainnet-final must be immutable (isMutable false)');
      if (id === 'mainnet-initial') {
        if (s['isMutable'] !== true) errors.push('mainnet-initial is mutable until finalization');
        if (SINGLE_KEY.test(String(s['updateAuthority'])))
          errors.push('mainnet-initial update authority must be a multisig, never a single key');
      }
      if (id === 'pre-creation' && s['isMutable'] !== null)
        errors.push('pre-creation has no metadata, so isMutable must be null');
    }
  }

  const fields = doc['fields'];
  if (!Array.isArray(fields)) {
    errors.push('fields must be an array');
  } else {
    const byName = new Map(
      fields.filter(isRecord).map((f) => [String(f['name']), String(f['decision'])]),
    );
    for (const f of ['name', 'symbol', 'uri']) {
      if (!byName.has(f)) errors.push(`field "${f}" must have an explicit decision`);
    }
    if (byName.get('sellerFeeBasisPoints') !== 'zero')
      errors.push('sellerFeeBasisPoints must be decided as "zero"');
    for (const f of ['creators', 'collection']) {
      if (byName.get(f) !== 'omit')
        errors.push(`field "${f}" must be omitted (no unnecessary fields)`);
    }
  }

  if (!Array.isArray(doc['unknowns']) || doc['unknowns'].length === 0)
    errors.push('unknowns must list the Metaplex facts still to verify');
  return report(errors);
}

export function loadMetadataArchitecture(path: string): MetadataArchitecture {
  const raw = readJson(path);
  const result = validateMetadataArchitecture(raw);
  if (!result.ok) throw new ValidationError('metadata architecture', result.errors);
  return raw as MetadataArchitecture;
}
