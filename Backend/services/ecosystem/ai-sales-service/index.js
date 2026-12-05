'use strict';
require('@baalvion/telemetry/bootstrap');
const { initGracefulShutdown, registerShutdown } = require('@baalvion/graceful-shutdown');
const app = require('./app');
const config = require('./config/appConfig');
const { attachVoice } = require('./voice/server');
const { startDialler } = require('./voice/dialler');
const { startAlerter } = require('./service/alerts');
const { startSettings } = require('./service/providerSettings');
const { pool } = require('./db');

const settings = startSettings();
registerShutdown('settings', () => settings.close());
const server = app.listen(config.port, () => {
    console.log(`[ai-sales] listening on :${config.port} (${config.env}), schema '${config.db.schema}'`);
});
const streams = attachVoice(server);
registerShutdown('voice', () => streams.close());
const dialler = startDialler();
registerShutdown('dialler', () => dialler.close());
const alerter = startAlerter();
registerShutdown('alerts', () => alerter.close());
registerShutdown('db', () => pool.end());
initGracefulShutdown(server);
