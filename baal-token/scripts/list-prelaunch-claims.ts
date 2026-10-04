import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from '../token/src/guards.ts';

// Statements on the website that stop being true when a launch event happens. The list is the
// launch-day edit checklist: after each event, every line printed for it must be reviewed by a person.
const EVENTS: readonly { event: string; pattern: RegExp }[] = [
  {
    event: 'Token generation (mint exists)',
    pattern:
      /not created|no BAAL token exists|does not exist|token generation has not occurred|nothing to verify|no official token address|not published|TGE date|not live|PRE-LAUNCH/i,
  },
  {
    event: 'Liquidity creation (a pool exists)',
    pattern: /liquidity (has not|and trading have not|has not been)|not started|no liquidity/i,
  },
  {
    event: 'Trading opens',
    pattern:
      /not trading|cannot be bought|not available for purchase|no market|trading has not started/i,
  },
];

const files = readdirSync(join(REPO_ROOT, 'website', 'src')).filter((f) => f.endsWith('.ts'));
let total = 0;
for (const { event, pattern } of EVENTS) {
  console.log(`\n## ${event}`);
  for (const f of files) {
    readFileSync(join(REPO_ROOT, 'website', 'src', f), 'utf8')
      .split('\n')
      .forEach((line, i) => {
        if (pattern.test(line)) {
          total++;
          console.log(`  website/src/${f}:${String(i + 1)}  ${line.trim().slice(0, 110)}`);
        }
      });
  }
}
console.log(
  `\n${String(total)} line(s) to review. This is a checklist for a human, not an automatic rewrite.`,
);
