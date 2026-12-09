'use strict';
/**
 * Support desk — LOCAL staging verification. Builds nothing and touches nothing outside this
 * machine: every database, key and secret is created for the run and destroyed after it.
 *
 *   docker build -f deploy/consolidated/Dockerfile.node -t bv-support-verify:local .   (repo root)
 *   node Backend/services/platform/admin-service/scripts/staging/verify.js
 *
 * What runs: the real production backend image, PostgreSQL 16, Redis 7, Caddy 2 using the
 * admin.baalvion.com platform-admin route copied from deploy/consolidated/caddy/Caddyfile, and,
 * if Playwright with Chromium is installed, a real browser. Amazon SES and the OpenTelemetry
 * collector are stand-ins (fake-services.js).
 *
 * Environment (optional): STAGING_IMAGE (default bv-support-verify:local), KEEP=1 to leave the
 * containers running, SKIP_SLA=1 to skip the one-minute sweep wait. Exit code 0 = all checks passed.
 */
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const https = require('https');

const SERVICE = path.resolve(__dirname, '..', '..');
const REPO = path.resolve(SERVICE, '..', '..', '..', '..');
const IMAGE = process.env.STAGING_IMAGE || 'bv-support-verify:local';
const APPDIR = '/app/Backend/services/platform/admin-service';
const NET = 'bvstg-net';
const NAMES = ['bvstg-client', 'bvstg-caddy', 'bvstg-app', 'bvstg-fake', 'bvstg-redis', 'bvstg-pg'];
const PORT = 15443;
let CA = null; // the rig proxy's own root certificate, read from its container once it has started
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bvstg-'));
const rand = () => crypto.randomBytes(24).toString('hex');
const SECRET = { su: rand(), owner: rand(), runtime: rand(), app: rand(), token: rand(), inbound: rand() };

