'use strict';
const { inWorkspace } = require('../db');
const rules = require('../domain/knowledge');
const { CsvError } = require('../domain/csv');
const { badRequest, conflict, notFound } = require('../utils/errors');
const { lockWorkspace } = require('./lock');
const audit = require('./audit');

const MAX_DOCUMENTS = 100;
const MAX_CHARS = 1_000_000;
const RESULTS = 4;

const COLUMNS = `id, title, format, content, in_use AS "inUse", to_check AS "toCheck", revision, updated_at AS "updatedAt"`;

const record = (client, workspace, actorId, action, id, detail = {}) => audit.record(client, {
    tenantId: workspace.id, actorId, action: `knowledge.${action}`, entityType: 'knowledge_document', entityId: id, detail,
});

const live = async (client, tenantId, id) => {
    const { rows } = await client.query(
        `SELECT ${COLUMNS} FROM knowledge_documents WHERE tenant_id = $1 AND id = $2 AND removed_at IS NULL FOR UPDATE`,
        [tenantId, id],
    );
    if (!rows[0]) throw notFound('Document');
    return rows[0];
};

const inUse = async (client, tenantId) => (await client.query(
    `SELECT ${COLUMNS} FROM knowledge_documents WHERE tenant_id = $1 AND removed_at IS NULL AND in_use ORDER BY created_at, id`,
    [tenantId],
)).rows;

function passagesOf(fields) {
    let passages;
    try {
        passages = rules.split(fields.title, rules.readable(fields));
    } catch (err) {
        if (err instanceof CsvError) throw badRequest(err.message);
        throw err;
    }
    if (!passages.length) {
        throw badRequest(fields.format === 'table'
            ? 'The table needs a first row of column names and at least one row under it.'
            : 'There is nothing to read yet. Write something under the headings.');
    }
    return passages;
}

async function writePassages(client, tenantId, documentId, passages) {
    await client.query('DELETE FROM knowledge_passages WHERE tenant_id = $1 AND document_id = $2', [tenantId, documentId]);
    await client.query(
        `INSERT INTO knowledge_passages (tenant_id, document_id, position, heading, body)
         SELECT $1, $2, p.position, p.heading, p.body
         FROM unnest($3::int[], $4::text[], $5::text[]) AS p(position, heading, body)`,
        [tenantId, documentId, passages.map((_, i) => i), passages.map((p) => p.heading), passages.map((p) => p.body)],
    );
}

const list = (workspace) => inWorkspace(workspace.id, async (client) => {
    const { rows } = await client.query(
        `SELECT id, title, format, in_use AS "inUse", to_check AS "toCheck", char_length(content) AS characters, revision, updated_at AS "updatedAt"
         FROM knowledge_documents WHERE tenant_id = $1 AND removed_at IS NULL ORDER BY created_at, id`,
        [workspace.id],
    );
    const { included, left } = rules.forCall(await inUse(client, workspace.id));
    return { documents: rows, call: { included, left } };
});

const get = (workspace, id) => inWorkspace(workspace.id, (client) => live(client, workspace.id, id));

/** Creates a document, or replaces one when `id` is given and nobody has saved it since. */
const save = (workspace, actorId, id, fields) => inWorkspace(workspace.id, async (client) => {
    const passages = passagesOf(fields);
    await lockWorkspace(client, workspace.id);
    const before = id ? await live(client, workspace.id, id) : null;
    if (before && before.revision !== fields.revision) throw conflict('Someone else saved this document. Reload to see their changes.');

    const { rows: [used] } = await client.query(
        `SELECT count(*)::int AS documents, coalesce(sum(char_length(content)), 0)::int AS characters
         FROM knowledge_documents WHERE tenant_id = $1 AND removed_at IS NULL AND id IS DISTINCT FROM $2`,
        [workspace.id, id],
    );
    if (!id && used.documents >= MAX_DOCUMENTS) throw conflict(`An account can hold ${MAX_DOCUMENTS} documents. Remove one first.`);
    if (used.characters + fields.content.length > MAX_CHARS) throw conflict('The library is full. Remove or shorten a document first.');

    const values = [workspace.id, fields.title, fields.format, fields.content, fields.inUse, actorId];
    const { rows: [saved] } = id
        ? await client.query(
            `UPDATE knowledge_documents SET title = $2, format = $3, content = $4, in_use = $5, updated_by = $6,
                    to_check = to_check AND NOT $5, revision = revision + 1, updated_at = now()
             WHERE tenant_id = $1 AND id = $7 RETURNING ${COLUMNS}`, [...values, id])
        : await client.query(
            `INSERT INTO knowledge_documents (tenant_id, title, format, content, in_use, created_by, updated_by)
             VALUES ($1, $2, $3, $4, $5, $6, $6) RETURNING ${COLUMNS}`, values);
    await writePassages(client, workspace.id, saved.id, passages);
    await record(client, workspace, actorId, id ? 'saved' : 'added', saved.id, { revision: saved.revision });
    return saved;
});

