'use strict';
const { Op } = require('sequelize');

/**
 * One page of a list: ?page=&limit=&q=&status=. The data stays a plain array and the
 * total number of matches is sent in the X-Total-Count header.
 */
const findPage = async (req, res, model, { where = {}, search = [], statuses = true, order = [['id', 'DESC']] } = {}) => {
    const query = req.query || {};
    const limit = Math.min(Math.max(Number(query.limit) || 50, 1), 100);
    const page = Math.max(Math.floor(Number(query.page)) || 1, 1);
    const filter = { ...where };
    if (statuses && query.status) filter.status = String(query.status);
    const term = String(query.q || '').trim().slice(0, 80);
    if (term && search.length) {
        const like = `%${term.replace(/[\\%_]/g, '\\$&')}%`;
        filter[Op.or] = search.map((field) => ({ [field]: { [Op.iLike]: like } }));
    }
    const rows = await model.findAll({ where: filter, order, limit, offset: (page - 1) * limit });
    if (res.set) res.set('X-Total-Count', String(await model.count({ where: filter })));
    return rows;
};

module.exports = { findPage };
