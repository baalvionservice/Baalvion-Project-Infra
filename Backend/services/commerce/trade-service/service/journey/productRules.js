'use strict';
/**
 * What the goods on an order need to cross the border: the rules that apply to the order's product in the
 * country it leaves (export) and the country it enters (import), each with its official source.
 *
 * Only verified rules are returned. When nothing is loaded for the product, the answer says so plainly
 * rather than guessing; the order screen then tells the party to check with their customs broker.
 * Rules come from reviewed data files (see scripts/load-product-rules.js), never from user input.
 */
const { AppError } = require('../../utils/errors');
const db = require('./db');
const { myParty } = require('./journeys');
const { listDocuments } = require('./documents');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const notFound = () => new AppError('NOT_FOUND', 'Journey not found', 404);
const day = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : d);

const ruleView = (r, onOrder) => ({
    id: r.id, kind: r.kind, title: r.title, detail: r.detail, documentType: r.document_type || null,
    sourceName: r.source_name, sourceUrl: r.source_url, checkedOn: day(r.checked_on), onOrder,
});

/** Where a document of this type stands on the order: not_provided, submitted, verified or rejected. */
function documentState(docs, type) {
    const mine = docs.filter((d) => d.docType === type);
    if (!mine.length) return 'not_provided';
    if (mine.some((d) => d.status === 'verified')) return 'verified';
    if (mine.some((d) => !['rejected', 'quarantined', 'expired'].includes(d.status))) return 'submitted';
    return 'rejected';
}

async function forOrder({ orgId, journeyId }) {
    if (!UUID.test(String(journeyId))) throw notFound();
    const ctx = await db.withOrg(orgId, async (query) => {
        const rows = await query(
            "SELECT j.id, j.hs_code, j.commodity, j.origin_country, j.destination_country FROM tradeops.order_journeys j WHERE j.id = :j AND tradeops.party_can(j.id, :org, 'journey.view')",
            { j: journeyId, org: String(orgId) },
        );
        if (!rows[0]) throw notFound();
        const me = await myParty(query, journeyId, String(orgId));
        const j = rows[0];
        const hs = String(j.hs_code || '').replace(/[^0-9]/g, '');
        const crossBorder = !!(j.origin_country && j.destination_country && j.origin_country !== j.destination_country);
        let rules = [];
        if (crossBorder && hs.length >= 4) {
            rules = await query(
                `SELECT id, hs_prefix, country, direction, kind, title, detail, document_type, source_name, source_url, checked_on
                   FROM tradeops.product_rules
                  WHERE status = 'verified' AND :hs LIKE hs_prefix || '%'
                    AND ((direction = 'export' AND country = :origin) OR (direction = 'import' AND country = :dest))
                  ORDER BY direction DESC, length(hs_prefix) DESC, kind, title`,
                { hs, origin: j.origin_country, dest: j.destination_country },
            );
        }
        return { j, me, hs, crossBorder, rules };
    });

    // Where a document rule stands depends on the documents this party is allowed to see; a party that may see none gets no status.
    let docs = null;
    if (ctx.me && ctx.me.permissions.includes('documents.view')) {
        try { docs = (await listDocuments({ orgId, journeyId })).documents; } catch { docs = null; }
    }
    const withState = (r) => ruleView(r, r.kind === 'document' && r.document_type && docs ? documentState(docs, r.document_type) : null);
    return {
        hsCode: ctx.j.hs_code || null, commodity: ctx.j.commodity || null,
        origin: ctx.j.origin_country || null, destination: ctx.j.destination_country || null,
        crossBorder: ctx.crossBorder,
        covered: ctx.rules.length > 0,
        reason: !ctx.crossBorder ? 'same_country' : ctx.hs.length < 4 ? 'no_hs_code' : ctx.rules.length ? null : 'no_rules_loaded',
        export: ctx.rules.filter((r) => r.direction === 'export').map(withState),
        import: ctx.rules.filter((r) => r.direction === 'import').map(withState),
    };
}

module.exports = { forOrder, documentState };
