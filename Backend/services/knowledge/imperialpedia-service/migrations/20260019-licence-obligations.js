'use strict';

/**
 * Licence OBLIGATIONS, as distinct from licence permissions.
 *
 * directory_providers already recorded what a licence PERMITS — can_import, can_store,
 * can_display, can_public_serve, can_index. It recorded nothing about what using the data
 * OBLIGES us to do in return, so the gate could only ever answer "may we show this?" and never
 * "what does showing it commit us to?".
 *
 * That distinction is the whole question for ODbL sources such as OpenStreetMap. ODbL's
 * share-alike clause bites on a Derivative Database. Keeping a source in its own table
 * alongside ours is a Collective Database and carries no such obligation — but this directory
 * MERGES providers field by field into one canonical row (see conflictResolutionService), and
 * that merge is exactly the operation that produces a derivative. Without this column an OSM
 * provider row would pass every existing check silently, because every existing check is about
 * permission.
 *
 * `requires_share_alike` therefore does not block import. It records the obligation so the
 * projection can keep such a source OUT of the canonical row, and so nobody has to rediscover
 * the licence terms by reading the code.
 *
 * This is a mechanism, not legal advice: setting these columns is a decision for whoever
 * verified the licence, which is why they default to the safe value and record who set them.
 */
module.exports = {
    async up(queryInterface, Sequelize) {
        const table = { schema: 'imperialpedia', tableName: 'directory_providers' };

        await queryInterface.addColumn(table, 'requires_share_alike', {
            type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false,
        });
        // Whether a merged, canonical row may take values from this provider at all. A
        // share-alike source can legitimately be displayed while still being unsafe to merge.
        await queryInterface.addColumn(table, 'can_merge_into_canonical', {
            type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true,
        });
        // Free text for the obligation itself — "ODbL 1.0: derivative databases must be
        // published under the same licence" — so the reason survives the person who set it.
        await queryInterface.addColumn(table, 'licence_obligations', {
            type: Sequelize.TEXT, allowNull: true,
        });

        // A share-alike source must never be mergeable. Enforced by the database rather than by
        // convention, because the failure mode is silent and expensive: by the time anyone
        // notices, the obligation has already attached to 40,000 merged rows.
        await queryInterface.sequelize.query(`
            ALTER TABLE imperialpedia.directory_providers
              ADD CONSTRAINT directory_providers_share_alike_not_merged
              CHECK (NOT (requires_share_alike AND can_merge_into_canonical))
        `);
    },

    async down(queryInterface) {
        const table = { schema: 'imperialpedia', tableName: 'directory_providers' };
        await queryInterface.sequelize.query(`
            ALTER TABLE imperialpedia.directory_providers
              DROP CONSTRAINT IF EXISTS directory_providers_share_alike_not_merged
        `);
        await queryInterface.removeColumn(table, 'licence_obligations');
        await queryInterface.removeColumn(table, 'can_merge_into_canonical');
        await queryInterface.removeColumn(table, 'requires_share_alike');
    },
};
