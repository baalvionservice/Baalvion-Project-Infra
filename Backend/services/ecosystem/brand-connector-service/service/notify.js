'use strict';
const db = require('../models');
const { sendingEnabled } = require('./mailer');

// Queued for sending only when email is switched on, otherwise just recorded. A notice that cannot be stored must not undo the action it describes.
const notify = async (to, subject, body) => {
    try {
        await db.MediaOutbox.create({ to_email: to, subject, body, status: sendingEnabled() ? 'queued' : 'recorded' });
    } catch (err) {
        console.error('[BrandConnector] notice not recorded:', err.message);
    }
};

module.exports = { notify };
