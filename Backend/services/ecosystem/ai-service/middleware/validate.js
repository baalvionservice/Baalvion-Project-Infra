'use strict';
const { badRequest } = require('../utils/errors');

const issuesToDetails = (issues) => {
    const details = {};
    for (const i of issues) (details[i.path.join('.') || '_'] ||= []).push(i.message);
    return details;
};

const body = (schema) => (req, res, next) => {
    const r = schema.safeParse(req.body ?? {});
    if (!r.success) return next(badRequest('Some fields are not valid.', issuesToDetails(r.error.issues)));
    req.body = r.data;
    return next();
};

const query = (schema) => (req, res, next) => {
    const r = schema.safeParse(req.query ?? {});
    if (!r.success) return next(badRequest('Some query parameters are not valid.', issuesToDetails(r.error.issues)));
    req.valid = r.data;
    return next();
};

module.exports = { body, query };
