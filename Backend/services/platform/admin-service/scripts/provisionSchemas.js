'use strict';
/**
 * Creates the tables that admin-service modules otherwise create on first use, so that the
 * running service can connect as a restricted role with DB_SELF_PROVISION=false.
 * Run as the table owner. The support desk keeps its own command (migrateSupport.js).
 *
 *   node scripts/provisionSchemas.js --status
 *       Read-only. Lists missing tables. Exit 0 = complete, 2 = something missing.
 *   node scripts/provisionSchemas.js --apply --confirm-database <name>
 *       Idempotent. Run again after every release, before the service starts on the new code.
 *       Not one transaction: after a failure, fix the cause and run it again.
 *
 * Connection: DB_HOST / DB_PORT / DB_NAME / DB_USER / DB_PASSWORD (the OWNER's, not the
 * service's: ADMIN_DB_* is ignored here). See docs/support/DATABASE_LEAST_PRIVILEGE.md.
 */
const fs = require('fs');
const path = require('path');

const MODULES = ['featureFlagsService', 'analyticsService', 'developerService', 'aiService', 'partyService', 'paymentRecordsService'];
const SQL_FILES = ['008_status_monitoring.sql', '009_status_seo_kind.sql'];
const TABLES = [
    'feature_flags', 'analytics_cache', 'dev_webhooks', 'dev_webhook_deliveries', 'dev_sandboxes',
    'ai_agents', 'ai_prompts', 'ai_inference_jobs', 'ai_model_overrides', 'parties', 'party_keys',
    'party_review_queue', 'payment_records', 'payment_stream_offsets', 'site_visitors',
    'probe_state', 'probe_results', 'status_incidents',
].map((t) => `admin.${t}`);

async function missing(sequelize) {
    const [rows] = await sequelize.query('SELECT t FROM unnest(ARRAY[:tables]) AS t WHERE to_regclass(t) IS NULL', { replacements: { tables: TABLES } });
    return rows.map((r) => r.t);
}

async function main(argv) {
    const has = (f) => argv.includes(f);
    if (!has('--status') && !has('--apply')) { console.error('use --status or --apply --confirm-database <name>'); return 1; }
    process.env.DB_SELF_PROVISION = 'true';
    process.env.ADMIN_DB_USER = ''; // creating tables is the owner's job (empty, so no .env file refills it)
    process.env.ADMIN_DB_PASSWORD = '';
    const { sequelize } = require('../models');
    try {
        const [[who]] = await sequelize.query('SELECT current_database() AS db, current_user AS usr');
        console.log(`database=${who.db} role=${who.usr}`);
        if (has('--apply')) {
            if (!has('--confirm-database') || argv[argv.indexOf('--confirm-database') + 1] !== who.db) {
                console.error(`refusing: pass --confirm-database ${who.db}`);
                return 1;
            }
            await sequelize.query('CREATE SCHEMA IF NOT EXISTS admin');
            for (const m of MODULES) await require(`../service/${m}`).ensureSchema();
            await require('../controller/trackController').ensureSchema();
            for (const f of SQL_FILES) await sequelize.query(fs.readFileSync(path.join(__dirname, '..', 'migrations', f), 'utf8'));
        }
        // Some modules only log a failure, so the table list is what decides success.
        const gone = await missing(sequelize);
        console.log(gone.length ? `missing: ${gone.join(', ')}` : 'all self-provisioned tables present');
        return gone.length ? 2 : 0;
    } finally {
        await sequelize.close();
    }
}

if (require.main === module) {
    main(process.argv.slice(2)).then((code) => process.exit(code), (err) => { console.error(err.message); process.exit(1); });
}
module.exports = { TABLES };
