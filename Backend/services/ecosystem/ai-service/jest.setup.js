'use strict';
process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'test-public-key';
process.env.NODE_ENV = 'test';
process.env.DB_SCHEMA = process.env.DB_SCHEMA || 'ai_test';
process.env.SECRETS_KEY = process.env.SECRETS_KEY || 'a'.repeat(64);
process.env.STORAGE_DRIVER = process.env.STORAGE_DRIVER || 'local';
process.env.STORAGE_LOCAL_DIR = process.env.STORAGE_LOCAL_DIR || require('node:os').tmpdir() + '/ai-service-test-storage';
// Integration suites run against the local compose Postgres in an isolated schema.
process.env.DB_PASSWORD = process.env.DB_PASSWORD || process.env.TEST_DB_PASSWORD || 'baalvion_dev_pass';

// supertest listens on every address but asks 127.0.0.1. If another program on the machine already
// holds that port on 127.0.0.1, it answers instead, and a random test sees its 401 or 404. Asking
// over ::1 reaches our own server.
const Test = require('supertest/lib/test');

const serverAddress = Test.prototype.serverAddress;
Test.prototype.serverAddress = function serverAddressV6(app, path) {
    return serverAddress.call(this, app, path).replace('://127.0.0.1:', '://[::1]:');
};
