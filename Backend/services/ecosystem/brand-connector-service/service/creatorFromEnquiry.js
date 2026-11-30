'use strict';
const db = require('../models');
const audit = require('./audit');

/** The creator record for an approved application. It has no account until its owner claims it. */
const createFromEnquiry = async (req, enquiry, transaction) => {
    const created = await db.MediaCreator.create({
        enquiry_id: enquiry.id,
        display_name: enquiry.name,
        email: enquiry.email,
        channel_url: enquiry.channel_url,
        status: 'screening',
    }, { transaction });
    await audit.record(req, { action: 'creator.created', targetType: 'creator', targetId: created.id, after: { status: created.status } }, transaction);
    return created;
};

module.exports = { createFromEnquiry };
