'use strict';
// Applications made while research.baalvion.com opened accounts by approval. It is open to everyone who signs in now, so nothing new
// is written here; the rows already stored stay part of the person's data, which they can download or delete.
const db = require('../models');

exports.erase = (userId) => db.MediaResearchAccess.destroy({ where: { user_id: userId } });
exports.exportRows = async (userId) => {
    const row = await db.MediaResearchAccess.findOne({ where: { user_id: userId } });
    if (!row) return null;
    const { user_id, decided_by, id, ...rest } = row.get({ plain: true });
    return { ...rest, total_followers: Number(rest.total_followers), submitted_at: row.submitted_at };
};
