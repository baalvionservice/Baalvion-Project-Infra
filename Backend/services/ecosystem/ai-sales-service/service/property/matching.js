'use strict';

// Conditions under which an available home suits what a buyer said. `b` supplies the answers.
const FITS = `u.status = 'available'
    AND (cardinality(b.configurations) = 0 OR u.configuration = ANY(b.configurations))
    AND (b.budget_max IS NULL OR (u.currency = b.currency AND u.price <= b.budget_max))`;

const IN_AREA = `EXISTS (SELECT 1 FROM unnest(string_to_array(lower(b.area), ',')) w
    WHERE trim(w) <> '' AND position(trim(w) IN lower(p.locality || ' ' || p.city)) > 0)`;

/** Available homes for one set of wishes, those in the asked area first, then cheapest. */
async function homesFor(client, tenantId, wishes, { approvedOnly = false, limit = 12 } = {}) {
    const { rows } = await client.query(
        `WITH b AS (SELECT $2::text[] AS configurations, $3::numeric AS budget_max, $4::text AS currency, $5::text AS area)
         SELECT u.id, u.code, u.configuration, u.area_sqft AS "areaSqft", u.price, u.currency, u.floor, u.note,
                p.id AS "projectId", p.name AS "projectName", p.locality, p.city,
                p.registration_number AS "registrationNumber", p.possession_note AS "possessionNote",
                u.approved_at IS NOT NULL AS approved, ${IN_AREA} AS "inArea"
         FROM b, units u JOIN projects p ON p.tenant_id = u.tenant_id AND p.id = u.project_id
         WHERE u.tenant_id = $1 AND ${FITS} AND (NOT $6 OR u.approved_at IS NOT NULL)
         ORDER BY "inArea" DESC, u.price NULLS LAST, lower(u.code) LIMIT $7`,
        [tenantId, wishes.configurations ?? [], wishes.budgetMax ?? null, wishes.currency ?? 'INR', wishes.area ?? '', approvedOnly, limit],
    );
    return rows;
}

module.exports = { homesFor, FITS };
