'use strict';
const http = require('node:http');

/**
 * Serves the app on 127.0.0.1 for tests. Left to itself, supertest listens on every address
 * and then connects to 127.0.0.1, where another program may already hold that same port and
 * answer instead.
 */
const loopback = (app) => http.createServer(app).listen(0, '127.0.0.1').unref();

module.exports = { loopback };
