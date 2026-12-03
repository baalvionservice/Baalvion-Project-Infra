'use strict';
/**
 * Which database login the service uses. The server's .env is shared by many services, so a
 * restricted role for admin-service alone is named by ADMIN_DB_USER / ADMIN_DB_PASSWORD. Unset
 * keeps DB_USER / DB_PASSWORD. Setting only one is refused: it would silently fall back to the
 * shared (possibly superuser) account.
 */
function dbCredentials(env = process.env) {
    const user = String(env.ADMIN_DB_USER || '').trim();
    const password = env.ADMIN_DB_PASSWORD || '';
    if (!user && !password) return null;
    if (!user || !password) throw new Error('Set both ADMIN_DB_USER and ADMIN_DB_PASSWORD, or neither');
    return { user, password };
}

module.exports = { dbCredentials };
