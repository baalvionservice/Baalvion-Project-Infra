'use strict';
/**
 * Documents on an order.
 *
 * What a party may see is decided once, by tradeops.journey_records: only documents that belong to an
 * organisation on the order, only the types the party's scopes allow, and none at all without
 * documents.view. Everything here starts from that list, so a document that is not in it does not
 * exist as far as the caller is concerned ("not found", never "forbidden").
 *
 *   - add:      a party with documents.manage creates a document of a type in its own scopes. The file is
 *               then uploaded by the owner through the document engine (virus scan, encryption, versions).
 *   - download: any party that can see the document, after the scan has passed.
 *   - review:   another party accepts or rejects it. The owner cannot review its own document.
 *
 * The document engine's models are scoped to the caller's own organisation, so reading another party's
 * file goes through plain queries that name the document after it has been checked against the list.
 */
const { AppError } = require('../../utils/errors');
const dbm = require('./db');
const { myParty } = require('./journeys');
const engine = require('../documents/documentEngine');
const { recordAudit } = require('../../utils/audit');
const { PRICE_BEARING_DOCUMENTS } = require('./permissions');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const notFound = (what = 'Journey') => new AppError('NOT_FOUND', `${what} not found`, 404);
const bad = (m) => new AppError('VALIDATION_ERROR', m, 422);
const DATE = /^\d{4}-\d{2}-\d{2}/;
const REVIEWABLE = new Set(['available', 'verified', 'rejected']);

const clean = (v, max = 200) => (v == null || v === '' ? null : String(v).trim().slice(0, max)) || null;
const sql = () => require('../../models').sequelize;
const rows = async (q, replacements) => { const [r] = await sql().query(q, { replacements }); return r; };

/** The documents the caller may see on this journey, straight from the rule function. */
async function visibleRecords(orgId, journeyId) {
    return dbm.withOrg(orgId, async (query) => {
        const me = await myParty(query, journeyId, String(orgId));
        if (!me) throw notFound();
        const docs = await query(
            "SELECT record_id, status, title, detail, occurred_at, owner_org FROM tradeops.journey_records(:j, :org) WHERE kind = 'document' ORDER BY occurred_at DESC",
            { j: journeyId, org: String(orgId) },
        );
        const people = await query('SELECT party_role, org_id FROM tradeops.order_parties WHERE journey_id = :j AND status = \'active\' AND org_id IS NOT NULL', { j: journeyId });
        return { me, docs, roleOf: Object.fromEntries(people.map((p) => [p.org_id, p.party_role])) };
    });
}

async function listDocuments({ orgId, journeyId }) {
    if (!UUID.test(String(journeyId))) throw notFound();
    const { me, docs, roleOf } = await visibleRecords(orgId, journeyId);
    const canManage = me.permissions.includes('documents.manage');
    const ids = docs.map((d) => d.record_id);
    const extra = ids.length ? await rows(
        `SELECT d.id, d.metadata->>'reviewNote' AS review_note, v.file_name, v.file_size_bytes, v.scan_status
           FROM tradeops.documents d LEFT JOIN tradeops.document_versions v ON v.id = d.latest_version_id
          WHERE d.id IN (:ids)`, { ids },
    ) : [];
    const byId = Object.fromEntries(extra.map((e) => [e.id, e]));
    return {
        canAdd: canManage,
        allowedTypes: canManage ? [...me.document_scopes].sort() : [],
        documents: docs.map((d) => {
            const x = byId[d.record_id] || {};
            const mine = d.owner_org === String(orgId);
            return {
                id: d.record_id, docType: d.detail.docType, title: d.title, status: d.status,
                mine, ownerRole: roleOf[d.owner_org] || null,
                issuedAt: d.detail.issuedAt || null, expiresAt: d.detail.expiresAt || null, updatedAt: d.occurred_at,
                file: x.file_name ? { name: x.file_name, size: Number(x.file_size_bytes), scan: x.scan_status } : null,
                reviewNote: x.review_note || null,
                canReview: canManage && !mine && REVIEWABLE.has(d.status),
            };
        }),
    };
}

