'use strict';

// Production business profiles, ownership claims and provenance.
//
// Three groups of tables, each solving a problem the canonical business row cannot:
//
// 1. PROFILE DETAIL (hours, images, services, attributes, contacts)
//    All hang off the CANONICAL business, never off a provider source row. A source row is a
//    historical statement by one provider; profile detail is what the public page renders,
//    and it has to survive that provider being re-prioritised or withdrawn. Every one of them
//    carries its own provenance so "who said this" is answerable per row.
//
// 2. OWNERSHIP (claims, field overrides)
//    `directory_business_field_overrides` is the important one. A verified owner's correction
//    does NOT overwrite anything: it is stored as its own layer that the precedence engine
//    consults ahead of providers. Revoking a claim deactivates the overrides and the provider
//    value reappears on the next projection, because it was never gone. That is what makes
//    claimed data reversible by construction rather than by a restore procedure.
//
// 3. AUDIT
//    Who changed what, when, and what it was before. Claims and canonical-field changes are
//    the actions where "it just changed" is not an acceptable answer.

const DAY_COMMENT =
    'ISO-8601 day of week: 1=Monday .. 7=Sunday. Chosen over a 0-based scheme because it '
    + 'matches Postgres ISODOW and JavaScript date libraries, so no off-by-one conversion '
    + 'layer is needed anywhere.';

