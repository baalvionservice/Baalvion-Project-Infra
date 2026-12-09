'use strict';
// Removing stored bytes. A key is queued inside the transaction that hides the row, then removed
// as soon as that commits, so "delete" is true when the request returns. If storage is down the
// key stays queued and the worker keeps trying.
const db = require('../db/pool');
const storage = require('./storage');

const queue = (client, key) => client.query('INSERT INTO storage_deletions (storage_key) VALUES ($1) ON CONFLICT DO NOTHING', [key]);

async function drain({ limit = 100, keys = null } = {}) {
    const { rows } = keys
        ? await db.query('SELECT storage_key FROM storage_deletions WHERE storage_key = ANY($1)', [keys])
        : await db.query('SELECT storage_key FROM storage_deletions ORDER BY created_at LIMIT $1', [limit]);
    let done = 0;
    for (const { storage_key: key } of rows) {
        try {
            await storage.remove(key);
            await db.query('DELETE FROM storage_deletions WHERE storage_key = $1', [key]);
            done += 1;
        } catch (err) {
            await db.query('UPDATE storage_deletions SET attempts = attempts + 1, last_error = $2 WHERE storage_key = $1', [key, String(err.message).slice(0, 300)]);
        }
    }
    return done;
}

// For callers that have just committed: never turns a finished delete into an error.
const now = (keys) => {
    const list = keys.filter(Boolean);
    return list.length ? drain({ keys: list }).catch((err) => console.error('[ai] delete now failed, left queued', err.message)) : Promise.resolve();
};

module.exports = { queue, drain, now };
