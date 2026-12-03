'use strict';
// Errors are logged with every enumerable property. Two libraries put customer data there:
//   * body-parser attaches the raw request body to a malformed-JSON error;
//   * Sequelize / pg attach bound parameter values (e-mail addresses, message text) and a
//     "detail" line that quotes row values.
// This serializer keeps what is needed to debug and drops those.
const pino = require('pino');

const DROP = ['body', 'parameters', 'bind', 'detail', 'where', 'parent', 'original', 'errors', 'fields'];

function safeError(err) {
    if (!err || typeof err !== 'object') return err;
    const out = pino.stdSerializers.err(err);
    if (!out || typeof out !== 'object') return out;
    const copy = {};
    for (const k of Object.keys(out)) if (!DROP.includes(k)) copy[k] = out[k];
    const code = (err.parent && err.parent.code) || (err.original && err.original.code);
    if (code && !copy.code) copy.code = code;
    return copy;
}

module.exports = { safeError };
