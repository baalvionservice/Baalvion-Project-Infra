'use strict';
/**
 * Daily retention for files sent with help requests: removes uploads that were never attached
 * (after a day) and files of requests closed more than 12 months ago. Requests still open keep
 * their files. Runs inside the live insiders container, where the private files volume is mounted.
 *
 *   node scripts/purge-help-files.js
 */
const { purgeHelpFiles } = require('../controller/helpRequestController');

purgeHelpFiles({ log: console.log })
    .then(() => process.exit(0))
    .catch((e) => { console.error('[help-requests] purge failed:', e); process.exit(1); });
