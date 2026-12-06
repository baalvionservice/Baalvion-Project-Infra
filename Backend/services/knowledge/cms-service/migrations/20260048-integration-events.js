'use strict';

// Who changed which key, and when. Holds names only (never a key, a hint or any part of a value).
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.query(`
            CREATE TABLE IF NOT EXISTS cms.cms_integration_events (
                id            BIGSERIAL PRIMARY KEY,
                website_id    UUID,
                website_slug  VARCHAR(120) NOT NULL,
                provider      VARCHAR(64)  NOT NULL,
                category      VARCHAR(32),
                action        VARCHAR(24)  NOT NULL,
                fields        JSONB        NOT NULL DEFAULT '[]'::jsonb,
                actor_id      BIGINT,
                detail        VARCHAR(300),
                created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
            )`);
        await queryInterface.sequelize.query('CREATE INDEX IF NOT EXISTS cms_integration_events_when ON cms.cms_integration_events (created_at DESC)');
        await queryInterface.sequelize.query('CREATE INDEX IF NOT EXISTS cms_integration_events_key ON cms.cms_integration_events (website_slug, provider, created_at DESC)');
    },
    async down(queryInterface) {
        await queryInterface.sequelize.query('DROP TABLE IF EXISTS cms.cms_integration_events');
    },
};
