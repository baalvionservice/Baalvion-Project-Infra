// Creates the local settings files from their .env.example templates. Never overwrites.
// With no arguments it covers the identity stack; or pass app folders:
//   pnpm run setup:env Frontend/jobs.baalvion.com
import { copyFileSync, constants, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const identityStack = [
  '.',
  'Backend/services/identity/auth-service',
  'Backend/services/identity/session-service',
  'Backend/services/identity/oauth-service',
  'Backend/services/platform/admin-service',
  'Frontend/admin.baalvion.com',
];

const folders = process.argv.length > 2 ? process.argv.slice(2) : identityStack;
for (const folder of folders) {
  const dir = path.resolve(root, folder);
  if (!existsSync(path.join(dir, '.env.example'))) {
    console.error(`${folder}: no .env.example found`);
    process.exitCode = 1;
    continue;
  }
  // Next.js apps read .env.local; everything else reads .env.
  const isNext = readdirSync(dir).some((name) => name.startsWith('next.config.'));
  const target = isNext ? '.env.local' : '.env';
  const label = path.join(folder, target);
  if (existsSync(path.join(dir, target))) {
    console.log(`kept     ${label}`);
    continue;
  }
  copyFileSync(path.join(dir, '.env.example'), path.join(dir, target), constants.COPYFILE_EXCL);
  console.log(`created  ${label}`);
}
