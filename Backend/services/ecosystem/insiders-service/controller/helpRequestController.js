'use strict';
/**
 * "Help me find investors" — requests from the public to the Baalvion team.
 *
 * Anyone can ask, without an account (the directory has none to offer most visitors). Two kinds:
 *   find_investors  a founder describes what they are raising; the team suggests investors
 *   intro           a founder asks to be introduced to one investor in the directory
 *
 * A request is a lead for a person to answer. Nothing is published, and no investor is contacted
 * automatically: the investors here were compiled from public filings and never asked to receive
 * messages, so every introduction goes through the team.
 *
 * Protection, since the form is open: the global IP limit, at most 5 requests per IP per day, a
 * honeypot field bots fill in, and plain-text storage with every value length-capped. The team is
 * alerted by email when SES is configured; the admin list works either way.
 *
 * Pitch material (deck, documents, a short video) is uploaded file by file before the form is
 * sent, then attached to the request; see lib/helpFiles.js for what is accepted and how it is kept
 * private.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const H = require('../lib/helpFiles');
const { Op } = require('sequelize');
const db = require('../models');
const { sendSuccess } = require('../utils/response');
const { AppError } = require('../utils/errors');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const KINDS = new Set(['find_investors', 'intro']);
const STATUSES = new Set(['new', 'contacted', 'closed']);
const PER_IP_PER_DAY = 5;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const hashIp = (ip) => crypto.createHash('sha256').update(String(ip || '')).digest('hex').slice(0, 32);
// The site is served through Cloudflare, so the connection Caddy sees (and the X-Forwarded-For it
// writes) belongs to a Cloudflare edge shared by many visitors. Cloudflare puts the visitor's own
// address in CF-Connecting-IP; without it, one busy edge would hit everyone's daily limit at once.
const clientIp = (req) => String(req.headers['cf-connecting-ip'] || '').trim()
    || String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()
    || req.ip;
const clean = (v, max) => {
    const s = String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim();
    return s ? s.slice(0, max) : null;
};
// A phone number is optional, but when given it must be one: international numbers have at most
// 15 digits (ITU E.164) and real ones at least 7. Only digits, spaces and + - ( ) . are allowed,
// and a + may only lead. Returns null when empty, false when invalid, else the trimmed number.
const normalizePhone = (v) => {
    const s = clean(v, 40);
    if (!s) return null;
    if (!/^\+?[\d\s().-]+$/.test(s)) return false;
    const digits = s.replace(/\D/g, '').length;
    return digits >= 7 && digits <= 15 ? s.replace(/\s+/g, ' ') : false;
};
const escapeHtml =(s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ── Email alert (best effort) ─────────────────────────────────────────────────────────────
let emailService;
function mailer() {
    if (emailService !== undefined) return emailService;
    try {
        const { createEmailService, isSesConfigured, loadConfig } = require('@baalvion/email');
        emailService = isSesConfigured(loadConfig()) ? createEmailService({ logger: console }) : null;
    } catch (err) {
        console.error('[help-requests] email unavailable:', err.message);
        emailService = null;
    }
    return emailService;
}

// Who hears about a new request: HELP_REQUESTS_NOTIFY_TO (comma-separated, so the team can add
// people), else the superadmin. Duplicates and malformed entries are dropped.
function teamRecipients(env = process.env) {
    const raw = env.HELP_REQUESTS_NOTIFY_TO || env.SUPERADMIN_EMAIL || '';
    return [...new Set(raw.split(',').map((s) => s.trim().toLowerCase()).filter((s) => EMAIL_RE.test(s)))];
}

const sizeLabel = (n) => (n >= H.MB ? `${(n / H.MB).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

function alertTeam(r, files = []) {
    const to = teamRecipients();
    const svc = mailer();
    if (!to.length || !svc) return Promise.resolve(null);
    const rows = [
        ['Request', r.kind === 'intro' ? `Introduction to ${r.investor_name || 'an investor'}` : 'Help finding investors'],
        ['Name', r.name], ['Email', r.email], ['Phone', r.phone], ['Company', r.company], ['Website', r.website],
        ['Country', r.country], ['Sector', r.sector], ['Stage', r.stage],
        ['Raising (USD)', r.amount_usd ? Number(r.amount_usd).toLocaleString('en-US') : null],
        ['Message', r.message],
        ['What the company does', r.business_summary],
        ['Use of the money', r.use_of_funds],
        ['Traction so far', r.traction],
        ['Company registration', r.registration_details],
        ['Video link', r.video_url],
        ['Files', files.length ? files.map((f) => `${f.original_name} (${sizeLabel(Number(f.size_bytes))})`).join('\n') : null],
    ].filter(([, v]) => v);
    // Files are never attached to the email: they open only from the admin panel, behind sign-in.
    const html = `<p>A new request came in on Baalvion Insiders (www.marketunderworld.com).</p>
<table cellpadding="6" style="border-collapse:collapse">${rows.map(([k, v]) =>
        `<tr><td style="vertical-align:top;color:#666">${escapeHtml(k)}</td><td style="white-space:pre-wrap">${escapeHtml(v)}</td></tr>`).join('')}</table>
${files.length ? '<p>Open the files from the admin panel: Admin → Requests (sign-in required).</p>' : ''}
<p>Reply to this email to answer ${escapeHtml(r.name)} directly. Mark it handled in the admin panel: Admin → Requests.</p>`;
    // One copy per address: a shared To line would show every recipient's address to the others.
    return Promise.all(to.map((address) => svc.sendRaw({
        to: address,
        category: 'notifications',
        replyTo: r.email,
        subject: `Insiders request: ${r.kind === 'intro' ? `intro to ${r.investor_name || 'an investor'}` : 'help finding investors'} (${r.name})`,
        html,
        template: 'insiders-help-request',
        idempotencyKey: `help-request-${r.id}-${address}`,
    }).catch((err) => { console.error('[help-requests] alert failed:', err.message); return null; })));
}

// The confirmation the requester receives. It carries only our own fixed text (plus, for an
// intro, the investor's name from the directory) and nothing the visitor typed: anyone can enter
// any address in the form, so a message that echoed their input would let strangers use us to send
// arbitrary text. The per-visitor daily limit applies to these too.
function acknowledgeRequester(r, fileCount = 0) {
    const svc = mailer();
    if (!svc) return Promise.resolve(null);
    const what = r.kind === 'intro'
        ? `your request for an introduction to ${escapeHtml(r.investor_name || 'an investor')}`
        : 'your request for help finding investors';
    const files = fileCount ? ` and ${fileCount} file${fileCount === 1 ? '' : 's'}` : '';
    const html = `<p>Hello,</p>
<p>We have received ${what}${files} on Baalvion Insiders (www.marketunderworld.com). Files you send are seen only by our team.</p>
<p>A person on our team reads every request and will reply to this email address. There is nothing more you need to do now.</p>
<p>Searching the directory and asking for an introduction are free. Nobody acting for Baalvion will ask you for a fee or a deposit to reach an investor; if someone does, it is not us.</p>
<p>If you did not send this request, you can ignore this email.</p>
<p>The Baalvion Insiders team</p>`;
    return svc.sendRaw({
        to: r.email,
        category: 'notifications',
        subject: r.kind === 'intro' ? 'We received your introduction request' : 'We received your request for help finding investors',
        html,
        template: 'insiders-help-request-ack',
        idempotencyKey: `help-request-ack-${r.id}`,
    }).catch((err) => { console.error('[help-requests] confirmation failed:', err.message); return null; });
}

// ── Public ────────────────────────────────────────────────────────────────────────────────
async function createHelpRequest(req, res, next) {
    try {
        const b = req.body || {};
        // A field humans never see. Bots fill every input; answer as if it worked and store nothing.
        if (clean(b.website_confirm, 10)) {
            return sendSuccess(req, res, { request: { status: 'new' }, message: 'Request received.' }, 201);
        }

        const kind = String(b.kind || 'find_investors');
        if (!KINDS.has(kind)) throw new AppError('VALIDATION', 'kind must be "find_investors" or "intro"', 400);

        const name = clean(b.name, 120);
        const email = (clean(b.email, 200) || '').toLowerCase();
        const message = clean(b.message, 3000);
        if (!name || name.length < 2) throw new AppError('VALIDATION', 'Please enter your name.', 400);
        if (!EMAIL_RE.test(email)) throw new AppError('VALIDATION', 'Please enter a valid email address so we can reply.', 400);
        const businessSummary = clean(b.business_summary, 3000);
        const useOfFunds = clean(b.use_of_funds, 3000);
        const traction = clean(b.traction, 3000);
        const registration = clean(b.registration_details, 1000);
        const described = [message, businessSummary].filter(Boolean).join(' ');
        if (kind === 'find_investors' && described.length < 20) {
            throw new AppError('VALIDATION', 'Please tell us a little about what you are raising (at least 20 characters).', 400);
        }

        // A video shared as a link: only an ordinary web address, shown to the team as a link.
        let videoUrl = clean(b.video_url, 500);
        if (videoUrl) {
            let u;
            try { u = new URL(/^https?:\/\//i.test(videoUrl) ? videoUrl : `https://${videoUrl}`); } catch { u = null; }
            if (!u || !['http:', 'https:'].includes(u.protocol) || !u.hostname.includes('.')) {
                throw new AppError('VALIDATION', 'The video link must be a web address, for example a YouTube, Google Drive, Loom, Vimeo or Dropbox link.', 400);
            }
            videoUrl = u.toString();
        }

        // Files were uploaded one by one before the form was sent; each comes back with the token
        // issued at upload, which proves this visitor staged it.
        const files = [];
        const seen = new Set();
        for (const u of (Array.isArray(b.uploads) ? b.uploads : []).slice(0, H.LIMITS.document.perRequest + H.LIMITS.video.perRequest)) {
            const id = String(u?.id || '');
            if (seen.has(id)) continue;
            seen.add(id);
            const f = UUID_RE.test(id) && H.validUploadToken(id, u?.token) ? await db.HelpRequestFile.findByPk(id) : null;
            if (!f || f.request_id || Date.now() - new Date(f.created_at).getTime() > H.STAGED_TTL_MS) {
                throw new AppError('VALIDATION', 'One of your files could not be matched to this form. Please remove it and upload it again.', 400);
            }
            files.push(f);
        }
        for (const k of ['document', 'video']) {
            if (files.filter((f) => f.kind === k).length > H.LIMITS[k].perRequest) {
                throw new AppError('VALIDATION', k === 'video' ? 'Please send one video.' : `Please send at most ${H.LIMITS.document.perRequest} documents.`, 400);
            }
        }

        let investor = null;
        if (kind === 'intro') {
            investor = b.investor_id ? await db.Investor.findByPk(String(b.investor_id)) : null;
            if (!investor || investor.is_hidden) throw new AppError('NOT_FOUND', 'Investor not found', 404);
        }

        let amount = null;
        if (b.amount_usd !== undefined && b.amount_usd !== null && String(b.amount_usd).trim() !== '') {
            const digits = String(b.amount_usd).replace(/[$,\s]/g, '');
            amount = /^\d+(\.\d+)?$/.test(digits) ? Number(digits) : NaN;
            if (!Number.isFinite(amount) || amount > 1e13) throw new AppError('VALIDATION', 'Amount must be a number in US dollars.', 400);
            amount = Math.round(amount);
        }

        const phone = normalizePhone(b.phone);
        if (phone === false) {
            throw new AppError('VALIDATION', 'Please enter a real phone number: 7 to 15 digits, optionally starting with + and a country code.', 400);
        }

        const ipHash = hashIp(clientIp(req));
        const recent = await db.HelpRequest.count({ where: { ip_hash: ipHash, created_at: { [Op.gt]: new Date(Date.now() - 86400000) } } });
        if (recent >= PER_IP_PER_DAY) {
            throw new AppError('RATE_LIMITED', 'We have your earlier requests. Please wait for our reply, or try again tomorrow.', 429);
        }

        const row = await db.HelpRequest.create({
            kind,
            investor_id: investor ? investor.id : null,
            investor_name: investor ? investor.name : null,
            name,
            email,
            phone,
            company: clean(b.company, 200),
            website: clean(b.website, 300),
            country: clean(b.country, 80),
            sector: clean(b.sector, 120),
            stage: clean(b.stage, 60),
            amount_usd: amount,
            message,
            business_summary: businessSummary,
            use_of_funds: useOfFunds,
            traction,
            registration_details: registration,
            video_url: videoUrl,
            ip_hash: ipHash,
        });

        // Move each staged file under the request and record the link.
        const attached = [];
        for (const f of files) {
            try {
                const rel = path.join('requests', row.id, path.basename(f.stored_path));
                await fs.promises.mkdir(path.join(H.root(), 'requests', row.id), { recursive: true });
                await fs.promises.rename(path.join(H.root(), f.stored_path), path.join(H.root(), rel));
                await f.update({ request_id: row.id, stored_path: rel });
                attached.push(f);
            } catch (err) {
                console.error('[help-requests] could not attach file', f.id, err.message);
            }
        }
        await Promise.all([alertTeam(row, attached), acknowledgeRequester(row, attached.length)]);
        return sendSuccess(req, res, {
            request: { id: row.id, status: row.status },
            message: 'Thank you. A person on our team reads every request and will reply to your email.',
        }, 201);
    } catch (e) { return next(e); }
}

// ── Uploads (public, one file per call) ───────────────────────────────────────────────────
const GB = 1024 * H.MB;
const UPLOADS_PER_IP_PER_DAY = 12;
const BYTES_PER_IP_PER_DAY = 300 * H.MB;
const MIN_FREE_DISK = 10 * GB;      // stop taking files long before the server's disk is at risk
const MAX_STORED = 20 * GB;         // all request files together

let uploader;
function getUploader() {
    if (uploader) return uploader;
    const tmp = H.tmpDir();
    fs.mkdirSync(tmp, { recursive: true });
    uploader = multer({
        storage: multer.diskStorage({ destination: tmp, filename: (_req, _f, cb) => cb(null, crypto.randomUUID()) }),
        limits: { fileSize: H.LIMITS.video.maxBytes, files: 1, fields: 4, fieldSize: 1024 },
    }).single('file');
    return uploader;
}

// Anything unexpected is logged here and reported to the visitor in plain words: internal paths
// and error text never leave the server.
const uploadFailed = (err) => {
    if (err instanceof AppError) return err;
    console.error('[help-requests] upload failed:', err && err.message);
    return new AppError('UPLOAD_FAILED', 'The file could not be saved. Please try again in a few minutes, or share it as a link in your message.', 500);
};

function uploadHelpFile(req, res, next) {
    let handle;
    try { handle = getUploader(); } catch (err) { return next(uploadFailed(err)); }
    handle(req, res, async (uploadErr) => {
        // The temporary file is ours: multer was told to name it with a random UUID inside our tmp
        // folder. Rebuild its path from that folder and the bare name, and use it only if the name is
        // exactly such a UUID, so nothing in the request can point the code at another path.
        const tmpName = req.file ? path.basename(String(req.file.filename || '')) : '';
        const tmpPath = UUID_RE.test(tmpName) ? H.tmpPath(tmpName) : null;
        try {
            if (uploadErr) {
                if (uploadErr.code === 'LIMIT_FILE_SIZE') {
                    throw new AppError('TOO_LARGE', 'That file is too large. Documents can be up to 20 MB and a video up to 90 MB; share a longer video as a link.', 413);
                }
                throw new AppError('VALIDATION', 'The file could not be read. Please try again.', 400);
            }
            if (!req.file) throw new AppError('VALIDATION', 'Please choose a file to upload.', 400);
            if (!tmpPath) throw new Error('unexpected temporary file name');

            const type = H.sniff(tmpPath);
            if (type.reason) throw new AppError('UNSUPPORTED', type.reason, 415);
            if (req.file.size > H.LIMITS[type.kind].maxBytes) {
                throw new AppError('TOO_LARGE', type.kind === 'document' ? 'Documents can be up to 20 MB each.' : 'A video can be up to 90 MB; share a longer one as a link.', 413);
            }

            const ipHash = hashIp(clientIp(req));
            const since = new Date(Date.now() - 86400000);
            const [count, bytes, stored] = await Promise.all([
                db.HelpRequestFile.count({ where: { ip_hash: ipHash, created_at: { [Op.gt]: since } } }),
                db.HelpRequestFile.sum('size_bytes', { where: { ip_hash: ipHash, created_at: { [Op.gt]: since } } }),
                db.HelpRequestFile.sum('size_bytes'),
            ]);
            if (count >= UPLOADS_PER_IP_PER_DAY || Number(bytes || 0) + req.file.size > BYTES_PER_IP_PER_DAY) {
                throw new AppError('RATE_LIMITED', 'You have uploaded the most we can take today. Please send the request now, or try again tomorrow.', 429);
            }
            if (H.freeBytes(H.root()) - req.file.size < MIN_FREE_DISK || Number(stored || 0) + req.file.size > MAX_STORED) {
                console.error('[help-requests] upload refused: storage limit reached');
                throw new AppError('UNAVAILABLE', 'We cannot take files right now. Please share them as links in your message instead.', 503);
            }

            const id = crypto.randomUUID();
            const rel = path.join('staged', `${id}.${type.ext}`);
            await fs.promises.mkdir(path.join(H.root(), 'staged'), { recursive: true });
            const sha256 = await H.sha256File(tmpPath);
            await fs.promises.rename(tmpPath, path.join(H.root(), rel));
            const row = await db.HelpRequestFile.create({
                id, kind: type.kind, original_name: H.safeName(req.file.originalname, type.ext), stored_path: rel,
                mime: type.mime, size_bytes: req.file.size, sha256, ip_hash: ipHash,
            });
            purgeHelpFiles().catch((err) => console.error('[help-requests] purge failed:', err.message));
            return sendSuccess(req, res, {
                upload: { id, token: H.uploadToken(id), name: row.original_name, size: req.file.size, kind: type.kind },
            }, 201);
        } catch (e) {
            if (tmpPath) await fs.promises.rm(tmpPath, { force: true }).catch(() => {});
            return next(uploadFailed(e));
        }
    });
}

// Remove staged files nobody attached, and attached files past retention: 12 months after the
// request, unless the team still has it open. Runs after uploads and from the daily job.
async function purgeHelpFiles({ now = Date.now(), log = () => {} } = {}) {
    const staleStaged = await db.HelpRequestFile.findAll({ where: { request_id: null, created_at: { [Op.lt]: new Date(now - H.STAGED_TTL_MS) } } });
    const yearAgo = new Date(now - 365 * 86400000);
    const oldClosed = (await db.HelpRequest.findAll({ where: { status: 'closed', created_at: { [Op.lt]: yearAgo } }, attributes: ['id'], raw: true })).map((r) => r.id);
    const expired = oldClosed.length ? await db.HelpRequestFile.findAll({ where: { request_id: oldClosed } }) : [];
    let removed = 0;
    for (const f of [...staleStaged, ...expired]) {
        const abs = path.resolve(H.root(), f.stored_path);
        if (abs.startsWith(path.resolve(H.root()) + path.sep)) await fs.promises.rm(abs, { force: true }).catch(() => {});
        await f.destroy();
        removed++;
    }
    // Leftovers from interrupted uploads.
    const tmp = path.join(H.root(), 'tmp');
    for (const name of await fs.promises.readdir(tmp).catch(() => [])) {
        const p = path.join(tmp, name);
        const st = await fs.promises.stat(p).catch(() => null);
        if (st && now - st.mtimeMs > H.STAGED_TTL_MS) { await fs.promises.rm(p, { force: true }).catch(() => {}); removed++; }
    }
    log(`[help-requests] purge: ${removed} file(s) removed (${staleStaged.length} never attached, ${expired.length} past 12 months and closed)`);
    return removed;
}

// A file opens only through a link the admin API signed moments ago, always as a download.
async function downloadHelpFile(req, res, next) {
    try {
        const id = String(req.params.fileId || '');
        if (!UUID_RE.test(id) || !H.validLink(id, req.query.exp, req.query.sig)) throw new AppError('FORBIDDEN', 'This download link has expired. Open the file again from Admin → Requests.', 403);
        const f = await db.HelpRequestFile.findByPk(id);
        if (!f || !f.request_id) throw new AppError('NOT_FOUND', 'File not found', 404);
        const abs = path.resolve(H.root(), f.stored_path);
        if (!abs.startsWith(path.resolve(H.root()) + path.sep) || !fs.existsSync(abs)) throw new AppError('NOT_FOUND', 'File not found', 404);
        const ascii = f.original_name.replace(/[^\x20-\x7e]/g, '_');
        res.setHeader('Content-Type', f.mime);
        res.setHeader('Content-Length', String(f.size_bytes));
        res.setHeader('Content-Disposition', `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(f.original_name)}`);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
        fs.createReadStream(abs).on('error', next).pipe(res);
    } catch (e) { return next(e); }
}

// ── Admin ─────────────────────────────────────────────────────────────────────────────────
async function linkHelpFile(req, res, next) {
    try {
        const fileId = String(req.params.fileId || ''), requestId = String(req.params.id || '');
        if (!UUID_RE.test(fileId) || !UUID_RE.test(requestId)) throw new AppError('NOT_FOUND', 'File not found', 404);
        const f = await db.HelpRequestFile.findOne({ where: { id: fileId, request_id: requestId } });
        if (!f) throw new AppError('NOT_FOUND', 'File not found', 404);
        return sendSuccess(req, res, { url: H.signedLink(f.id), expires_in: H.LINK_TTL_S });
    } catch (e) { return next(e); }
}

async function listHelpRequests(req, res, next) {
    try {
        const status = String(req.query.status || 'new');
        if (status !== 'all' && !STATUSES.has(status)) throw new AppError('VALIDATION', 'Unknown status', 400);
        const requests = await db.HelpRequest.findAll({
            where: status === 'all' ? {} : { status },
            attributes: { exclude: ['ip_hash'] },
            order: [['created_at', 'DESC']],
            limit: 200,
        });
        // Each request's files, by name and size only; opening one goes through linkHelpFile.
        const files = requests.length ? await db.HelpRequestFile.findAll({
            where: { request_id: requests.map((r) => r.id) },
            attributes: ['id', 'request_id', 'kind', 'original_name', 'mime', 'size_bytes', 'created_at'],
            order: [['created_at', 'ASC']], raw: true,
        }) : [];
        const byRequest = new Map();
        for (const f of files) { if (!byRequest.has(f.request_id)) byRequest.set(f.request_id, []); byRequest.get(f.request_id).push(f); }
        const withFiles = requests.map((r) => ({ ...r.toJSON(), files: byRequest.get(r.id) || [] }));
        const counts = Object.fromEntries((await db.HelpRequest.findAll({
            attributes: ['status', [db.sequelize.fn('COUNT', db.sequelize.col('id')), 'n']], group: ['status'], raw: true,
        })).map((r) => [r.status, Number(r.n)]));
        return sendSuccess(req, res, { requests: withFiles, counts });
    } catch (e) { return next(e); }
}

async function updateHelpRequest(req, res, next) {
    try {
        const row = await db.HelpRequest.findByPk(req.params.id);
        if (!row) throw new AppError('NOT_FOUND', 'Request not found', 404);
        const patch = {};
        if (req.body?.status !== undefined) {
            const status = String(req.body.status);
            if (!STATUSES.has(status)) throw new AppError('VALIDATION', 'status must be new, contacted or closed', 400);
            patch.status = status;
            patch.handled_by = req.user?.id || null;
            patch.handled_at = new Date();
        }
        if (req.body?.team_note !== undefined) patch.team_note = clean(req.body.team_note, 2000);
        if (!Object.keys(patch).length) throw new AppError('VALIDATION', 'Nothing to update', 400);
        await row.update(patch);
        const out = row.toJSON();
        delete out.ip_hash;
        return sendSuccess(req, res, { request: out });
    } catch (e) { return next(e); }
}

module.exports = { createHelpRequest, listHelpRequests, updateHelpRequest, uploadHelpFile, downloadHelpFile, linkHelpFile, purgeHelpFiles, _test: { clean, escapeHtml, normalizePhone, teamRecipients } };
