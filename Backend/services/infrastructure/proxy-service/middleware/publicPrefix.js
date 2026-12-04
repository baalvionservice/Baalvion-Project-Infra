'use strict';

// The web app calls this service as https://api.<domain>/api/v1/infrastructure/proxy/v1/...,
// and the edge forwards that path unchanged. Routes here are mounted at /v1, so drop the
// public prefix before anything else looks at the URL.
const PUBLIC_PREFIX = '/api/v1/infrastructure/proxy';

function publicPrefix(req, res, next) {
    if (req.url.startsWith(`${PUBLIC_PREFIX}/`)) req.url = req.url.slice(PUBLIC_PREFIX.length);
    next();
}

module.exports = publicPrefix;
module.exports.PUBLIC_PREFIX = PUBLIC_PREFIX;
