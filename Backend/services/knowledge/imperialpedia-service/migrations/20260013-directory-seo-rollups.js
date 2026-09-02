'use strict';

// SEO crawl architecture: meaningful sitemap timestamps.
//
// `updated_at` cannot serve as a sitemap <lastmod> for a location or category row. It moves
// every time the `business_count` rollup is rewritten, which happens on a schedule and is
// mostly a no-op — telling Google "this page changed" on every regeneration is exactly the
// fake, constantly-shifting lastmod that gets a sitemap's timestamps ignored wholesale.
//
// `listings_changed_at` is written ONLY when the set of listings behind a page actually
// changes (see service/directory/statsService.js). It is nullable on purpose: no recorded
// change means the sitemap emits no <lastmod> for that URL, which is honest, rather than
// inventing "now".
//
// The partial indexes exist for one query shape: "rows with enough listings to be indexable,
// ordered by slug", which is what every sitemap shard reads. Partial rather than full because
// the overwhelming majority of geography rows will never qualify, and there is no reason to
// carry them in the index.
const TABLES = [
    'directory_countries',
    'directory_regions',
    'directory_cities',
    'directory_localities',
    'directory_categories',
];

module.exports = {
    async up(queryInterface, Sequelize) {
        const schema = 'imperialpedia';

        for (const tableName of TABLES) {
            const table = { tableName, schema };
            await queryInterface.addColumn(table, 'listings_changed_at', {
                type: Sequelize.DATE,
                allowNull: true,
            });
            // Ordering key for sitemap shards. Sharding by slug (not by id) keeps a URL in
            // the same shard across regenerations as long as its neighbours do not change,
            // so Google is not handed a reshuffled sitemap set on every rebuild.
            await queryInterface.sequelize.query(`
                CREATE INDEX IF NOT EXISTS ${tableName}_sitemap_idx
                    ON ${schema}.${tableName} (slug)
                    WHERE is_active = true AND business_count > 0
            `);
        }

        // Business sitemap shards read active, non-duplicate rows above the completeness bar,
        // ordered by id. Without this the shard query degrades to a full scan of the largest
        // table in the schema on every regeneration.
        await queryInterface.sequelize.query(`
            CREATE INDEX IF NOT EXISTS directory_businesses_sitemap_idx
                ON ${schema}.directory_businesses (id)
                WHERE status = 'active' AND duplicate_of_id IS NULL
        `);
    },

    async down(queryInterface) {
        const schema = 'imperialpedia';
        await queryInterface.sequelize.query(
            `DROP INDEX IF EXISTS ${schema}.directory_businesses_sitemap_idx`);
        for (const tableName of TABLES) {
            await queryInterface.sequelize.query(`DROP INDEX IF EXISTS ${schema}.${tableName}_sitemap_idx`);
            await queryInterface.removeColumn({ tableName, schema }, 'listings_changed_at');
        }
    },
};
