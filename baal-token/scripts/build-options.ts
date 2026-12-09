import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from '../token/src/guards.ts';
import { renderOptionsMarkdown } from '../token/src/circulation.ts';

writeFileSync(
  join(REPO_ROOT, 'docs', '03-tokenomics', 'schedule-options.md'),
  renderOptionsMarkdown(REPO_ROOT),
);
console.log('docs/03-tokenomics/schedule-options.md written');
