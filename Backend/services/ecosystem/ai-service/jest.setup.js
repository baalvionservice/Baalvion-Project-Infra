'use strict';
process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'test-public-key';
process.env.NODE_ENV = 'test';
process.env.DB_SCHEMA = process.env.DB_SCHEMA || 'ai_test';
process.env.SECRETS_KEY = process.env.SECRETS_KEY || 'a'.repeat(64);
process.env.STORAGE_DRIVER = process.env.STORAGE_DRIVER || 'local';
process.env.STORAGE_LOCAL_DIR = process.env.STORAGE_LOCAL_DIR || require('node:os').tmpdir() + '/ai-service-test-storage';
// Integration suites run against the local compose Postgres in an isolated schema.
process.env.DB_PASSWORD = process.env.DB_PASSWORD || process.env.TEST_DB_PASSWORD || 'baalvion_dev_pass';
