'use strict';
const { Op } = require('sequelize');

// Text from the address bar. PostgreSQL rejects null characters outright.
const clean = (value) => String(value).replace(/\0/g, '').trim();

/** The conditions a list's ?q= and ?status= ask for. Downloads use the same ones as the screen. */
const buildFilter = (query, model, { where = {}, search = [], statuses = true } = {}) => {
    const filter = { ...where };
    // Some lists have no status column; asking to filter one by it must not fail.
    const hasStatus = !model.rawAttributes || Boolean(model.rawAttributes.status);
    if (statuses && hasStatus && query.status) filter.status = clean(query.status);
    const term = clean(query.q || '').slice(0, 80);
    if (term && search.length) {
        const like = `%${term.replace(/[\\%_]/g, '\\$&')}%`;
        filter[Op.or] = search.map((field) => ({ [field]: { [Op.iLike]: like } }));
    }
    return filter;
};

/** ?sort=name or ?sort=-name, only for the columns a list names as sortable. */
const buildOrder = (query, sortable, fallback) => {
    const asked = clean(query.sort || '');
    const field = asked.replace(/^-/, '');
    if (!sortable.includes(field)) return fallback;
    return [[field, asked.startsWith('-') ? 'DESC NULLS LAST' : 'ASC NULLS LAST'], ['id', 'DESC']];
};

/**
 * One page of a list: ?page=&limit=&q=&status=&sort=. The data stays a plain array and the
 * total number of matches is sent in the X-Total-Count header.
 */
const findPage = async (req, res, model, { where = {}, search = [], statuses = true, sortable = [], order = [['id', 'DESC']], countCap } = {}) => {
    const query = req.query || {};
    const limit = Math.min(Math.max(Math.floor(Number(query.limit)) || 50, 1), 100);
    // Capped so an absurd page number cannot produce an offset the database refuses.
    const page = Math.min(Math.max(Math.floor(Number(query.page)) || 1, 1), 1_000_000);
    const filter = buildFilter(query, model, { where, search, statuses });
    const rows = await model.findAll({ where: filter, order: buildOrder(query, sortable, order), limit, offset: (page - 1) * limit });
    if (res.set) {
        if (countCap) {
            // Counting every match in a table of millions is slow, and nobody pages that far. Count up
            // to the cap; past it, say so with X-Total-Capped and let people narrow the search instead.
            const found = await model.findAll({ where: filter, attributes: ['id'], limit: countCap + 1, raw: true });
            res.set('X-Total-Count', String(Math.min(found.length, countCap)));
            if (found.length > countCap) res.set('X-Total-Capped', 'true');
        } else {
            res.set('X-Total-Count', String(await model.count({ where: filter })));
        }
    }
    return rows;
};

module.exports = { findPage, buildFilter, clean };
