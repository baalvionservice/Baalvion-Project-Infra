'use strict';
const express = require('express');
const { inWorkspace } = require('../db');
const { badRequest, notFound } = require('../utils/errors');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const smallBody = express.json({ limit: '32kb' });

// Postgres cannot store a null character. A UTF-16 spreadsheet export is full of them.
const hasNull = (value) => (typeof value === 'string'
    ? value.includes('\u0000')
    : value !== null && typeof value === 'object' && Object.values(value).some(hasNull));

function parse(schema, value) {
    if (hasNull(value)) throw badRequest('The text contains null characters. If this is a file, save it as "CSV UTF-8" and upload it again.');
    const result = schema.safeParse(value);
    if (result.success) return result.data;
    throw badRequest('Check the highlighted fields.', result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })));
}

const handle = (fn, status = 200) => async (req, res, next) => {
    try {
        // Everything a signed-in member does is confined to the workspace they chose.
        const data = await (req.me?.workspace ? inWorkspace(req.me.workspace, () => fn(req)) : fn(req));
        res.status(status).json({ success: true, data });
    } catch (err) {
        next(err);
    }
};

const uuidParam = (what) => (req, res, next, value) => (UUID.test(value) ? next() : next(notFound(what)));

module.exports = { smallBody, parse, handle, uuidParam };
