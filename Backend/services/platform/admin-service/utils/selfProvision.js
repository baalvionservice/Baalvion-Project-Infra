'use strict';
/**
 * Several modules create their own tables on first use. A restricted database role cannot run
 * DDL (PostgreSQL refuses `CREATE ... IF NOT EXISTS` even when the object exists), so such a
 * deployment sets DB_SELF_PROVISION=false and the owner runs scripts/provisionSchemas.js.
 * Unset keeps the previous behaviour.
 */
function selfProvisionEnabled(env = process.env) {
    return !/^(false|0|off|no)$/i.test(String(env.DB_SELF_PROVISION || '').trim());
}

module.exports = { selfProvisionEnabled };
