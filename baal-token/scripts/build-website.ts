import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { loadAllocation } from '../token/src/allocation.ts';
import { REPO_ROOT } from '../token/src/guards.ts';
import { loadApprovedLegal } from '../website/src/approved-legal.ts';
import { buildSite } from '../website/src/site.ts';

/** Optional deploy-time settings. Both must be absolute https URLs on a public host. */
function httpsUrl(name: string): string | undefined {
  const raw = process.env[name]?.trim();
  if (!raw) return undefined;
  const url = new URL(raw);
  if (url.protocol !== 'https:' || /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(url.hostname)) {
    throw new Error(`${name} must be a public https URL, got ${raw}`);
  }
  return name === 'BAAL_SITE_URL' ? url.origin : url.href;
}

const out = join(REPO_ROOT, 'website', 'dist');
rmSync(out, { recursive: true, force: true });

const files = buildSite(loadAllocation(join(REPO_ROOT, 'token', 'allocation.json')), {
  siteUrl: httpsUrl('BAAL_SITE_URL'),
  waitlistUrl: httpsUrl('BAAL_WAITLIST_URL'),
  approved: loadApprovedLegal(REPO_ROOT),
});
for (const { file, html } of files) {
  const target = join(out, file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, html);
}
copyFileSync(join(REPO_ROOT, 'website', 'styles.css'), join(out, 'styles.css'));
copyFileSync(join(REPO_ROOT, 'website', 'consent-analytics.js'), join(out, 'consent-analytics.js'));
copyFileSync(join(REPO_ROOT, 'branding', 'baal-mark.svg'), join(out, 'logo.svg'));
copyFileSync(join(REPO_ROOT, 'branding', 'baal-mark-200.png'), join(out, 'logo-200.png'));
copyFileSync(join(REPO_ROOT, 'branding', 'baal-og.png'), join(out, 'og-image.png'));
console.log(`Built ${files.length} files into website/dist`);
