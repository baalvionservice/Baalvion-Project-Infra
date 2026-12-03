'use strict';
// How many reverse proxies sit in front of this service. Only a plain hop count is accepted:
// "true" (trust whatever the client sends in X-Forwarded-For) is deliberately impossible.
function trustProxyHops(value) {
    const v = String(value == null ? '' : value).trim();
    return /^[1-9]\d?$/.test(v) ? Number(v) : null;
}
module.exports = { trustProxyHops };
