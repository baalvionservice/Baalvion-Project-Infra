'use strict';
const { transaction } = require('../db');
const { conflict, notFound } = require('../utils/errors');
const knowledge = require('./knowledge');
const team = require('./team');
const salesLog = require('./salesLog');

const MAX_DOCUMENTS = 10;

const SUMMARY = `id, title, format, char_length(content) AS characters, updated_at AS "updatedAt"`;
const FULL = `id, title, format, content, revision, updated_at AS "updatedAt"`;

/** Runs `work` for a business on the seller's list that has no account of its own yet. */
const beforeJoining = (seller, customerId, work) => transaction({}, async (client) => {
    const customer = await team.load(client, seller, customerId, { forUpdate: true });
    if (customer.status === 'joined') throw conflict('This business has joined. Its information is now in its own account.');
    return work(client);
});

const find = async (client, customerId, id) => {
    const { rows: [row] } = await client.query(
        `SELECT ${FULL} FROM customer_documents WHERE customer_id = $1 AND id = $2`, [customerId, id],
    );
    if (!row) throw notFound('Document');
    return row;
};

const list = (seller, customerId) => transaction({}, async (client) => {
    await team.load(client, seller, customerId);
    return (await client.query(
        `SELECT ${SUMMARY} FROM customer_documents WHERE customer_id = $1 ORDER BY created_at, id`, [customerId],
    )).rows;
});

const get = (seller, customerId, id) => transaction({}, async (client) => {
    await team.load(client, seller, customerId);
    return find(client, customerId, id);
});

const save = (seller, customerId, id, fields) => {
    // Refused now if it could not be read later, when nobody from sales is there to fix it.
    knowledge.passagesOf(fields);
    return beforeJoining(seller, customerId, async (client) => {
        const values = [customerId, fields.title, fields.format, fields.content, seller.userId];
        if (id) {
            const before = await find(client, customerId, id);
            if (before.revision !== fields.revision) throw conflict('Someone else saved this document. Reload to see their changes.');
        } else {
            const { rows: [{ n }] } = await client.query('SELECT count(*)::int AS n FROM customer_documents WHERE customer_id = $1', [customerId]);
            if (n >= MAX_DOCUMENTS) throw conflict(`A visit can hold ${MAX_DOCUMENTS} documents. Remove one first.`);
        }
        const { rows: [saved] } = id
            ? await client.query(
                `UPDATE customer_documents SET title = $2, format = $3, content = $4, updated_by = $5, revision = revision + 1, updated_at = now()
                 WHERE customer_id = $1 AND id = $6 RETURNING ${FULL}`, [...values, id])
            : await client.query(
                `INSERT INTO customer_documents (customer_id, title, format, content, created_by, updated_by)
                 VALUES ($1, $2, $3, $4, $5, $5) RETURNING ${FULL}`, values);
        await salesLog.record(client, seller.userId, id ? 'document.saved' : 'document.added', customerId, { documentId: saved.id });
        return saved;
    });
};

const remove = (seller, customerId, id) => beforeJoining(seller, customerId, async (client) => {
    await find(client, customerId, id);
    await client.query('DELETE FROM customer_documents WHERE customer_id = $1 AND id = $2', [customerId, id]);
    await salesLog.record(client, seller.userId, 'document.removed', customerId, { documentId: id });
    return { id };
});

module.exports = { list, get, save, remove };