const docker = (args, input) => execFileSync('docker', args, { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024, env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
const dockerTry = (args, input) => {
    try { return { code: 0, out: docker(args, input) }; } catch (e) { return { code: e.status, out: `${e.stdout || ''}${e.stderr || ''}` }; }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── results ──
const results = [];
let section = '';
async function check(name, fn) {
    try {
        const note = await fn();
        results.push({ section, name, ok: true });
        console.log(`  PASS  ${name}${typeof note === 'string' ? `  [${note}]` : ''}`);
    } catch (err) {
        results.push({ section, name, ok: false, error: err.message });
        console.log(`  FAIL  ${name}\n        ${String(err.message).split('\n').slice(0, 6).join('\n        ')}`);
    }
}
const head = (s) => { section = s; console.log(`\n== ${s}`); };
function must(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const eq = (a, b, msg) => must(a === b, `${msg || 'expected equal'}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);

// ── database helpers ──
const PW = { postgres: SECRET.su, desk_owner: SECRET.owner, desk_runtime: SECRET.runtime, baalvion_app: SECRET.app };
const psqlTry = (db, sql, user = 'postgres') => dockerTry(['exec', '-i', '-e', `PGPASSWORD=${PW[user]}`, 'bvstg-pg',
    'psql', '-X', '-q', '-t', '-A', '-h', '127.0.0.1', '-U', user, '-d', db, '-v', 'ON_ERROR_STOP=1', '-f', '-'], sql);
function psql(db, sql, user) {
    const r = psqlTry(db, sql, user);
    if (r.code !== 0) throw new Error(`psql failed: ${r.out.slice(0, 600)}`);
    return r.out.trim();
}
const url = (db, user) => `postgres://${user}:${PW[user]}@bvstg-pg:5432/${db}`;
const migrate = (db, user, ...args) => dockerTry(['run', '--rm', '--network', NET, '-e', `DATABASE_URL=${url(db, user)}`,
    '--entrypoint', 'node', '-w', APPDIR, IMAGE, 'scripts/migrateSupport.js', ...args]);
const BYPASS = "SELECT set_config('app.tenant_bypass','on',false) \\g /dev/null\n";
const AUTH_STUB = `CREATE SCHEMA auth;
CREATE TABLE auth.users (id bigint PRIMARY KEY, email text UNIQUE NOT NULL, full_name text, created_at timestamptz DEFAULT now());
CREATE TABLE auth.sessions (user_id bigint, last_seen_at timestamptz);
CREATE TABLE auth.audit_logs (id bigserial PRIMARY KEY, user_id bigint, action text, resource_type text, resource_id text, metadata jsonb, ip_address text, created_at timestamptz DEFAULT now());`;
const sqlFile = (f) => fs.readFileSync(path.join(SERVICE, 'migrations', f), 'utf8');
const BASE_CHAIN = ['001_feature_flags.sql', '002_analytics.sql', '003_support.sql', '004_developer.sql', '005_ai.sql',
    '006_rls_tenant_isolation.sql', '007_payment_records.sql', '008_status_monitoring.sql', '009_status_seo_kind.sql'];
const SUPPORT_TABLES = ['support_tickets', 'support_messages', 'support_macros', 'support_agents', 'support_agent_sites',
    'support_site_settings', 'support_activity', 'support_feedback', 'support_inbound_emails'];
const fingerprint = (db) => psql(db, BYPASS + SUPPORT_TABLES.map((t) =>
    `SELECT '${t}', count(*), coalesce(md5(string_agg(x::text, '|' ORDER BY x::text)), '-') FROM admin.${t} x;`).join('\n'));

// ── keys + tokens ──
const keys = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function jwt(claims = {}, { alg = 'RS256', key = keys.privateKey } = {}) {
    const now = Math.floor(Date.now() / 1000);
    const body = `${b64({ alg, typ: 'JWT' })}.${b64({ iss: 'baalvion-auth', aud: 'baalvion-platform', iat: now, exp: now + 900, sid: crypto.randomUUID(), jti: crypto.randomUUID(), org_id: crypto.randomUUID(), roles: [], permissions: [], ...claims })}`;
    if (alg === 'none') return `${body}.`;
    if (alg === 'HS256') return `${body}.${crypto.createHmac('sha256', key).update(body).digest('base64url')}`;
    return `${body}.${crypto.sign('RSA-SHA256', Buffer.from(body), key).toString('base64url')}`;
}

// ── HTTP through Caddy ──
function http(method, host, p, { headers = {}, body, raw } = {}) {
    return new Promise((resolve, reject) => {
        const data = raw !== undefined ? raw : body === undefined ? null : JSON.stringify(body);
        const r = https.request({ host: '127.0.0.1', port: PORT, servername: host, method, path: p, ca: CA || undefined,
            headers: { Host: host, ...(data !== null ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}), ...headers } }, (res) => {
            let text = '';
            res.setEncoding('utf8');
            res.on('data', (c) => { text += c; });
            res.on('end', () => { let json = null; try { json = JSON.parse(text); } catch { /* not json */ } resolve({ status: res.statusCode, headers: res.headers, text, json }); });
        });
        r.on('error', reject);
        r.setTimeout(15000, () => r.destroy(new Error('timeout')));
        if (data !== null) r.write(data);
        r.end();
    });
}
const BFF = '/api-bff/platform/admin/v1';
const staff = (method, p, token, opts = {}) => http(method, 'admin.baalvion.com', `${BFF}${p}`, { ...opts, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(opts.headers || {}) } });
const cust = (method, domain, p, opts = {}) => http(method, 'admin.baalvion.com', `${BFF}/support/public${p}`, { ...opts, headers: { Origin: `https://${domain}`, ...(opts.token ? { Authorization: `SupportToken ${opts.token}` } : {}), ...(opts.headers || {}) } });
const inbound = (body, secret = SECRET.inbound) => staff('POST', '/support/inbound/email', null, { body, headers: { Authorization: `Bearer ${secret}` } });
const expect = (r, status, code) => {
    eq(r.status, status, `HTTP status (${r.text.slice(0, 200)})`);
    if (code) eq(r.json && r.json.error && r.json.error.code, code, 'error code');
    return r.json && r.json.data;
};

/** Requests sent from inside the Docker network, so each container is a distinct client address. */
function fromContainer(count, domain, spoof) {
    const code = `
const https=require('https');
const one=(i)=>new Promise((res)=>{const body=JSON.stringify({name:'n',email:'rl'+i+'-'+Date.now()+'@customer.invalid',subject:'s',message:'m'});
const h={Host:'admin.baalvion.com',Origin:'https://${domain}','Content-Type':'application/json','Content-Length':Buffer.byteLength(body)};
${spoof ? "h['X-Forwarded-For']='203.0.113.'+i;h['X-Real-IP']='203.0.113.'+i;" : ''}
const r=https.request({host:'bvstg-caddy',port:443,servername:'admin.baalvion.com',method:'POST',path:'${BFF}/support/public/tickets',ca:${JSON.stringify(CA)},headers:h},(s)=>{s.resume();s.on('end',()=>res(s.statusCode))});r.on('error',(e)=>res(e.message));r.end(body);});
(async()=>{const out=[];for(let i=1;i<=${count};i++)out.push(await one(i));console.log(JSON.stringify(out));})();`;
    return JSON.parse(docker(['run', '--rm', '--network', NET, '--entrypoint', 'node', IMAGE, '-e', code]).trim());
}

const fake = (what) => JSON.parse(docker(['exec', 'bvstg-fake', 'node', '-e', `fetch('http://127.0.0.1:8080/${what}').then(r=>r.text()).then(t=>process.stdout.write(t))`]));
async function mailTo(address, match = /./) {
    for (let i = 0; i < 40; i++) {
        const m = fake('sent').filter((s) => s.request.Destination.ToAddresses.includes(address) && match.test(s.request.Content.Simple.Subject.Data)).pop();
        if (m) return m;
        await sleep(250);
    }
    throw new Error(`no email to ${address} matching ${match}`);
}
const linkOf = (m) => new URL(m.request.Content.Simple.Body.Text.Data.match(/https:\/\/\S+#bv_ticket=\S+/)[0]);
const tokenOf = (m) => new URLSearchParams(linkOf(m).hash.slice(1)).get('bv_token');

// ── app container ──
let appEnv = {};
async function startApp(extra = {}, { db = 'stg', user = 'desk_runtime', wait = true } = {}) {
    dockerTry(['rm', '-f', 'bvstg-app']);
    appEnv = {
        NODE_ENV: 'production', PORT: '3021', LOG_LEVEL: 'info', DB_HOST: 'bvstg-pg', DB_NAME: db, DB_USER: user, DB_PASSWORD: PW[user], DB_SSL: 'false',
        REDIS_HOST: 'bvstg-redis', JWT_PUBLIC_KEY: keys.publicKey.replace(/\n/g, '\\n'), JWT_ISSUER: 'baalvion-auth', JWT_AUDIENCE: 'baalvion-platform',
        CORS_ORIGINS: 'https://admin.baalvion.com', SUPPORT_TOKEN_SECRET: SECRET.token, SUPPORT_INBOUND_SECRET: SECRET.inbound, TRUST_PROXY_HOPS: '1',
        AWS_ACCESS_KEY_ID: 'local-rig-not-a-key', AWS_SECRET_ACCESS_KEY: 'local-rig-not-a-key', AWS_REGION: 'ap-south-1',
        AWS_ENDPOINT_URL_SESV2: 'http://bvstg-fake:4566', OTEL_EXPORTER_OTLP_ENDPOINT: 'http://bvstg-fake:4318',
        ...extra,
    };
    const envArgs = Object.entries(appEnv).flatMap(([k, v]) => ['-e', `${k}=${v}`]);
    docker(['run', '-d', '--name', 'bvstg-app', '--network', NET, '--network-alias', 'app-platform', ...envArgs, '--entrypoint', 'node', '-w', APPDIR, IMAGE, 'index.js']);
    if (!wait) return;
    for (let i = 0; i < 60; i++) {
        await sleep(500);
        const r = dockerTry(['exec', 'bvstg-app', 'node', '-e', "fetch('http://127.0.0.1:3021/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]);
        if (r.code === 0) return;
    }
    throw new Error(`app did not become healthy:\n${dockerTry(['logs', '--tail', '40', 'bvstg-app']).out}`);
}
const logsOf = (name) => { const r = require('child_process').spawnSync('docker', ['logs', name], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); return `${r.stdout}${r.stderr}`; };
let appLogs = '';
async function restartApp(extra, opts) { appLogs += logsOf('bvstg-app'); await startApp(extra, opts); } // also resets the in-memory rate limits

function caddyfile(domains) {
    const repo = fs.readFileSync(path.join(REPO, 'deploy', 'consolidated', 'caddy', 'Caddyfile'), 'utf8').replace(/\r\n/g, '\n');
    const route = repo.match(/\thandle_path \/api-bff\/platform\/admin\/\* \{[\s\S]*?\n\t\}/);
    if (!route) throw new Error('platform-admin route not found in the repository Caddyfile');
    const page = (extraHeader) => `\t\theader Content-Type "text/html; charset=utf-8"\n${extraHeader}\t\trespond \`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Fixture site</title><body><h1>Fixture page</h1><script src="https://admin.baalvion.com${BFF}/support/public/widget.js" defer></script></body>\` 200\n`;
    const csp = "\t\theader Content-Security-Policy \"default-src 'none'; script-src https://admin.baalvion.com; connect-src https://admin.baalvion.com; style-src 'unsafe-inline'\"\n";
    const sites = [...domains, 'evil.example'].map((d) => `${d} {\n\ttls internal\n\tlog\n\thandle /csp {\n${page(csp)}\t}\n\thandle {\n${page('')}\t}\n}\n`).join('\n');
    return `{\n\tauto_https disable_redirects\n}\nadmin.baalvion.com {\n\ttls internal\n\tlog\n${route[0]}\n}\nbvstg-caddy {\n\ttls internal\n\trespond 404\n}\n${sites}`;
}

function teardown() {
    for (const n of NAMES) dockerTry(['rm', '-f', '-v', n]);
    dockerTry(['network', 'rm', NET]);
    fs.rmSync(TMP, { recursive: true, force: true });
}

async function main() {
    teardown(); fs.mkdirSync(TMP, { recursive: true });
    docker(['image', 'inspect', IMAGE]);
    docker(['network', 'create', NET]);
    docker(['run', '-d', '--name', 'bvstg-pg', '--network', NET, '-e', `POSTGRES_PASSWORD=${SECRET.su}`, 'postgres:16-alpine']);
    docker(['run', '-d', '--name', 'bvstg-redis', '--network', NET, 'redis:7-alpine']);
    for (let i = 0; i < 80 && psqlTry('postgres', 'SELECT 1;').code !== 0; i++) await sleep(500);

    const sites = JSON.parse(docker(['run', '--rm', '--entrypoint', 'node', '-w', APPDIR, IMAGE, '-e',
        "console.log(JSON.stringify(require('@baalvion/sites').allSites().filter(s=>s.domains[0]).slice(0,2).map(s=>({id:s.id,domain:s.domains[0]}))))"]).trim());
    const [A, B] = sites;
    console.log(`Image ${IMAGE}; registry fixtures: ${A.id} (${A.domain}), ${B.id} (${B.domain}) — resolved to this machine only`);

    for (const r of ['desk_owner', 'desk_runtime', 'baalvion_app']) psql('postgres', `CREATE ROLE ${r} LOGIN PASSWORD '${PW[r]}' NOSUPERUSER;`);

    // ───────────────────────────── migrations ─────────────────────────────
    head('Fresh database');
    psql('postgres', 'CREATE DATABASE stg_fresh OWNER desk_owner;');
    psql('stg_fresh', AUTH_STUB, 'desk_owner');
    await check('--status on an empty database reports "not migrated" (exit 2)', () => eq(migrate('stg_fresh', 'desk_owner', '--status').code, 2));
    await check('--apply builds the whole schema; --status then says ready', () => {
        const r = migrate('stg_fresh', 'desk_owner', '--apply', '--confirm-database', 'stg_fresh');
        eq(r.code, 0, r.out);
        eq(migrate('stg_fresh', 'desk_owner', '--status').code, 0);
    });
    await check('the existing admin migration chain 001–009 then applies on top without error', () => {
        for (const f of BASE_CHAIN) psql('stg_fresh', sqlFile(f), 'desk_owner');
        eq(migrate('stg_fresh', 'desk_owner', '--status').code, 0);
    });

    head('Existing database (001–009 applied, row-level security on, old-format ticket)');
    psql('postgres', 'CREATE DATABASE stg OWNER desk_owner;');
    psql('stg', AUTH_STUB, 'desk_owner');
    for (const f of BASE_CHAIN) psql('stg', sqlFile(f), 'desk_owner');
    psql('stg', `${BYPASS}INSERT INTO admin.support_tickets (ticket_number, subject, requester_email) VALUES ('OLD-1', 'legacy ticket', '  Legacy@Customer.Invalid ');
INSERT INTO admin.support_messages (ticket_id, author_type, body) SELECT id, 'customer', 'legacy message' FROM admin.support_tickets;`, 'desk_owner');
    await check('--dry-run succeeds and changes nothing', () => {
        const before = psql('stg', "SELECT count(*) FROM information_schema.columns WHERE table_schema='admin';");
        const r = migrate('stg', 'desk_owner', '--dry-run');
        eq(r.code, 0, r.out);
        eq(psql('stg', "SELECT count(*) FROM information_schema.columns WHERE table_schema='admin';"), before);
    });
    await check('--apply refuses the wrong database name', () => must(migrate('stg', 'desk_owner', '--apply', '--confirm-database', 'baalvion').code === 1));
    psql('postgres', 'CREATE DATABASE stg_premigration TEMPLATE stg OWNER desk_owner;');
    await check('--apply keeps the old ticket and back-fills its normalised email under row-level security', () => {
        const r = migrate('stg', 'desk_owner', '--apply', '--confirm-database', 'stg');
        eq(r.code, 0, r.out);
        eq(psql('stg', `${BYPASS}SELECT coalesce(requester_email_norm,'<null>') || '|' || subject FROM admin.support_tickets WHERE ticket_number='OLD-1';`, 'desk_owner'), 'legacy@customer.invalid|legacy ticket');
    });
    await check('--apply a second time is harmless', () => eq(migrate('stg', 'desk_owner', '--apply', '--confirm-database', 'stg').code, 0));

    head('Database roles');
    await check('--grant-to gives a non-owner runtime role the desk privileges', () => {
        const r = migrate('stg', 'desk_owner', '--grant-to', 'desk_runtime', '--confirm-database', 'stg');
        eq(r.code, 0, r.out);
        // Platform tables the desk reads/writes that this rig stubs.
        psql('stg', 'GRANT USAGE ON SCHEMA auth TO desk_runtime; GRANT SELECT ON auth.users, auth.sessions TO desk_runtime; GRANT SELECT, INSERT ON auth.audit_logs TO desk_runtime; GRANT USAGE ON SEQUENCE auth.audit_logs_id_seq TO desk_runtime;', 'desk_owner');
    });
    await check('--status as the runtime role: ready, not superuser, cannot alter history', () => {
        const r = migrate('stg', 'desk_runtime', '--status');
        eq(r.code, 0, r.out);
        must(/superuser=false bypassrls=false row-level-security=true can-alter-history=false/.test(r.out), r.out);
    });
    for (const [what, sql] of [
        ['UPDATE history', "UPDATE admin.support_activity SET action='x';"], ['DELETE history', 'DELETE FROM admin.support_activity;'],
        ['TRUNCATE history', 'TRUNCATE admin.support_activity;'], ['disable the history triggers', 'ALTER TABLE admin.support_activity DISABLE TRIGGER ALL;'],
        ['turn off row-level security', 'ALTER TABLE admin.support_tickets DISABLE ROW LEVEL SECURITY;'], ['drop a desk table', 'DROP TABLE admin.support_feedback;'],
    ]) {
        await check(`runtime role cannot ${what}`, () => {
            const r = psqlTry('stg', sql, 'desk_runtime');
            must(r.code !== 0 && /permission denied|must be owner/.test(r.out), r.out || 'statement succeeded');
        });
    }
    await check('role "baalvion_app" without superuser is reported as unusable (--status exit 3)', () => {
        psql('postgres', 'CREATE DATABASE stg_approle TEMPLATE stg OWNER desk_owner;');
        eq(migrate('stg_approle', 'desk_owner', '--grant-to', 'baalvion_app', '--confirm-database', 'stg_approle').code, 0);
        const r = migrate('stg_approle', 'baalvion_app', '--status');
        eq(r.code, 3, r.out);
    });
    await check('--apply run AS "baalvion_app" is refused rather than half-migrating existing rows', () => {
        psql('postgres', 'CREATE DATABASE stg_approle2 TEMPLATE stg_premigration OWNER desk_owner;');
        psql('stg_approle2', 'GRANT desk_owner TO baalvion_app;');
        const r = migrate('stg_approle2', 'baalvion_app', '--apply', '--confirm-database', 'stg_approle2');
        psql('stg_approle2', 'REVOKE desk_owner FROM baalvion_app;');
        must(r.code !== 0, `apply succeeded: ${r.out}`);
    });

    // ───────────────────────────── application ─────────────────────────────
    docker(['run', '-d', '--name', 'bvstg-fake', '--network', NET, '-v', `${path.join(__dirname, 'fake-services.js')}:/tmp/fake.js:ro`, '--entrypoint', 'node', IMAGE, '/tmp/fake.js']);
    await startApp();
    fs.writeFileSync(path.join(TMP, 'Caddyfile'), caddyfile([A.domain, B.domain]));
    docker(['create', '--name', 'bvstg-caddy', '--network', NET, '-p', `127.0.0.1:${PORT}:443`, 'caddy:2-alpine']);
    docker(['cp', path.join(TMP, 'Caddyfile'), 'bvstg-caddy:/etc/caddy/Caddyfile']);
    docker(['start', 'bvstg-caddy']);
    for (let i = 0; i < 60; i++) {
        try {
            CA = CA || docker(['exec', 'bvstg-caddy', 'cat', '/data/caddy/pki/authorities/local/root.crt']);
            if ((await staff('GET', '/support/me')).status === 401) break;
        } catch { /* starting */ }
        await sleep(500);
    }

    head('API authentication (through the repository Caddy route)');
    const ids = { platform: '101', agentA: '102', agentB: '103', readonly: '104', nobody: '105' }; // integer account ids, as auth-service issues
    psql('stg', Object.entries(ids).map(([k, v]) => `INSERT INTO auth.users (id,email,full_name) VALUES ('${v}','${k.toLowerCase()}@staff.invalid','${k}');`).join('\n'), 'desk_owner');
    const T = (who, claims) => jwt({ sub: ids[who], ...claims });
    const admin = () => T('platform', { roles: ['platform_admin'] });
    const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
    const now = Math.floor(Date.now() / 1000);
    await check('platform_admin token is accepted', async () => expect(await staff('GET', '/support/me', admin()), 200));
    for (const [name, token] of [
        ['no token', null], ['garbage token', 'abc.def.ghi'], ['expired token', admin.call(null) && T('platform', { roles: ['platform_admin'], iat: now - 7200, exp: now - 3600 })],
        ['wrong issuer', T('platform', { roles: ['platform_admin'], iss: 'someone-else' })], ['wrong audience', T('platform', { roles: ['platform_admin'], aud: 'another-api' })],
        ['impersonation issuer', T('platform', { roles: ['platform_admin'], iss: 'baalvion-auth-impersonation', impersonation: true })],
        ['signed by another key', jwt({ sub: ids.platform, roles: ['platform_admin'] }, { key: other.privateKey })],
        ['alg=none', jwt({ sub: ids.platform, roles: ['platform_admin'] }, { alg: 'none' })],
        ['HS256 signed with the public key', jwt({ sub: ids.platform, roles: ['platform_admin'] }, { alg: 'HS256', key: keys.publicKey })],
    ]) {
        await check(`rejected 401: ${name}`, async () => expect(await staff('GET', '/support/tickets', token), 401));
    }
    await check('CSRF: a token in a cookie is ignored (the API only reads the Authorization header)', async () => {
        const t = admin();
        expect(await staff('POST', `/support/agents`, null, { body: {}, headers: { Cookie: `access_token=${t}; token=${t}`, Origin: 'https://evil.example' } }), 401);
    });
    await check('CORS: a foreign origin gets no permission on staff or public routes', async () => {
        const s = await staff('OPTIONS', '/support/tickets', null, { headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'GET' } });
        must(s.headers['access-control-allow-origin'] !== 'https://evil.example' && s.headers['access-control-allow-origin'] !== '*', 'staff route allowed evil origin');
        const p = await cust('OPTIONS', 'evil.example', '/tickets', { headers: { 'Access-Control-Request-Method': 'POST' } });
        must(!p.headers['access-control-allow-origin'], 'public route allowed evil origin');
        const ok = await cust('OPTIONS', A.domain, '/tickets', { headers: { 'Access-Control-Request-Method': 'POST' } });
        eq(ok.headers['access-control-allow-origin'], `https://${A.domain}`);
        must(!ok.headers['access-control-allow-credentials'], 'credentials must not be allowed');
    });
    await check('a revoked session (Redis JTI blacklist) is refused', async () => {
        const jti = crypto.randomUUID();
        const t = T('platform', { roles: ['platform_admin'], jti });
        expect(await staff('GET', '/support/me', t), 200);
        docker(['exec', 'bvstg-redis', 'redis-cli', 'set', `auth:blacklist:${jti}`, '1', 'EX', '600']);
        expect(await staff('GET', '/support/me', t), 401);
    });

    head('Onboarding and staff restrictions');
    await check('platform admin enables two websites and grants three staff', async () => {
        for (const [s, mail] of [[A, 'brand-a@staging.invalid'], [B, 'brand-b@staging.invalid']]) expect(await staff('PUT', `/support/sites/${s.id}`, admin(), { body: { enabled: true, supportEmail: mail } }), 200);
        for (const [who, role, site] of [['agentA', 'support_agent', A], ['agentB', 'support_agent', B], ['readonly', 'support_readonly', A]]) {
            expect(await staff('POST', '/support/agents', admin(), { body: { userId: ids[who], role, siteIds: [site.id] } }), 201);
        }
    });
    for (const [name, claims] of [['signed-in user with no desk record', {}], ['super_admin', { roles: ['super_admin'] }], ['organisation owner/admin', { roles: ['owner', 'admin'] }], ['platform_support_admin', { roles: ['platform_support_admin'] }]]) {
        await check(`403: ${name}`, async () => expect(await staff('GET', '/support/tickets', T('nobody', claims)), 403));
    }

    head('Customer journey');
    const custA = 'journey@customer.invalid';
    let made; let ticketId; let mailbox;
    await check('web form creates a ticket for the brand of the page origin', async () => {
        made = expect(await cust('POST', A.domain, '/tickets', { body: { name: 'Journey', email: custA, subject: 'CANARY-SUBJECT broken', message: 'CANARY-MESSAGE please help', category: 'technical' } }), 201);
        ticketId = made.ticketId;
        must(made.ticketNumber && made.accessToken && made.accessExpiresAt);
    });
    await check('acknowledgement goes through the real SES client: support sender, brand reply-to, link in the URL fragment', async () => {
        const m = await mailTo(custA);
        must(/support@baalvion\.com/.test(m.request.FromEmailAddress), m.request.FromEmailAddress);
        eq(m.request.ReplyToAddresses[0], 'brand-a@staging.invalid');
        must(m.request.Content.Simple.Subject.Data.startsWith(`[${made.ticketNumber}]`));
        must(!JSON.stringify(m.request.Content).includes('CANARY'), 'acknowledgement repeats submitted text');
        const l = linkOf(m);
        eq(l.hostname, A.domain); eq(l.search, '');
        return `ConfigurationSetName=${m.request.ConfigurationSetName}`;
    });
    await check('agent of the brand sees and answers it; agent of the other brand gets 404 on every ticket route', async () => {
        expect(await staff('GET', `/support/tickets/${ticketId}`, T('agentA')), 200);
        for (const [m, p, body] of [['GET', ''], ['GET', '/messages'], ['GET', '/activity'], ['PATCH', '', { priority: 'low' }], ['POST', '/messages', { body: 'x' }], ['POST', '/escalate', { reason: 'x' }], ['POST', '/close', {}], ['POST', '/revoke-access', {}]]) {
            expect(await staff(m, `/support/tickets/${ticketId}${p}`, T('agentB'), body ? { body } : {}), 404);
        }
        const list = expect(await staff('GET', '/support/tickets', T('agentB')), 200);
        eq(list.pagination.total, 0);
        expect(await staff('GET', `/support/tickets?siteId=${A.id}`, T('agentB')), 403);
        expect(await staff('POST', `/support/tickets/${ticketId}/messages`, T('agentA'), { body: { body: 'STAFF-ANSWER one' } }), 201);
    });
    await check('read-only staff cannot reply, export CSV, manage staff or erase', async () => {
        expect(await staff('POST', `/support/tickets/${ticketId}/messages`, T('readonly'), { body: { body: 'x' } }), 403);
        expect(await staff('GET', '/support/reports/tickets.csv', T('readonly')), 403);
        expect(await staff('POST', '/support/agents', T('readonly'), { body: {} }), 403);
        expect(await staff('POST', '/support/privacy/erase', T('agentA'), { body: { email: custA, reason: 'request 1' } }), 403);
    });
    await check('the web-form token does not show the staff reply; the emailed link does', async () => {
        const limited = expect(await cust('GET', A.domain, `/tickets/${made.ticketNumber}`, { token: made.accessToken }), 200);
        must(limited.repliesByEmail && !JSON.stringify(limited).includes('STAFF-ANSWER'));
        mailbox = tokenOf(await mailTo(custA, /Re: /));
        const full = expect(await cust('GET', A.domain, `/tickets/${made.ticketNumber}`, { token: mailbox }), 200);
        must(!full.repliesByEmail && JSON.stringify(full).includes('STAFF-ANSWER'));
    });
    await check('the link is useless from another brand, and for another ticket', async () => {
        expect(await cust('GET', B.domain, `/tickets/${made.ticketNumber}`, { token: mailbox }), 404);
        expect(await cust('GET', A.domain, '/tickets/BV-999999', { token: mailbox }), 404);
    });
    await check('customer replies by email: authenticated mail joins the thread via the SES message id', async () => {
        const sent = await mailTo(custA, /Re: /);
        const r = expect(await inbound({ messageId: 'reply-1@customer.invalid', from: custA, to: ['brand-a@staging.invalid'], subject: 'Re: my problem', text: 'EMAIL-REPLY', inReplyTo: `<${sent.messageId}@ap-south-1.amazonses.com>`, authVerdict: { dmarc: 'PASS' } }), 200);
        eq(r.status, 'linked', JSON.stringify(r)); eq(String(r.ticketId), String(ticketId));
    });
    await check('SPF and DKIM passes without DMARC (spoofable From:) do not join the thread', async () => {
        eq(expect(await inbound({ messageId: 'forged-spf@x.invalid', from: custA, to: ['brand-a@staging.invalid'], subject: `Re: [${made.ticketNumber}]`, text: 'FORGED-SPF', authVerdict: { spf: 'PASS', dkim: 'PASS', dmarc: 'GRAY' } }), 200).status, 'ticket_created');
    });
    await check('forged / unauthenticated mail does not join the thread; wrong secret and DMARC fail are refused', async () => {
        const r = expect(await inbound({ messageId: 'forged-1@x.invalid', from: custA, to: ['brand-a@staging.invalid'], subject: `Re: [${made.ticketNumber}]`, text: 'FORGED' }), 200);
        eq(r.status, 'ticket_created');
        expect(await inbound({ messageId: 'f-2@x.invalid', from: custA, to: ['brand-a@staging.invalid'], text: 'x' }, 'wrong-secret-wrong-secret-wrong-secret'), 401);
        eq(expect(await inbound({ messageId: 'f-3@x.invalid', from: custA, to: ['brand-a@staging.invalid'], text: 'x', authVerdict: { dmarc: 'FAIL' } }), 200).status, 'rejected');
        eq(expect(await inbound({ messageId: 'reply-1@customer.invalid', from: custA, to: ['brand-a@staging.invalid'], text: 'x' }), 200).status, 'duplicate');
    });
    await check('resolve -> feedback request -> rating once only -> close -> no further reply', async () => {
        expect(await staff('PATCH', `/support/tickets/${ticketId}`, T('agentA'), { body: { status: 'resolved' } }), 200);
        const t = tokenOf(await mailTo(custA, /How did we do/));
        expect(await cust('POST', A.domain, `/tickets/${made.ticketNumber}/feedback`, { token: t, body: { rating: 9 } }), 400);
        expect(await cust('POST', A.domain, `/tickets/${made.ticketNumber}/feedback`, { token: t, body: { rating: 5 } }), 201);
        expect(await cust('POST', A.domain, `/tickets/${made.ticketNumber}/feedback`, { token: t, body: { rating: 1 } }), 409);
        expect(await cust('POST', A.domain, `/tickets/${made.ticketNumber}/messages`, { token: t, body: { message: 'one more thing' } }), 201);
        eq(expect(await staff('GET', `/support/tickets/${ticketId}`, T('agentA')), 200).status, 'open', 'a reply reopens a resolved ticket');
        expect(await staff('POST', `/support/tickets/${ticketId}/close`, T('agentA'), { body: { resolution: 'done' } }), 200);
        expect(await cust('POST', A.domain, `/tickets/${made.ticketNumber}/messages`, { token: t, body: { message: 'x' } }), 409);
        expect(await staff('POST', `/support/tickets/${ticketId}/escalate`, T('agentA'), { body: { reason: 'late' } }), 409);
    });
    await check('expired link and revoked link are the same 404', async () => {
        const mint = (offsetMs) => { // signed with this run's secret, as the service would
            const exp = Math.floor((Date.now() + offsetMs) / 1000);
            return `${exp}.0.${crypto.createHmac('sha256', SECRET.token).update(`support-ticket:v3:mailbox:${ticketId}:${exp}:0`).digest('base64url')}`;
        };
        expect(await cust('GET', A.domain, `/tickets/${made.ticketNumber}`, { token: mint(60000) }), 200);
        expect(await cust('GET', A.domain, `/tickets/${made.ticketNumber}`, { token: mint(-60000) }), 404, 'NOT_FOUND');
        expect(await staff('POST', `/support/tickets/${ticketId}/revoke-access`, T('agentA')), 200);
        expect(await cust('GET', A.domain, `/tickets/${made.ticketNumber}`, { token: mailbox }), 404, 'NOT_FOUND');
    });
    await restartApp();
    await check('billing ("refund") request is an ordinary ticket: the desk exposes no refund or payment action', async () => {
        const r = expect(await cust('POST', A.domain, '/tickets', { body: { email: 'refund@customer.invalid', subject: 'refund please', message: 'I want my money back', category: 'billing' } }), 201);
        eq(expect(await staff('GET', `/support/tickets/${r.ticketId}`, T('agentA')), 200).category, 'billing');
        expect(await staff('POST', `/support/tickets/${r.ticketId}/refund`, admin(), { body: {} }), 404);
        expect(await cust('POST', A.domain, `/tickets/${r.ticketNumber}/refund`, { token: r.accessToken, body: {} }), 401); // no such public route: falls through to staff auth
    });
    await check('8 simultaneous submissions get 8 distinct ticket numbers', async () => {
        const rs = await Promise.all(Array.from({ length: 8 }, (_, i) => cust('POST', A.domain, '/tickets', { body: { email: `par${i}@customer.invalid`, subject: 's', message: 'm' } })));
        eq(new Set(rs.map((r) => expect(r, 201).ticketNumber)).size, 8);
    });
    await check('two simultaneous ratings of one ticket: exactly one is stored', async () => {
        const r = expect(await cust('POST', B.domain, '/tickets', { body: { email: 'race@customer.invalid', subject: 's', message: 'm' } }), 201);
        expect(await staff('PATCH', `/support/tickets/${r.ticketId}`, T('agentB'), { body: { status: 'resolved' } }), 200);
        const two = await Promise.all([1, 5].map((rating) => cust('POST', B.domain, `/tickets/${r.ticketNumber}/feedback`, { token: r.accessToken, body: { rating } })));
        eq(two.map((x) => x.status).sort().join(), '201,409');
    });

    head('Rate limiting, proxy trust and abuse');
    await restartApp();
    await check('one client is limited to 10 new tickets a minute; forged X-Forwarded-For through Caddy does not help', () => {
        const codes = fromContainer(13, A.domain, true);
        eq(codes.filter((c) => c === 201).length, 10, JSON.stringify(codes));
        eq(codes.filter((c) => c === 429).length, 3, JSON.stringify(codes));
    });
    await check('another client address still has its own allowance (TRUST_PROXY_HOPS=1)', async () => expect(await cust('POST', A.domain, '/tickets', { body: { email: 'other-ip@customer.invalid', subject: 's', message: 'm' } }), 201));
    await restartApp({ TRUST_PROXY_HOPS: '' });
    await check('control: without TRUST_PROXY_HOPS every customer shares the proxy\'s allowance', async () => {
        fromContainer(10, A.domain, false);
        expect(await cust('POST', A.domain, '/tickets', { body: { email: 'shared@customer.invalid', subject: 's', message: 'm' } }), 429);
    });
    await restartApp();
    await check('per-address ceiling across brands', async () => {
        const codes = [];
        for (let i = 0; i < 7; i++) codes.push((await cust('POST', i % 2 ? B.domain : A.domain, '/tickets', { body: { email: 'flood@customer.invalid', subject: 's', message: 'm' } })).status);
        eq(codes.join(), '201,201,201,201,201,429,429');
    });
    await restartApp();
    await check('malformed and oversized bodies are 4xx', async () => {
        expect(await cust('POST', A.domain, '/tickets', { raw: '{"message":"CANARY-BADJSON", ' }), 400, 'INVALID_BODY');
        expect(await cust('POST', A.domain, '/tickets', { body: { message: 'x'.repeat(80000) } }), 413, 'PAYLOAD_TOO_LARGE');
        expect(await staff('POST', '/support/inbound/email', null, { raw: '{"text":"CANARY-BADMAIL', headers: { Authorization: `Bearer ${SECRET.inbound}` } }), 400, 'INVALID_BODY');
    });
    await check('unregistered origin is refused', async () => expect(await cust('POST', 'evil.example', '/tickets', { body: { email: 'e@customer.invalid', subject: 's', message: 'm' } }), 400, 'UNKNOWN_SITE'));

    head('Suspension');
    await check('suspending an agent takes effect on their next request, with the same token', async () => {
        const t = T('agentA');
        expect(await staff('GET', '/support/tickets', t), 200);
        expect(await staff('PATCH', `/support/agents/${ids.agentA}/status`, admin(), { body: { status: 'suspended' } }), 200);
        expect(await staff('GET', '/support/tickets', t), 403);
        expect(await staff('PATCH', `/support/agents/${ids.agentA}/status`, admin(), { body: { status: 'active' } }), 200);
    });

    head('OPEN risks, demonstrated (PASS = the weakness exists today; these are NOT fixed)');
    await restartApp();
    await check('OPEN MFA: a platform_admin token with no evidence of a second factor has the whole desk', async () => {
        expect(await staff('GET', '/support/tickets', admin()), 200);
        expect(await staff('GET', '/support/agents', admin()), 200);
    });
    await check('OPEN revocation: admin-service ignores the session-level revocation marker (auth:session_revoked:<sid>)', async () => {
        const sid = crypto.randomUUID();
        const t = T('platform', { roles: ['platform_admin'], sid });
        docker(['exec', 'bvstg-redis', 'redis-cli', 'set', `auth:session_revoked:${sid}`, '1', 'EX', '600']);
        expect(await staff('GET', '/support/me', t), 200);
    });
    await check('OPEN revocation: with Redis down, a token on the revocation list is accepted again', async () => {
        const jti = crypto.randomUUID();
        const t = T('platform', { roles: ['platform_admin'], jti });
        docker(['exec', 'bvstg-redis', 'redis-cli', 'set', `auth:blacklist:${jti}`, '1', 'EX', '600']);
        expect(await staff('GET', '/support/me', t), 401);
        docker(['stop', '-t', '1', 'bvstg-redis']);
        try {
            await sleep(1500);
            expect(await staff('GET', '/support/me', t), 200);
        } finally { docker(['start', 'bvstg-redis']); await sleep(1500); }
    });
    await restartApp();
    await check('OPEN bots: a script that sets the Origin header files tickets with no challenge', async () => {
        expect(await cust('POST', A.domain, '/tickets', { body: { email: 'script@customer.invalid', subject: 's', message: 'm' } }), 201);
    });
    await check('OPEN webhook: the shared secret alone lets its holder assert a DMARC pass and speak as a customer', async () => {
        const made = expect(await cust('POST', A.domain, '/tickets', { body: { email: 'victim@customer.invalid', subject: 's', message: 'm' } }), 201);
        const r = expect(await inbound({ messageId: 'made-up@attacker.invalid', from: 'victim@customer.invalid', to: ['brand-a@staging.invalid'], subject: `Re: [${made.ticketNumber}]`, text: 'ASSERTED', authVerdict: { dmarc: 'PASS' } }), 200);
        eq(r.status, 'linked', JSON.stringify(r)); eq(String(r.ticketId), String(made.ticketId));
    });
    await restartApp();

    await browserChecks({ A, mailTo, admin, staff, restartApp });

    head('SLA sweep timer');
    if (process.env.SKIP_SLA === '1') console.log('  (skipped: SKIP_SLA=1)');
    else {
        await restartApp({ SUPPORT_SLA_SWEEP_MS: '60000' });
        await check('the timer started by index.js marks an overdue ticket within about a minute', async () => {
            const r = expect(await cust('POST', A.domain, '/tickets', { body: { email: 'sla@customer.invalid', subject: 's', message: 'm' } }), 201);
            psql('stg', `${BYPASS}UPDATE admin.support_tickets SET sla_deadline = now() - interval '1 hour' WHERE id = '${r.ticketId}';`, 'desk_owner');
            for (let i = 0; i < 45; i++) {
                await sleep(2000);
                if (psql('stg', `${BYPASS}SELECT sla_breached FROM admin.support_tickets WHERE id = '${r.ticketId}';`, 'desk_owner') === 't') return;
            }
            throw new Error('not marked after 90 s');
        });
    }

    head('Sensitive data in logs and telemetry');
    await sleep(17000); // one metrics/trace export interval
    appLogs += logsOf('bvstg-app');
    const allMail = fake('sent');
    const tokens = [made && made.accessToken, mailbox, ...allMail.filter((m) => /#bv_ticket=/.test(m.request.Content.Simple.Body.Text.Data)).map(tokenOf)].filter(Boolean);
    const leaks = (hay) => [
        ...tokens.filter((t) => hay.includes(t.split('.')[2])).map(() => 'customer access token'),
        ...['CANARY-MESSAGE', 'CANARY-SUBJECT', 'CANARY-BADJSON', 'CANARY-BADMAIL', 'STAFF-ANSWER', 'EMAIL-REPLY'].filter((c) => hay.includes(c)),
        ...[SECRET.token, SECRET.inbound, SECRET.runtime].filter((s) => hay.includes(s)).map(() => 'server secret'),
    ];
    await check('application log: no access tokens, message text, request bodies or secrets', () => { const l = [...new Set(leaks(appLogs))]; must(!l.length, `found: ${l.join(', ')}`); });
    await check('proxy access log: no access tokens or secrets', () => { const l = [...new Set(leaks(logsOf('bvstg-caddy')))]; must(!l.length, `found: ${l.join(', ')}`); });
    const exported = fake('telemetry');
    await check('telemetry export: no access tokens, message text, secrets or Authorization values', () => {
        must(exported.length > 0, 'nothing was exported, so nothing is proved');
        const blob = exported.map((e) => e.body).join('\n');
        const l = [...new Set(leaks(blob))];
        if (/Bearer\s+eyJ/.test(blob)) l.push('bearer token');
        if (/@customer\.invalid/.test(blob)) l.push('customer email address');
        const around = (needle) => { const i = blob.indexOf(needle); return i < 0 ? '' : `\n...${blob.slice(Math.max(0, i - 300), i + 60).replace(/[^\x20-\x7e]/g, '.')}...`; };
        must(!l.length, `found: ${l.join(', ')}${around('@customer.invalid')}${around('STAFF-ANSWER')}`);
        return `${exported.length} export request(s), ${blob.length} bytes inspected`;
    });
    await check('application log: no customer email addresses', () => {
        const lines = appLogs.split('\n').filter((l) => l.includes('@customer.invalid'));
        must(!lines.length, `${lines.length} line(s), e.g. ${lines[0] && lines[0].slice(0, 300)}`);
    });

    // ───────────────────────────── backup / rollback ─────────────────────────────
    head('Backup, restore and rollback (on the database used above)');
    dockerTry(['rm', '-f', 'bvstg-app']);
    const before = fingerprint('stg');
    await check('pg_dump -> pg_restore into a new database: every support table identical', () => {
        docker(['exec', 'bvstg-pg', 'pg_dump', '-U', 'postgres', '-Fc', '-f', '/tmp/stg.dump', 'stg']);
        psql('postgres', 'CREATE DATABASE stg_restore OWNER desk_owner;');
        docker(['exec', 'bvstg-pg', 'pg_restore', '-U', 'postgres', '--exit-on-error', '-d', 'stg_restore', '/tmp/stg.dump']);
        eq(fingerprint('stg_restore'), before);
        return `${before.split('\n').map((l) => l.split('|')[1]).join('/')} rows`;
    });
    await check('the restored database keeps grants, row-level security and history protection', () => {
        eq(migrate('stg_restore', 'desk_runtime', '--status').code, 0);
        eq(psql('stg_restore', 'SELECT count(*) FROM admin.support_tickets;', 'desk_runtime'), '0', 'row-level security');
        must(psqlTry('stg_restore', 'DELETE FROM admin.support_activity;', 'postgres').code !== 0, 'history trigger missing');
    });
    await check('the application serves the restored database', async () => {
        await startApp({}, { db: 'stg_restore' });
        let r; for (let i = 0; i < 20; i++) { r = await staff('GET', '/support/tickets', admin()); if (r.status === 200) break; await sleep(500); }
        must(expect(r, 200).pagination.total > 5);
        const n = expect(await cust('POST', A.domain, '/tickets', { body: { email: 'after-restore@customer.invalid', subject: 's', message: 'm' } }), 201);
        eq(psql('stg_restore', `${BYPASS}SELECT count(*) FROM admin.support_tickets WHERE ticket_number = '${n.ticketNumber}';`, 'desk_owner'), '1', 'ticket sequence restored');
        dockerTry(['rm', '-f', 'bvstg-app']);
    });
    await check('--rollback needs the backup flag; with it, removes the multi-brand objects and keeps tickets and messages', () => {
        psql('postgres', 'CREATE DATABASE stg_rb TEMPLATE stg OWNER desk_owner;');
        const counts = () => psql('stg_rb', `${BYPASS}SELECT (SELECT count(*) FROM admin.support_tickets) || '/' || (SELECT count(*) FROM admin.support_messages);`, 'desk_owner');
        const c = counts();
        must(migrate('stg_rb', 'desk_owner', '--rollback', '--confirm-database', 'stg_rb').code !== 0);
        const r = migrate('stg_rb', 'desk_owner', '--rollback', '--confirm-database', 'stg_rb', '--i-have-a-backup');
        eq(r.code, 0, r.out);
        eq(counts(), c);
        eq(migrate('stg_rb', 'desk_owner', '--status').code, 2);
        return `tickets/messages ${c}`;
    });
    await check('after rollback the application answers 503 "not migrated" and changes nothing', async () => {
        await startApp({}, { db: 'stg_rb', user: 'desk_owner' });
        let r; for (let i = 0; i < 20; i++) { r = await staff('GET', '/support/tickets', admin()); if (r.status !== 502) break; await sleep(500); }
        expect(r, 503);
        eq(migrate('stg_rb', 'desk_owner', '--status').code, 2);
        dockerTry(['rm', '-f', 'bvstg-app']);
    });
    await check('the application run as non-superuser "baalvion_app" refuses with 503 instead of showing an empty desk', async () => {
        psql('stg_approle', 'GRANT USAGE ON SCHEMA auth TO baalvion_app; GRANT SELECT ON ALL TABLES IN SCHEMA auth TO baalvion_app;', 'desk_owner');
        await startApp({}, { db: 'stg_approle', user: 'baalvion_app' });
        let r; for (let i = 0; i < 20; i++) { r = await staff('GET', '/support/tickets', admin()); if (r.status !== 502) break; await sleep(500); }
        expect(r, 503, 'SUPPORT_DB_ROLE_UNUSABLE');
    });
}

async function browserChecks({ A, mailTo: waitMail, admin, staff: api, restartApp: restart }) {
    head('Real browser (Chromium) on a fixture page of a registered domain');
    let chromium;
    try { ({ chromium } = require('playwright')); } catch { console.log('  (skipped: playwright is not resolvable — set NODE_PATH)'); return; }
    await restart();
    const browser = await chromium.launch({ args: [`--host-resolver-rules=MAP * 127.0.0.1:${PORT}`] });
    try {
        const requests = [];
        const errors = [];
        const open = async (viewport) => {
            const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport });
            const page = await ctx.newPage();
            page.on('request', (r) => requests.push({ url: r.url(), referer: r.headers().referer || '' }));
            page.on('pageerror', (e) => errors.push(e.message));
            return { ctx, page };
        };
        const email = 'browser@customer.invalid';
        const xss = '<img src=x onerror="window.__pwned=1">';
        const { page, ctx } = await open({ width: 1280, height: 800 });
        let number;
        await check('widget loads cross-origin and submits a ticket', async () => {
            await page.goto(`https://${A.domain}/`);
            await page.click('.bvs-b', { timeout: 10000 });
            await page.fill('.bvs-p input[type=email]', email);
            await page.fill('.bvs-p input[maxlength="500"]', xss);
            await page.fill('.bvs-p textarea', `help ${xss}`);
            await page.click('.bvs-p button[type=submit]');
            await page.waitForSelector('text=Request received', { timeout: 10000 });
            number = (await page.textContent('.bvs-p')).match(/BV-\d+/)[0];
            return number;
        });
        await check('the submitter\'s own view says replies come by email and shows submitted markup as text', async () => {
            await page.click('text=View this request');
            await page.waitForSelector('text=only through the link we email to you', { timeout: 10000 });
            eq(await page.evaluate(() => window.__pwned || 0), 0);
            eq(await page.locator('.bvs-p img').count(), 0);
        });
        let link;
        await check('opening the emailed link shows the staff reply; the token leaves the address bar and is never in a request URL or Referer', async () => {
            const list = await api('GET', `/support/tickets?search=${number}`, admin());
            const id = expect(list, 200).data[0].id;
            expect(await api('POST', `/support/tickets/${id}/messages`, admin(), { body: { body: 'BROWSER-STAFF-REPLY' } }), 201);
            link = linkOf(await waitMail(email, /Re: /));
            const token = new URLSearchParams(link.hash.slice(1)).get('bv_token');
            const fresh = await open({ width: 1280, height: 800 });
            await fresh.page.goto(link.href);
            await fresh.page.waitForSelector('text=BROWSER-STAFF-REPLY', { timeout: 10000 });
            eq(fresh.page.url(), `https://${A.domain}/`);
            const sig = token.split('.')[2];
            must(!requests.some((r) => r.url.split('#')[0].includes(sig) || r.referer.includes(sig)), 'token seen in a request URL or Referer');
            await fresh.page.fill('.bvs-p textarea', 'BROWSER-CUSTOMER-REPLY');
            await fresh.page.click('text=Send reply');
            await fresh.page.waitForSelector('.bvs-m >> text=BROWSER-CUSTOMER-REPLY', { timeout: 10000 });
            await fresh.ctx.close();
        });
        await check('OPEN browser tokens: any script on the brand site can read the stored ticket token', async () => {
            const stored = await page.evaluate(() => Object.values(window.localStorage).join(' '));
            must(/\d{10}\.\d+\.[A-Za-z0-9_-]{40,}/.test(stored), `no token found: ${stored.slice(0, 80)}`);
        });
        await check('on a phone-sized screen the panel stays inside the viewport', async () => {
            const m = await open({ width: 360, height: 640 });
            await m.page.goto(`https://${A.domain}/`);
            await m.page.click('.bvs-b');
            const b = await m.page.locator('.bvs-p').boundingBox();
            must(b.x >= 0 && b.y >= 0 && b.x + b.width <= 360 && b.y + b.height <= 640, JSON.stringify(b));
            await m.ctx.close();
        });
        await check('works under the documented Content-Security-Policy', async () => {
            const m = await open({ width: 800, height: 700 });
            const violations = [];
            m.page.on('console', (c) => { if (/Content Security Policy/i.test(c.text())) violations.push(c.text()); });
            await m.page.goto(`https://${A.domain}/csp`);
            await m.page.click('.bvs-b', { timeout: 10000 });
            await m.page.waitForSelector('.bvs-p form');
            eq(await m.page.locator('.bvs-p').evaluate((n) => getComputedStyle(n).position), 'fixed', 'styles applied');
            eq(violations.length, 0, violations.join('\n'));
            await m.ctx.close();
        });
        await check('on an unregistered website the widget shows nothing', async () => {
            const m = await open({ width: 800, height: 700 });
            await m.page.goto('https://evil.example/');
            await m.page.waitForTimeout(1500);
            eq(await m.page.locator('.bvs-b').count(), 0);
            await m.ctx.close();
        });
        await check('no page errors', () => eq(errors.length, 0, errors.join('\n')));
        await ctx.close();
    } finally {
        await browser.close();
    }
}

main()
    .catch((err) => { console.error(`\nRIG ERROR: ${err.stack || err.message}`); results.push({ section, name: 'rig', ok: false }); })
    .finally(() => {
        if (process.env.KEEP !== '1') teardown();
        const failed = results.filter((r) => !r.ok);
        console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
        for (const f of failed) console.log(`  FAILED: ${f.section} — ${f.name}`);
        process.exit(failed.length ? 1 : 0);
    });
