'use strict';
require('@baalvion/telemetry/bootstrap');
const { initGracefulShutdown, registerShutdown } = require('@baalvion/graceful-shutdown');
const app = require('./app');
const config = require('./config/appConfig');
const { startWorker } = require('./service/audits');
const { pool } = require('./db');

const server = app.listen(config.port, () => {
    console.log(`[seo] listening on :${config.port} (${config.env}), schema '${config.db.schema}'`);
});
if (config.runWorker) {
    const worker = startWorker();
    registerShutdown('audits', () => worker.close());
}
registerShutdown('db', () => pool.end());
const relay = require('./service/paymentSpine').startRelay();
if (relay) registerShutdown('payments', () => relay.stop());
initGracefulShutdown(server);
