'use strict';
// express.json(), except that a failed parse is passed on as a fresh error. The original carries
// the raw body, and its message quotes it ("Unexpected token ... \"<input>\" is not valid JSON");
// anything that records errors (logs, tracing, error reporting) would then store customer text or
// secrets from a request that merely had a typo in it.
const express = require('express');

module.exports = function safeJson(options) {
    const parse = express.json(options);
    return (req, res, next) => parse(req, res, (err) => {
        if (!err) return next();
        const clean = new Error(err.status === 413 ? 'request body too large' : 'request body could not be read');
        clean.status = clean.statusCode = err.status || 400;
        clean.type = err.type || 'entity.parse.failed';
        return next(clean);
    });
};
