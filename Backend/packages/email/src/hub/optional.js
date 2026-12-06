'use strict';
const path = require('node:path');

/**
 * Load a dependency the CALLING service provides (pg, nodemailer) without making this shared
 * package depend on it. Looks beside the running service first, then beside this package.
 */
function requireOptional(name) {
    const paths = [process.cwd(), require.main && require.main.filename ? path.dirname(require.main.filename) : null, __dirname].filter(Boolean);
    return require(require.resolve(name, { paths }));
}
module.exports = { requireOptional };
