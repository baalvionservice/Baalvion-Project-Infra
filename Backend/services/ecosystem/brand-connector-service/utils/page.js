'use strict';
const { Op } = require('sequelize');

// Text from the address bar. PostgreSQL rejects null characters outright.
const clean = (value) => String(value).replace(/\0/g, '').trim();

/**
 * One page of a list: ?page=&limit=&q=&status=. The data stays a plain array and the
 * total number of matches is sent in the X-Total-Count header.
 */
const findPage = async (req, res, model, { where = {}, search = [], statuses = true, order = [['id', 'DESC']] } = {}) => {
    const query = req.query || {};
    const limit = Math.min(Math.max(Math.floor(Number(query.limit)) || 50, 1), 100);
    // Capped so an absurd page number cannot produce an offset the database refuses.
    const page = Math.min(Math.max(Math.floor(Number(query.page)) || 1, 1), 1_000_000);
    const filter = { ...where };
    // Some lists have no status column; asking to filter one by it must not fail.
    const hasStatus = !model.rawAttributes || Boolean(model.rawAttributes.status);
    if (statuses && hasStatus && query.status) filter.status = clean(query.status);
    const term = clean(query.q || '').slice(0, 80);
    if (term && search.length) {
        const like = `%${term.replace(/[\\%_]/g, '\\$&')}%`;
        filter[Op.or] = search.map((field) => ({ [field]: { [Op.iLike]: like } }));
    }
    const rows = await model.findAll({ where: filter, order, limit, offset: (page - 1) * limit });
    if (res.set) res.set('X-Total-Count', String(await model.count({ where: filter })));
    return rows;
};

module.exports = { findPage };
