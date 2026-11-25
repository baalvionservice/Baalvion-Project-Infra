'use strict';
const db = require('../models');

// Records the email only. A notice that cannot be stored must not undo the action it describes.
const notify = async (to, subject, body) => {
    try {
        await db.MediaOutbox.create({ to_email: to, subject, body });
    } catch (err) {
        console.error('[BrandConnector] notice not recorded:', err.message);
    }
};

module.exports = { notify };
