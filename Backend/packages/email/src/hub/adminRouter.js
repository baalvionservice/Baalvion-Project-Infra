'use strict';

/**
 * Admin API for the email hub. Mount it behind your own admin authentication:
 *
 *   app.use('/admin/email', requireAdmin, createEmailAdminRouter({ express, hub }));
 *
 * `express` is passed in so this package stays dependency-free.
 */
const { render, categoryOf, TEMPLATE_NAMES } = require('../templates');
const { SAMPLES } = require('./samples');

const NEVER_DISABLE = ['auth', 'security'];

function createEmailAdminRouter({ express, hub, actor = (req) => (req.user && (req.user.email || req.user.id)) || 'admin' }) {
    const r = express.Router();
    const store = hub.store;
    const wrap = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => res.status(500).json({ error: e.message }));

    r.get('/stats', wrap(async (req, res) => res.json({ ...(await store.stats(Number(req.query.hours) || 24)), providers: hub.providers, configured: hub.isConfigured() })));

    r.get('/logs', wrap(async (req, res) => res.json({ items: await store.list({ status: req.query.status, template: req.query.template, recipient: req.query.recipient, limit: req.query.limit, offset: req.query.offset }) })));
    r.get('/logs/:id', wrap(async (req, res) => {
        const row = await store.getById(req.params.id);
        return row ? res.json(row) : res.status(404).json({ error: 'not found' });
    }));
    r.post('/logs/:id/resend', wrap(async (req, res) => res.json(await hub.resend(Number(req.params.id)))));

    r.get('/templates', wrap(async (req, res) => {
        const overrides = await store.getOverrides();
        res.json({ items: TEMPLATE_NAMES.map((name) => ({ name, category: categoryOf(name), locked: NEVER_DISABLE.includes(categoryOf(name)), override: overrides[name] || null })) });
    }));
    r.get('/templates/:name/preview', wrap(async (req, res) => {
        if (!categoryOf(req.params.name)) return res.status(404).json({ error: 'unknown template' });
        const out = render(req.params.name, SAMPLES[req.params.name] || {}, { appUrl: hub.config.appUrl, supportEmail: hub.config.senders.support, billingEmail: hub.config.senders.billing });
        if (req.query.format === 'html') return res.type('html').send(out.html);
        return res.json({ subject: out.subject, html: out.html, text: out.text });
    }));
    r.put('/templates/:name', wrap(async (req, res) => {
        const name = req.params.name; const category = categoryOf(name);
        if (!category) return res.status(404).json({ error: 'unknown template' });
        const { enabled = true, subject = null } = req.body || {};
        if (enabled === false && NEVER_DISABLE.includes(category)) return res.status(400).json({ error: 'authentication and security emails cannot be disabled' });
        if (subject !== null && (typeof subject !== 'string' || subject.length > 200)) return res.status(400).json({ error: 'subject must be text up to 200 characters' });
        await store.setOverride(name, { enabled: enabled !== false, subject }, actor(req));
        res.json({ ok: true });
    }));
    r.post('/templates/:name/test-send', wrap(async (req, res) => {
        const name = req.params.name; const to = req.body && req.body.to;
        if (!categoryOf(name)) return res.status(404).json({ error: 'unknown template' });
        res.json(await hub.send({ template: name, to, data: SAMPLES[name] || {}, idempotencyKey: `test:${Date.now()}`, source: 'admin-test' }));
    }));

    r.get('/settings', wrap(async (req, res) => res.json(await store.getSettings())));
    r.put('/settings', wrap(async (req, res) => {
        const b = req.body || {};
        if ('sendingEnabled' in b) await store.setSetting('sendingEnabled', Boolean(b.sendingEnabled), actor(req));
        if (b.categories && typeof b.categories === 'object') {
            const cats = {}; for (const [k, v] of Object.entries(b.categories)) if (!NEVER_DISABLE.includes(k)) cats[k] = Boolean(v);
            await store.setSetting('categories', cats, actor(req));
        }
        res.json(await store.getSettings());
    }));
    r.delete('/suppressions/:address', wrap(async (req, res) => { await store.unsuppress(req.params.address); res.json({ ok: true }); }));
    return r;
}
module.exports = { createEmailAdminRouter };
