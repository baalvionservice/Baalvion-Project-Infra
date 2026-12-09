'use strict';
const { transaction } = require('../db');
const { GROUPS, FIELDS, check } = require('../domain/providerSettings');
const { readVoiceConfig } = require('../config/voice');
const { readAlertConfig } = require('../config/alerts');
const { createElevenLabs } = require('../providers/elevenlabs');
const { encrypt, decrypt } = require('../utils/secrets');
const { badRequest, notFound } = require('../utils/errors');

const REFRESH_MS = 30_000;
// What the server itself was started with, so that removing a panel value brings it back.
const SERVER = Object.fromEntries([...FIELDS.keys()].map((name) => [name, process.env[name]]));

const office = (fn) => transaction({ 'app.key_office': 'on' }, fn);
const bound = (name) => `setting:${name}`;

const stored = () => office(async (client) => (await client.query(
    'SELECT name, value, updated_by AS "updatedBy", updated_at AS "updatedAt" FROM provider_settings',
)).rows.filter((r) => FIELDS.has(r.name)));

function open(row, log) {
    try {
        return decrypt(row.value, bound(row.name));
    } catch {
        log.error(`[ai-sales] the stored setting ${row.name} could not be opened`);
        return undefined;
    }
}

/** Puts the panel's values in force. They take precedence over the server's own. */
async function load(log = console) {
    const saved = new Map((await stored()).map((r) => [r.name, open(r, log)]));
    for (const name of FIELDS.keys()) {
        const value = saved.get(name) ?? SERVER[name];
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
    }
}

/** A secret is never sent back. Long ones show their last characters so they can be told apart. */
function shown(field, value) {
    if (value === undefined || value === '') return {};
    if (field.kind !== 'secret') return { value };
    return value.length >= 16 ? { ends: value.slice(-4) } : {};
}

async function view() {
    await load();
    const rows = new Map((await stored()).map((r) => [r.name, r]));
    const voice = readVoiceConfig();
    return {
        groups: GROUPS.map((group) => ({
            id: group.id,
            label: group.label,
            test: Boolean(group.test),
            restart: Boolean(group.restart),
            fields: group.fields.map((field) => {
                const row = rows.get(field.name);
                const value = process.env[field.name];
                return {
                    name: field.name, label: field.label, kind: field.kind, help: field.help ?? null,
                    from: row ? 'panel' : value ? 'server' : 'none',
                    updatedAt: row?.updatedAt ?? null,
                    ...shown(field, value),
                };
            }),
        })),
        calling: { enabled: voice.enabled, ready: voice.ready, released: voice.released, missing: voice.missing },
        emails: readAlertConfig().ready,
    };
}

/** Saves several settings at once. A null removes the panel's value. */
async function save(actorId, changes) {
    const writes = Object.entries(changes).map(([name, raw]) => {
        if (raw === null) {
            if (!FIELDS.has(name)) throw badRequest('That setting cannot be changed here.');
            return { name, value: null };
        }
        const { value, problem } = check(name, raw);
        if (problem) throw badRequest(`${FIELDS.get(name)?.label ?? name}: ${problem}.`, [{ field: name, message: problem }]);
        return { name, value: encrypt(value, bound(name)) };
    });
    await office(async (client) => {
        for (const { name, value } of writes) {
            if (value === null) {
                const { rowCount } = await client.query('DELETE FROM provider_settings WHERE name = $1', [name]);
                if (!rowCount) continue;
            } else {
                await client.query(
                    `INSERT INTO provider_settings (name, value, updated_by) VALUES ($1, $2, $3)
                     ON CONFLICT (name) DO UPDATE SET value = $2, updated_by = $3, updated_at = now()`,
                    [name, value, actorId],
                );
            }
            await client.query(
                'INSERT INTO provider_setting_changes (name, action, actor) VALUES ($1, $2, $3)',
                [name, value === null ? 'removed' : 'set', actorId],
            );
        }
    });
    return view();
}

const TESTS = {
    async elevenlabs(config, fetchImpl) {
        if (!config.elevenlabs.apiKey || !config.elevenlabs.agentId) return { ok: false, message: 'Enter the API key and the agent ID first.' };
        try {
            await createElevenLabs(config, { fetchImpl }).signedUrl();
        } catch (err) {
            if (err.name !== 'ProviderError') throw err;
            return { ok: false, message: err.message };
        }
        return { ok: true, message: 'ElevenLabs accepted the key and the agent.' };
    },
    /** Asks for one line of call history, which costs nothing and rings nobody. */
    async exotel({ exotel }, fetchImpl) {
        if (!exotel.accountSid || !exotel.apiKey || !exotel.apiToken) return { ok: false, message: 'Enter the account SID, API key and token first.' };
        const response = await fetchImpl(`${exotel.apiBase}/v1/Accounts/${encodeURIComponent(exotel.accountSid)}/Calls.json?PageSize=1`, {
            headers: { Authorization: `Basic ${Buffer.from(`${exotel.apiKey}:${exotel.apiToken}`).toString('base64')}`, Accept: 'application/json' },
            signal: AbortSignal.timeout(10_000),
        }).catch(() => null);
        if (!response) return { ok: false, message: 'Exotel did not answer.' };
        return response.ok ? { ok: true, message: 'Exotel accepted the account and key.' } : { ok: false, message: `Exotel refused (${response.status}).` };
    },
};

async function test(provider, fetchImpl = fetch) {
    // Only the providers listed here have a test; any other name is not a provider.
    if (typeof provider !== 'string' || !Object.hasOwn(TESTS, provider)) throw notFound('Provider');
    await load();
    return TESTS[provider](readVoiceConfig(), fetchImpl);
}

/** Keeps the settings fresh, including changes saved through another copy of the service. */
function startSettings({ log = console } = {}) {
    const run = () => load(log).catch((err) => log.error('[ai-sales] settings could not be read', err.code || err.name));
    void run();
    const timer = setInterval(run, REFRESH_MS);
    timer.unref();
    return { close: () => clearInterval(timer) };
}

module.exports = { view, save, test, load, startSettings };
