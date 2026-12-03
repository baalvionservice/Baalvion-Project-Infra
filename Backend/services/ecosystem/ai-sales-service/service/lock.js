'use strict';

/**
 * Serialises every change that decides who may be contacted within one workspace, so an
 * opt-out cannot slip in between the check and the claim. Released when the transaction ends.
 */
const lockWorkspace = (client, tenantId) => client.query(
    'SELECT pg_advisory_xact_lock(hashtext($1))', [`ai-sales:workspace:${tenantId}`],
);

module.exports = { lockWorkspace };