/** The caller's own trade operation for this order, created the first time it adds a document. */
async function ensureOperation(orgId, journey, people) {
    const found = await rows('SELECT id FROM tradeops.trade_operations WHERE tenant_id = :org AND order_id = :o AND deleted_at IS NULL LIMIT 1', { org: String(orgId), o: journey.order_id });
    if (found[0]) return found[0].id;
    const created = await rows(
        `INSERT INTO tradeops.trade_operations (tenant_id, reference_no, order_id, buyer_org_id, seller_org_id, commodity, hs_code, incoterm, origin_country, destination_country, status)
         VALUES (:org, :ref, :o, :buyer, :seller, :commodity, :hs, :incoterm, :origin, :dest, 'active') RETURNING id`,
        {
            org: String(orgId), ref: journey.reference_no, o: journey.order_id,
            buyer: (people.find((p) => p.party_role === 'buyer') || {}).org_id || null,
            seller: (people.find((p) => p.party_role === 'seller') || {}).org_id || null,
            commodity: journey.commodity, hs: journey.hs_code, incoterm: journey.incoterm, origin: journey.origin_country, dest: journey.destination_country,
        },
    );
    return created[0].id;
}

async function addDocument({ orgId, userId = null, journeyId, docType, title, issuedAt, expiresAt }) {
    if (!UUID.test(String(journeyId))) throw notFound();
    const ctx = await dbm.withOrg(orgId, async (query) => {
        const me = await myParty(query, journeyId, String(orgId));
        if (!me) throw notFound();
        const j = await query("SELECT j.id, j.order_id, j.reference_no, j.commodity, j.hs_code, j.incoterm, j.origin_country, j.destination_country FROM tradeops.order_journeys j WHERE j.id = :j AND tradeops.party_can(j.id, :org, 'journey.view')", { j: journeyId, org: String(orgId) });
        if (!j[0]) throw notFound();
        const people = await query("SELECT party_role, org_id FROM tradeops.order_parties WHERE journey_id = :j AND status = 'active' AND org_id IS NOT NULL", { j: journeyId });
        return { me, journey: j[0], people };
    });
    if (!ctx.me.permissions.includes('documents.manage')) throw new AppError('FORBIDDEN', 'Your role on this order cannot add documents.', 403);
    if (!ctx.me.document_scopes.includes(docType)) throw bad('Your role on this order cannot add that kind of document.');
    for (const [name, v] of [['issuedAt', issuedAt], ['expiresAt', expiresAt]]) {
        if (v && (!DATE.test(String(v)) || Number.isNaN(Date.parse(v)))) throw bad(`${name} must be a date, for example 2026-12-31.`);
    }
    const label = clean(title) || String(docType).replace(/_/g, ' ');
    const opId = await ensureOperation(orgId, ctx.journey, ctx.people);
    const doc = await engine.createDocument({
        tenantId: String(orgId), docType, title: label, tradeOperationId: opId,
        classification: PRICE_BEARING_DOCUMENTS.includes(docType) ? 'CONFIDENTIAL' : 'OPERATIONAL',
        issuedAt: issuedAt || null, expiresAt: expiresAt || null, actor: userId ? String(userId) : String(orgId),
    });
    await recordAudit({ actorId: userId ? String(userId) : String(orgId), action: 'order.document_added', resourceType: 'document', resourceId: doc.id, tenantId: String(orgId), metadata: { journeyId, docType } });
    return { id: doc.id, docType, title: label, status: doc.status, uploadTo: `/trade_documents/${doc.id}/versions` };
}

