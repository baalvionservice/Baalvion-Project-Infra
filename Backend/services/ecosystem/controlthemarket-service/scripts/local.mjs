// Runs Control The Market on this computer only, with a throwaway database and test keys.
//   node scripts/local.mjs              start database, login service, API and website
//   node scripts/local.mjs --no-web     the same without the website
//   node scripts/local.mjs admin EMAIL  give a locally registered account staff access
//   node scripts/local.mjs reset        delete the local database and keys
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const service = path.resolve(here, '..');
const root = path.resolve(service, '../../../..');
const auth = path.join(root, 'Backend/services/identity/auth-service');
const web = path.join(root, 'Frontend/controlthemarket.com');
const local = path.join(service, '.local');
const CONTAINER = 'ctm-local-pg';
const PG_PORT = 55433;
const DB = 'ctm_local';
// The address of the local website. Set CTM_LOCAL_SITE=http://ctm.localhost:3130 to try the portal subdomains.
const SITE = process.env.CTM_LOCAL_SITE || 'http://localhost:3130';

const docker = (args, options = {}) => spawnSync('docker', args, { encoding: 'utf8', ...options });
const psql = (sql, db = DB) => {
  const r = docker(['exec', '-i', CONTAINER, 'psql', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', db, '-At'], { input: sql });
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout.trim();
};

const [command, argument] = process.argv.slice(2);

if (command === 'reset') {
  docker(['rm', '-f', CONTAINER]);
  fs.rmSync(local, { recursive: true, force: true });
  console.log('Local database and keys removed.');
  process.exit(0);
}
if (command === 'admin') {
  if (!/^[^\s'@]+@[^\s'@]+$/.test(argument || '')) throw new Error('Give the email you registered with');
  const done = psql(`UPDATE auth.team_members SET role='super_admin' WHERE user_id=(SELECT id FROM auth.users WHERE email='${argument.toLowerCase()}') RETURNING 1`);
  console.log(done.startsWith('1') ? 'Done. Sign out and sign in again.' : 'No account with that email.');
  process.exit(0);
}

// Secrets for this computer only, created on first run and never committed.
fs.mkdirSync(local, { recursive: true });
const secretsFile = path.join(local, 'secrets.json');
if (!fs.existsSync(secretsFile)) {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  fs.writeFileSync(path.join(local, 'jwt.key'), privateKey);
  fs.writeFileSync(path.join(local, 'jwt.pub'), publicKey);
  fs.writeFileSync(secretsFile, JSON.stringify({ db: crypto.randomBytes(18).toString('hex'), payout: crypto.randomBytes(32).toString('base64') }));
}
const secrets = JSON.parse(fs.readFileSync(secretsFile, 'utf8'));
const publicKey = fs.readFileSync(path.join(local, 'jwt.pub'), 'utf8');

if (docker(['inspect', CONTAINER]).status !== 0) {
  const r = docker(['run', '-d', '--name', CONTAINER, '-p', `127.0.0.1:${PG_PORT}:5432`, '-e', `POSTGRES_PASSWORD=${secrets.db}`, 'postgres:16-alpine']);
  if (r.status !== 0) throw new Error(r.stderr);
} else docker(['start', CONTAINER]);
for (let i = 0; ; i += 1) {
  // -h forces the network check, so the temporary server used during first setup is not mistaken for ready.
  if (docker(['exec', CONTAINER, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres']).status === 0) break;
  if (i > 60) throw new Error('The database did not start');
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
}
if (psql(`SELECT 1 FROM pg_database WHERE datname='${DB}'`, 'postgres') !== '1') psql(`CREATE DATABASE ${DB}`, 'postgres');
if (psql("SELECT to_regclass('ctmarket.campaigns') IS NULL") === 't') {
  const migrate = JSON.parse(fs.readFileSync(path.join(auth, 'package.json'), 'utf8')).scripts.migrate;
  if (psql("SELECT to_regclass('auth.users') IS NULL") === 't') {
    for (const file of migrate.match(/migrations\/[\w.]+\.sql/g)) psql(fs.readFileSync(path.join(auth, file), 'utf8'));
  }
  psql(fs.readFileSync(path.join(service, 'migrations/001_controlthemarket.sql'), 'utf8'));
}
if (psql("SELECT to_regclass('ctmarket.versions') IS NULL") === 't') {
  psql(fs.readFileSync(path.join(service, 'migrations/002_versions_credits_youtube.sql'), 'utf8'));
}
if (psql("SELECT to_regclass('ctmarket.connections') IS NULL") === 't') {
  psql(fs.readFileSync(path.join(service, 'migrations/003_reach.sql'), 'utf8'));
}
if (psql("SELECT to_regclass('ctmarket.post_flags') IS NULL") === 't') {
  psql(fs.readFileSync(path.join(service, 'migrations/004_business.sql'), 'utf8'));
}
if (psql("SELECT 1 FROM information_schema.columns WHERE table_schema='ctmarket' AND table_name='versions' AND column_name='style'") !== '1') {
  psql(fs.readFileSync(path.join(service, 'migrations/005_version_styles.sql'), 'utf8'));
  console.log('Database ready.');
}
if (psql("SELECT to_regclass('ctmarket.staff_invites') IS NULL") === 't') {
  psql(fs.readFileSync(path.join(service, 'migrations/006_staff_invites.sql'), 'utf8'));
}
if (psql("SELECT to_regclass('ctmarket.offers') IS NULL") === 't') {
  psql(fs.readFileSync(path.join(service, 'migrations/007_offers.sql'), 'utf8'));
}

if (psql("SELECT NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='ctmarket' AND table_name='plans' AND column_name='kind')") === 't') {
  psql(fs.readFileSync(path.join(service, 'migrations/008_plans_packs.sql'), 'utf8'));
}

if (psql("SELECT to_regclass('ctmarket.affiliates') IS NULL") === 't') {
  psql(fs.readFileSync(path.join(service, 'migrations/009_affiliates.sql'), 'utf8'));
}

if (psql("SELECT to_regclass('ctmarket.api_keys') IS NULL") === 't') {
  psql(fs.readFileSync(path.join(service, 'migrations/010_api_keys.sql'), 'utf8'));
}

if (psql("SELECT NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='ctmarket' AND table_name='creators' AND column_name='on_leaderboard')") === 't') {
  psql(fs.readFileSync(path.join(service, 'migrations/011_leaderboard.sql'), 'utf8'));
}

if (psql("SELECT NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='ctmarket' AND table_name='creators' AND column_name='referral_code')") === 't') {
  psql(fs.readFileSync(path.join(service, 'migrations/012_creator_referrals.sql'), 'utf8'));
}

if (psql("SELECT NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='ctmarket' AND table_name='creators' AND column_name='referral_bps')") === 't') {
  psql(fs.readFileSync(path.join(service, 'migrations/013_referral_percent.sql'), 'utf8'));
}

if (psql("SELECT NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='ctmarket' AND table_name='subscriptions' AND column_name='billing_interval')") === 't') {
  psql(fs.readFileSync(path.join(service, 'migrations/014_yearly_billing.sql'), 'utf8'));
}

const db = { DB_HOST: '127.0.0.1', DB_PORT: String(PG_PORT), DB_NAME: DB, DB_USER: 'postgres', DB_PASSWORD: secrets.db };
const base = { ...process.env, ...db, NODE_ENV: 'development' };
const children = [];
function start(name, cwd, args, env) {
  const log = fs.openSync(path.join(local, `${name}.log`), 'w');
  const child = spawn(process.execPath, args, { cwd, env, stdio: ['ignore', log, log] });
  child.on('exit', (code) => { if (code) console.log(`${name} stopped with code ${code}. See .local/${name}.log`); });
  children.push(child);
}

start('auth', auth, ['index.js'], {
  ...base,
  PORT: '3101',
  JWT_PRIVATE_KEY_PATH: path.join(local, 'jwt.key'),
  JWT_PUBLIC_KEY_PATH: path.join(local, 'jwt.pub'),
  REDIS_HOST: '',
  // Set as they are on the live login service: this site is found by its address, and only then
  // do email links come here. The others point nowhere, so a wrong link shows up.
  FRONTEND_URL: 'http://localhost:9',
  AUTH_PORTAL_URL: 'http://localhost:9',
  FRONTEND_URL_CTM: SITE,
  BRAND_HOST_OVERRIDES: `${new URL(SITE).host}=ctm`,
  RESET_PAGE_BRANDS: 'brand-connector,media-admin,ctm',
  CORS_ORIGINS: SITE,
  EMAIL_REQUIRE_MX: 'false',
  // No mail leaves this computer. A test can receive the sign-in emails by naming a local port.
  SMTP_HOST: process.env.CTM_LOCAL_SMTP_PORT ? '127.0.0.1' : '',
  SMTP_PORT: process.env.CTM_LOCAL_SMTP_PORT || '587',
  AWS_SES_REGION: '', SES_REGION: '',
  RATE_LIMIT_IP_MAX: '500',
});
start('api', service, ['index.js'], { ...base, SITE_URL: SITE, PORT: '3120', JWT_PUBLIC_KEY: publicKey, CTM_PAYOUT_KEY: secrets.payout });
if (command !== '--no-web') {
  const next = path.join(web, 'node_modules/next/dist/bin/next');
  start('web', web, [next, 'dev', '-p', '3130'], {
    ...process.env, SITE_URL: 'http://localhost:3130', CTM_API_URL: 'http://127.0.0.1:3120', AUTH_PROXY_TARGET: 'http://127.0.0.1:3101/v1/auth',
  });
}
console.log('Login service :3101, API :3120' + (command === '--no-web' ? '' : ', website http://localhost:3130') + '. Press Ctrl+C to stop.');
const stop = () => { for (const child of children) child.kill(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
