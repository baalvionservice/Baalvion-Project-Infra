'use strict';
// Our own developer API stays closed (as if it did not exist) until staff open it in settings.
const settings = require('../service/settings');

async function requireDeveloperApi(req, res, next) {
    try {
        if ((await settings.get('developer_api_open')) === true) return next();
        return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Not found.' } });
    } catch (err) {
        return next(err);
    }
}

module.exports = { requireDeveloperApi };