/** Bytes of the latest version of a document the caller may see, once the scan has passed. */
async function downloadDocument({ orgId, userId = null, journeyId, documentId }) {
    if (!UUID.test(String(journeyId)) || !UUID.test(String(documentId))) throw notFound();
    const { me, docs } = await visibleRecords(orgId, journeyId);
    if (!docs.some((d) => d.record_id === documentId)) throw notFound('Document');
    if (!me.permissions.includes('documents.view')) throw notFound('Document');
    const found = await rows(
        `SELECT d.id AS document_id, d.status, d.tenant_id, v.id AS version_id, v.version_no, v.file_name, v.mime_type, v.scan_status,
                v.storage_key, v.encryption_algo, v.encryption_iv, v.encryption_tag
           FROM tradeops.documents d JOIN tradeops.document_versions v ON v.id = d.latest_version_id WHERE d.id = :id AND d.deleted_at IS NULL`,
        { id: documentId },
    );
    const v = found[0];
    if (!v) throw new AppError('NOT_FOUND', 'No file has been uploaded for this document yet.', 404);
    if (v.status === 'quarantined' || v.scan_status === 'infected') throw new AppError('QUARANTINED', 'This file failed the virus check and cannot be downloaded.', 403);
    if (v.scan_status === 'pending') throw new AppError('SCAN_PENDING', 'The file is still being checked for viruses. Try again in a moment.', 409);
    const bytes = await engine.fetchPlaintext(v);
    await rows(
        "INSERT INTO tradeops.document_events (tenant_id, document_id, version_id, event_type, actor, detail) VALUES (:t, :d, :v, 'downloaded', :actor, :detail::jsonb) RETURNING id",
        { t: v.tenant_id, d: v.document_id, v: v.version_id, actor: `${userId || 'unknown'}@${orgId}`, detail: JSON.stringify({ versionNo: v.version_no, journeyId, byOrg: String(orgId) }) },
    );
    return { bytes, fileName: v.file_name, mime: v.mime_type };
}

/** Another party accepts or rejects a document. A rejection must say why, so the owner can fix it. */
async function reviewDocument({ orgId, userId = null, journeyId, documentId, decision, reason }) {
    if (!UUID.test(String(journeyId)) || !UUID.test(String(documentId))) throw notFound();
    if (!['verified', 'rejected'].includes(decision)) throw bad('Choose "verified" to accept the document or "rejected" to send it back.');
    const note = clean(reason, 500);
    if (decision === 'rejected' && (!note || note.length < 3)) throw bad('Say why the document is rejected, so the other side knows what to fix.');
    const { me, docs } = await visibleRecords(orgId, journeyId);
    const doc = docs.find((d) => d.record_id === documentId);
    if (!doc) throw notFound('Document');
    if (!me.permissions.includes('documents.manage')) throw new AppError('FORBIDDEN', 'Your role on this order cannot review documents.', 403);
    if (doc.owner_org === String(orgId)) throw new AppError('FORBIDDEN', 'You cannot review your own document. The other side has to.', 403);
    if (!REVIEWABLE.has(doc.status)) throw new AppError('CONFLICT', 'This document cannot be reviewed yet. It has to finish its virus check first.', 409);
    const actor = `${userId || 'unknown'}@${orgId}`;
    await sql().transaction(async (t) => {
        const q = (text, replacements) => sql().query(text, { replacements, transaction: t });
        await q(
            `UPDATE tradeops.documents SET status = :s, updated_by = :actor, version = version + 1, updated_at = now(),
                    metadata = CASE WHEN :s = 'rejected' THEN jsonb_set(metadata, '{reviewNote}', to_jsonb(:note::text)) ELSE metadata - 'reviewNote' END
              WHERE id = :id`,
            { s: decision, actor, note: note || '', id: documentId },
        );
        await q(
            "INSERT INTO tradeops.document_events (tenant_id, document_id, event_type, actor, detail) VALUES (:t, :id, :e, :actor, :detail::jsonb)",
            { t: doc.owner_org, id: documentId, e: decision, actor, detail: JSON.stringify({ journeyId, byOrg: String(orgId), reason: note }) },
        );
    });
    await recordAudit({ actorId: userId ? String(userId) : String(orgId), action: `order.document_${decision}`, resourceType: 'document', resourceId: documentId, tenantId: String(orgId), metadata: { journeyId, ownerOrg: doc.owner_org } });
    return { id: documentId, status: decision, reviewNote: decision === 'rejected' ? note : null };
}

module.exports = { listDocuments, addDocument, downloadDocument, reviewDocument };