module.exports = {
    async up(queryInterface, Sequelize) {
        const schema = 'imperialpedia';
        const t = (tableName) => ({ tableName, schema });
        const q = (sql) => queryInterface.sequelize.query(sql);

        const audit = {
            created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
            updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
        };
        const businessFk = {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: t('directory_businesses'), key: 'id' },
            onDelete: 'CASCADE',
        };
        // Which layer supplied this row. Deliberately a small enum-ish string rather than a
        // bare provider_id: 'owner' and 'admin' rows have no provider, and a nullable
        // provider_id alone could not tell those two apart.
        const sourceLayer = {
            type: Sequelize.STRING(16),
            allowNull: false,
            defaultValue: 'provider',
            comment: "provider | owner | admin — which layer supplied this row",
        };
        const providerFk = {
            type: Sequelize.UUID,
            allowNull: true,
            references: { model: t('directory_providers'), key: 'id' },
            onDelete: 'SET NULL',
            comment: 'Set when source_layer = provider. Null for owner/admin rows.',
        };

        // --- 1. HOURS ---------------------------------------------------------------------
        // One row per interval, not per day: "09:00-12:00, 13:00-17:00" is two rows, which is
        // the only shape that represents a split day without a parsing convention.
        await queryInterface.createTable(t('directory_business_hours'), {
            id: { type: Sequelize.UUID, defaultValue: Sequelize.UUIDV4, primaryKey: true },
            business_id: businessFk,
            day_of_week: { type: Sequelize.SMALLINT, allowNull: false, comment: DAY_COMMENT },
            // Local wall-clock time in the business's own timezone (cities carry `timezone`).
            // Stored as TIME, never as an instant: "opens at 9" is a wall-clock fact that must
            // not shift with daylight saving.
            opens_at: { type: Sequelize.TIME, allowNull: true },
            // A closes_at EARLIER than opens_at is a legitimate overnight span (22:00-02:00),
            // not corrupt data. Readers must handle it; there is no second "next day" flag.
            closes_at: { type: Sequelize.TIME, allowNull: true },
            // Explicitly closed on this day. Distinct from HAVING NO ROW, which means unknown —
            // the difference between "we know they are shut" and "we were never told".
            is_closed: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
            is_24h: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
            // Special/holiday hours: a dated override of the weekly pattern. NULL/NULL is the
            // regular weekly schedule. Enough structure for holiday hours and temporary
            // closures without building a calendar engine before there is data for one.
            valid_from: { type: Sequelize.DATEONLY, allowNull: true },
            valid_to: { type: Sequelize.DATEONLY, allowNull: true },
            label: { type: Sequelize.STRING(120), allowNull: true, comment: 'e.g. "Christmas Day"' },
            source_layer: sourceLayer,
            provider_id: providerFk,
            ...audit,
        });
        await queryInterface.addIndex(t('directory_business_hours'), ['business_id', 'day_of_week']);
        await queryInterface.addIndex(t('directory_business_hours'), ['business_id', 'valid_from', 'valid_to']);
        await q(`
            ALTER TABLE ${schema}.directory_business_hours
                ADD CONSTRAINT directory_business_hours_day_range
                CHECK (day_of_week BETWEEN 1 AND 7)
        `);
        // An open interval must actually carry times. Enforced in the database because a row
        // that says "open" with no hours renders as a blank line on a public page.
        await q(`
            ALTER TABLE ${schema}.directory_business_hours
                ADD CONSTRAINT directory_business_hours_interval_present
                CHECK (is_closed = true OR is_24h = true OR (opens_at IS NOT NULL AND closes_at IS NOT NULL))
        `);

        // --- 2. IMAGES --------------------------------------------------------------------
        await queryInterface.createTable(t('directory_business_images'), {
            id: { type: Sequelize.UUID, defaultValue: Sequelize.UUIDV4, primaryKey: true },
            business_id: businessFk,
            // Absolute https URL, validated and host-allow-listed before insert — see
            // service/directory/imageService.js. Never rendered without that check.
            url: { type: Sequelize.STRING(2048), allowNull: false },
            // Set only for files WE store (a future owner upload). Provider-hosted images have
            // a url and no storage key, which is also what decides who may delete them.
            storage_key: { type: Sequelize.STRING(512), allowNull: true },
            alt_text: { type: Sequelize.STRING(320), allowNull: true },
            caption: { type: Sequelize.STRING(500), allowNull: true },
            position: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
            is_primary: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
            // pending | active | rejected | removed. Owner uploads land as pending so an
            // unreviewed image cannot appear on a public page.
            status: { type: Sequelize.STRING(16), allowNull: false, defaultValue: 'active' },
            // Intrinsic dimensions, so the page can reserve space and avoid layout shift.
            // Nullable because a provider may not state them.
            width: { type: Sequelize.INTEGER, allowNull: true },
            height: { type: Sequelize.INTEGER, allowNull: true },
            mime_type: { type: Sequelize.STRING(80), allowNull: true },
            content_hash: { type: Sequelize.STRING(64), allowNull: true },
            source_layer: sourceLayer,
            provider_id: providerFk,
            ...audit,
        });
        await queryInterface.addIndex(t('directory_business_images'), ['business_id', 'status', 'position']);
        // At most one primary image per business, enforced by the database rather than by
        // application discipline — two primaries would make the LCP image nondeterministic.
        await q(`
            CREATE UNIQUE INDEX directory_business_images_primary_unique
                ON ${schema}.directory_business_images (business_id)
                WHERE is_primary = true AND status = 'active'
        `);

        // --- 3. SERVICES ------------------------------------------------------------------
        // Free-form per business and category-agnostic: "dine-in" and "arbitration" are the
        // same kind of row. Category-specific service taxonomies can later be layered on by
        // pointing `category_id` at a controlled list, without moving this data.
        await queryInterface.createTable(t('directory_business_services'), {
            id: { type: Sequelize.UUID, defaultValue: Sequelize.UUIDV4, primaryKey: true },
            business_id: businessFk,
            name: { type: Sequelize.STRING(160), allowNull: false },
            slug: { type: Sequelize.STRING(180), allowNull: false },
            description: { type: Sequelize.TEXT, allowNull: true },
            // Optional link to the directory taxonomy, for the future case where a category
            // defines a controlled service list. Null means a free-form service.
            category_id: {
                type: Sequelize.UUID, allowNull: true,
                references: { model: t('directory_categories'), key: 'id' }, onDelete: 'SET NULL',
            },
            position: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
            source_layer: sourceLayer,
            provider_id: providerFk,
            ...audit,
        });
        await queryInterface.addIndex(t('directory_business_services'), ['business_id', 'position']);
        await q(`
            CREATE UNIQUE INDEX directory_business_services_unique
                ON ${schema}.directory_business_services (business_id, slug)
        `);

        // --- 4. ATTRIBUTES ----------------------------------------------------------------
        // Definition table + typed value table. This is the middle path the brief asks for:
        // NOT dozens of hardcoded nullable columns (every new attribute would be a migration),
        // and NOT one uncontrolled JSON blob (unqueryable, untypeable, unvalidatable).
        //
        // A definition is a row, so adding "outdoor_seating" is an INSERT. Values are stored
        // in the column matching the definition's data_type, so a boolean filter is a real
        // indexed boolean comparison rather than a JSON cast.
        await queryInterface.createTable(t('directory_attribute_definitions'), {
            id: { type: Sequelize.UUID, defaultValue: Sequelize.UUIDV4, primaryKey: true },
            key: { type: Sequelize.STRING(80), allowNull: false, unique: true },
            label: { type: Sequelize.STRING(160), allowNull: false },
            // boolean | text | number | enum — decides which value column is authoritative.
            data_type: { type: Sequelize.STRING(16), allowNull: false, defaultValue: 'boolean' },
            // Permitted values for data_type = 'enum'. Empty for every other type.
            allowed_values: { type: Sequelize.JSONB, allowNull: false, defaultValue: [] },
            group_name: { type: Sequelize.STRING(80), allowNull: true, comment: 'UI grouping, e.g. "Accessibility"' },
            // Whether this attribute is meant to back a public filter. Set deliberately: a
            // filterable attribute implies an index and a supported query, not just a label.
            is_filterable: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
            // Null = applies to every category. Set to scope an attribute to one subtree.
            category_id: {
                type: Sequelize.UUID, allowNull: true,
                references: { model: t('directory_categories'), key: 'id' }, onDelete: 'CASCADE',
            },
            sort_order: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
            is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
            ...audit,
        });
        await queryInterface.addIndex(t('directory_attribute_definitions'), ['is_active', 'sort_order']);

        await queryInterface.createTable(t('directory_business_attributes'), {
            id: { type: Sequelize.UUID, defaultValue: Sequelize.UUIDV4, primaryKey: true },
            business_id: businessFk,
            definition_id: {
                type: Sequelize.UUID, allowNull: false,
                references: { model: t('directory_attribute_definitions'), key: 'id' }, onDelete: 'CASCADE',
            },
            value_boolean: { type: Sequelize.BOOLEAN, allowNull: true },
            value_text: { type: Sequelize.STRING(500), allowNull: true },
            value_number: { type: Sequelize.DECIMAL(14, 4), allowNull: true },
            source_layer: sourceLayer,
            provider_id: providerFk,
            ...audit,
        });
        await q(`
            CREATE UNIQUE INDEX directory_business_attributes_unique
                ON ${schema}.directory_business_attributes (business_id, definition_id)
        `);
        // Supports "businesses in this city that are wheelchair accessible" without scanning.
        await q(`
            CREATE INDEX directory_business_attributes_boolean_idx
                ON ${schema}.directory_business_attributes (definition_id, value_boolean)
                WHERE value_boolean IS NOT NULL
        `);

        // --- 5. CONTACTS ------------------------------------------------------------------
        // The canonical row keeps ONE phone/email/website because that is what SEO, dedup and
        // listing cards need. This table is for the additional ones (a second branch line, a
        // bookings address) and for social profiles.
        await queryInterface.createTable(t('directory_business_contacts'), {
            id: { type: Sequelize.UUID, defaultValue: Sequelize.UUIDV4, primaryKey: true },
            business_id: businessFk,
            // phone | email | website | social
            contact_type: { type: Sequelize.STRING(16), allowNull: false },
            // For contact_type = social: the platform key. Never inferred from a URL pattern —
            // an unrecognised social URL is stored without a platform rather than guessed at.
            platform: { type: Sequelize.STRING(40), allowNull: true },
            value: { type: Sequelize.STRING(2048), allowNull: false },
            // E.164-ish normalised form for phones, for comparison and tel: links.
            value_normalized: { type: Sequelize.STRING(64), allowNull: true },
            label: { type: Sequelize.STRING(120), allowNull: true, comment: 'e.g. "Bookings"' },
            // FALSE by default. A contact is private until something explicitly publishes it —
            // the opposite default would leak an internal address the first time one is stored.
            is_public: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
            is_primary: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
            source_layer: sourceLayer,
            provider_id: providerFk,
            ...audit,
        });
        await queryInterface.addIndex(t('directory_business_contacts'), ['business_id', 'contact_type', 'is_public']);

        // --- 6. CLAIMS --------------------------------------------------------------------
        await queryInterface.createTable(t('directory_business_claims'), {
            id: { type: Sequelize.UUID, defaultValue: Sequelize.UUIDV4, primaryKey: true },
            business_id: businessFk,
            // The auth-service user id from the token's `sub`. This service has no users table;
            // identity is external, so this is an opaque reference and never a foreign key.
            claimant_user_id: { type: Sequelize.STRING(64), allowNull: false },
            // pending | approved | rejected | cancelled | revoked
            status: { type: Sequelize.STRING(16), allowNull: false, defaultValue: 'pending' },
            // How ownership is to be / was proven. NEVER 'none' — a claim with no verification
            // method is not a claim, and the service refuses to create one.
            verification_method: { type: Sequelize.STRING(32), allowNull: false },
            // A NON-SENSITIVE reference to the evidence: a masked email, the domain checked, a
            // ticket id. Deliberately not the evidence itself — no documents, no codes, no
            // identity papers live in this table.
            verification_reference: { type: Sequelize.STRING(255), allowNull: true },
            // Hash of the one-time challenge, never the challenge. A leaked table must not let
            // anyone complete a pending verification.
            verification_token_hash: { type: Sequelize.STRING(64), allowNull: true },
            verification_expires_at: { type: Sequelize.DATE, allowNull: true },
            verification_completed_at: { type: Sequelize.DATE, allowNull: true },
            claimant_note: { type: Sequelize.TEXT, allowNull: true },
            rejection_reason: { type: Sequelize.STRING(500), allowNull: true },
            reviewer_id: { type: Sequelize.STRING(64), allowNull: true },
            reviewer_note: { type: Sequelize.TEXT, allowNull: true },
            submitted_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
            reviewed_at: { type: Sequelize.DATE, allowNull: true },
            revoked_at: { type: Sequelize.DATE, allowNull: true },
            ...audit,
        });
        await queryInterface.addIndex(t('directory_business_claims'), ['business_id', 'status']);
        await queryInterface.addIndex(t('directory_business_claims'), ['claimant_user_id', 'status']);
        // One live claim per business. A second claimant cannot open a competing claim while
        // one is pending or approved — enforced here, not in a controller, because a race
        // between two submissions would otherwise slip past an application-level check.
        await q(`
            CREATE UNIQUE INDEX directory_business_claims_active_unique
                ON ${schema}.directory_business_claims (business_id)
                WHERE status IN ('pending', 'approved')
        `);

        // --- 7. OWNER FIELD OVERRIDES -----------------------------------------------------
        // The reversibility mechanism. A verified owner's value for a canonical field is a ROW
        // here, consulted by the precedence engine ahead of every provider. Nothing in
        // directory_business_sources is touched, so revoking a claim is a deactivation plus a
        // re-projection — the provider value returns because it never left.
        await queryInterface.createTable(t('directory_business_field_overrides'), {
            id: { type: Sequelize.UUID, defaultValue: Sequelize.UUIDV4, primaryKey: true },
            business_id: businessFk,
            claim_id: {
                type: Sequelize.UUID, allowNull: true,
                references: { model: t('directory_business_claims'), key: 'id' }, onDelete: 'SET NULL',
            },
            field: { type: Sequelize.STRING(64), allowNull: false },
            value: { type: Sequelize.TEXT, allowNull: true },
            // What the canonical row held when the override was applied. Purely informational —
            // restoration works by re-projecting from sources, not by replaying this — but it
            // makes an audit answerable without reconstructing history.
            previous_value: { type: Sequelize.TEXT, allowNull: true },
            source_layer: { type: Sequelize.STRING(16), allowNull: false, defaultValue: 'owner' },
            set_by_user_id: { type: Sequelize.STRING(64), allowNull: true },
            // Deactivated rather than deleted when a claim ends, so the history of what an
            // owner asserted survives the claim itself.
            is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
            deactivated_at: { type: Sequelize.DATE, allowNull: true },
            ...audit,
        });
        await queryInterface.addIndex(t('directory_business_field_overrides'), ['business_id', 'is_active']);
        await q(`
            CREATE UNIQUE INDEX directory_business_field_overrides_active_unique
                ON ${schema}.directory_business_field_overrides (business_id, field)
                WHERE is_active = true
        `);

        // --- 8. AUDIT LOG -----------------------------------------------------------------
        await queryInterface.createTable(t('directory_audit_log'), {
            id: { type: Sequelize.UUID, defaultValue: Sequelize.UUIDV4, primaryKey: true },
            // Who. 'system' for pipeline actions with no human actor.
            actor_id: { type: Sequelize.STRING(64), allowNull: true },
            actor_role: { type: Sequelize.STRING(32), allowNull: true },
            // What. A dotted action key: claim.approved, business.status_changed, ...
            action: { type: Sequelize.STRING(64), allowNull: false },
            entity_type: { type: Sequelize.STRING(48), allowNull: false },
            entity_id: { type: Sequelize.UUID, allowNull: true },
            // Before/after hold only the FIELDS THAT CHANGED, never a whole record — an audit
            // log that copies every row becomes its own copy of the database, and a second
            // place for anything sensitive to leak from.
            before: { type: Sequelize.JSONB, allowNull: true },
            after: { type: Sequelize.JSONB, allowNull: true },
            reason: { type: Sequelize.STRING(500), allowNull: true },
            created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
        });
        await queryInterface.addIndex(t('directory_audit_log'), ['entity_type', 'entity_id', 'created_at']);
        await queryInterface.addIndex(t('directory_audit_log'), ['action', 'created_at']);
        await queryInterface.addIndex(t('directory_audit_log'), ['actor_id', 'created_at']);

        // --- 9. CANONICAL PROVENANCE ------------------------------------------------------
        // Which layer supplied each canonical field, written by the projection. Lets an admin
        // answer "where did this phone number come from?" without re-running the resolver, and
        // is the data behind the per-field source view in the reviewer UI.
        await queryInterface.addColumn(t('directory_businesses'), 'field_provenance', {
            type: Sequelize.JSONB, allowNull: false, defaultValue: {},
        });
        // Denormalised pointer to the approved claim, so a listing page can show "claimed"
        // without joining the claims table on every render.
        await queryInterface.addColumn(t('directory_businesses'), 'claimed_by_claim_id', {
            type: Sequelize.UUID, allowNull: true,
        });
    },

    async down(queryInterface) {
        const schema = 'imperialpedia';
        const t = (tableName) => ({ tableName, schema });
        await queryInterface.removeColumn(t('directory_businesses'), 'claimed_by_claim_id');
        await queryInterface.removeColumn(t('directory_businesses'), 'field_provenance');
        for (const table of [
            'directory_audit_log',
            'directory_business_field_overrides',
            'directory_business_claims',
            'directory_business_contacts',
            'directory_business_attributes',
            'directory_attribute_definitions',
            'directory_business_services',
            'directory_business_images',
            'directory_business_hours',
        ]) {
            await queryInterface.dropTable(t(table));
        }
    },
};
