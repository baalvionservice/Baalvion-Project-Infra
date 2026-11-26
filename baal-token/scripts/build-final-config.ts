import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from '../token/src/guards.ts';
import { buildFinalConfig, renderApprovalCheckpoint } from '../token/src/final-config.ts';

const config = buildFinalConfig(REPO_ROOT);
writeFileSync(
  join(REPO_ROOT, 'token', 'final-token-config.json'),
  `${JSON.stringify(config, null, 2)}\n`,
);
mkdirSync(join(REPO_ROOT, 'docs', 'launch'), { recursive: true });
writeFileSync(
  join(REPO_ROOT, 'docs', 'launch', 'human-approval-checkpoint.md'),
  renderApprovalCheckpoint(config),
);
console.log(
  `final config written: ${String(config.allocations.length)} allocations, ${String(config.blockers.length)} blockers, approvedForMainnet=${String(config.approvedForMainnet)}`,
);
