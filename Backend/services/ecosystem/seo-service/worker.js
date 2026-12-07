'use strict';
/** Audits in their own process, so crawling never slows the web service. Set SEO_RUN_WORKER=false there. */
require('@baalvion/telemetry/bootstrap');
const http = require('node:http');
const { initGracefulShutdown, registerShutdown } = require('@baalvion/graceful-shutdown');
const config = require('./config/appConfig');
const { startWorker } = require('./service/audits');
const { pool } = require('./db');

const server = http.createServer((req, res) => res.writeHead(req.url === '/health' ? 200 : 404).end());
server.listen(Number(process.env.WORKER_PORT || 3126), () => console.log(`[seo] audit worker running, schema '${config.db.schema}'`));
const worker = startWorker();
registerShutdown('audits', () => worker.close());
registerShutdown('db', () => pool.end());
initGracefulShutdown(server);
