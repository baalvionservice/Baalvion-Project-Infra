'use strict';
require('@baalvion/telemetry/bootstrap');
const { initGracefulShutdown, registerShutdown } = require('@baalvion/graceful-shutdown');
const app = require('./app');
const config = require('./config/appConfig');
const { pool } = require('./db');

const server = app.listen(config.port, () => {
    console.log(`[ai-sales] listening on :${config.port} (${config.env}), schema '${config.db.schema}'`);
});
registerShutdown('db', () => pool.end());
initGracefulShutdown(server);