const setInUse = (workspace, actorId, id, value) => inWorkspace(workspace.id, async (client) => {
    await live(client, workspace.id, id);
    const { rows: [changed] } = await client.query(
        `UPDATE knowledge_documents SET in_use = $3, to_check = to_check AND NOT $3, updated_by = $4, updated_at = now()
         WHERE tenant_id = $1 AND id = $2 RETURNING ${COLUMNS}`,
        [workspace.id, id, value, actorId],
    );
    await record(client, workspace, actorId, value ? 'switched_on' : 'switched_off', id);
    return changed;
});

const remove = (workspace, actorId, id) => inWorkspace(workspace.id, async (client) => {
    await live(client, workspace.id, id);
    await client.query('UPDATE knowledge_documents SET removed_at = now(), updated_by = $3 WHERE tenant_id = $1 AND id = $2',
        [workspace.id, id, actorId]);
    await client.query('DELETE FROM knowledge_passages WHERE tenant_id = $1 AND document_id = $2', [workspace.id, id]);
    await record(client, workspace, actorId, 'removed', id);
    return { id };
});

/**
 * Takes in documents somebody prepared for a new account, inside the transaction that creates it.
 * They stay switched off until the business has read them.
 */
async function receive(client, workspaceId, actorId, documents) {
    for (const d of documents) {
        const { rows: [made] } = await client.query(
            `INSERT INTO knowledge_documents (tenant_id, title, format, content, in_use, to_check, created_by, updated_by)
             VALUES ($1, $2, $3, $4, false, true, $5, $6) RETURNING id`,
            [workspaceId, d.title, d.format, d.content, d.created_by, actorId],
        );
        await writePassages(client, workspaceId, made.id, passagesOf(d));
        await audit.record(client, {
            tenantId: workspaceId, actorId, action: 'knowledge.received', entityType: 'knowledge_document', entityId: made.id,
            detail: { preparedBy: d.created_by },
        });
    }
}

/** The passages that bear on a question. An empty list means the library does not answer it. */
async function find(client, tenantId, question) {
    const asked = rules.terms(question);
    if (!asked.length) return [];
    const pairs = asked.flatMap((words, term) => words.map((word) => ({ term, word })));
    const { rows } = await client.query(
        `WITH asked AS (
           SELECT t.term, plainto_tsquery('english', t.word) || plainto_tsquery('simple', t.word) AS query
           FROM unnest($2::int[], $3::text[]) AS t(term, word))
         SELECT d.id AS "documentId", d.title, p.heading, p.body AS text, count(DISTINCT a.term)::int AS matched
         FROM knowledge_passages p
         JOIN knowledge_documents d ON d.tenant_id = p.tenant_id AND d.id = p.document_id AND d.in_use AND d.removed_at IS NULL
         JOIN asked a ON p.search @@ a.query
         WHERE p.tenant_id = $1
         GROUP BY d.id, d.title, p.heading, p.body, p.position, p.search
         ORDER BY matched DESC, sum(ts_rank(p.search, a.query)) DESC, p.position
         LIMIT ${RESULTS}`,
        [tenantId, pairs.map((p) => p.term), pairs.map((p) => p.word)],
    );
    return rows.filter((r) => rules.enough(r.matched, asked.length)).map(({ matched, ...passage }) => passage);
}

const search = (workspace, question) => inWorkspace(workspace.id, async (client) => ({ passages: await find(client, workspace.id, question) }));

/** What the assistant is told at the start of a call. Empty when the library is. */
const callSection = (workspace) => inWorkspace(workspace.id, async (client) => rules.forCall(await inUse(client, workspace.id)).text);

module.exports = { MAX_DOCUMENTS, list, get, save, setInUse, remove, receive, passagesOf, find, search, callSection };
