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
  readonly researchStatus: 'not-verified-no-network';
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
    'recommendedV1',
    'authorityStates',
    'fields',
    'unknowns',
  ];
  if (!checkKeys(doc, keys, 'metadataArchitecture', errors)) return report(errors);
  if (doc['status'] !== 'design') errors.push('status must be "design": nothing is implemented');
  if (doc['researchStatus'] !== 'not-verified-no-network')
    errors.push('researchStatus must stay "not-verified-no-network" until verified online');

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
