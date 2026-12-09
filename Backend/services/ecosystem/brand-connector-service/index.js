require('@baalvion/telemetry/bootstrap');
const express = require('express');
const http = require('http');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');

const config = require('./config/appConfig');
const requestContext = require('./middleware/requestContext');
const rateLimit = require('./middleware/rateLimit');
const v1Routes = require('./routes/v1');
const { errorHandler, notFoundHandler } = require('./middleware/errorMiddleware');
const db = require('./models');
const { startMailer } = require('./service/mailer');
const { startResearchJobs } = require('./service/researchJobs');
const { initGracefulShutdown, registerShutdown } = require('@baalvion/graceful-shutdown');

const app = express();
const server = http.createServer(app);

// The number of proxies in front of this service. Too low and every visitor shares one rate limit;
// too high and visitors can choose their own address.
app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS || 1));
app.use(helmet());
app.use(cors({ origin: config.corsOrigins, credentials: true }));
app.use(express.urlencoded({ extended: true }));
app.use(express.json({ limit: '1mb', verify: (req, res, buf) => { req.rawBody = buf; } }));
app.use(cookieParser());
app.use(requestContext);
app.use(rateLimit());

app.get('/', (req, res) => res.json({ service: 'Baalvion Media Service', version: config.apiVersion }));
app.get('/health', (req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

app.use('/v1', v1Routes);
app.use('/api/v1', v1Routes);
// Compat mount for the brand-connector frontend BFF, which calls `/api/<resource>`
// (e.g. /api/leads). Additive only — does not affect /v1 or /api/v1.
app.use('/api', v1Routes);
app.use(notFoundHandler);
app.use(errorHandler);

const start = async () => {
    try {
        await db.sequelize.authenticate();
        console.log('[BaalvionMedia] DB connected');
        await db.sequelize.query('CREATE SCHEMA IF NOT EXISTS brand');
        await db.sequelize.sync({ alter: false });
        console.log('[BaalvionMedia] Models synced');
    } catch (err) {
        console.error('[BaalvionMedia] DB connection failed:', err.message);
        process.exit(1);
    }
    startMailer();
    startResearchJobs();
    server.listen(config.port, () => console.log(`[BaalvionMedia] Service running on port ${config.port}`));
    registerShutdown('db', async () => { if (db.sequelize && db.sequelize.close) await db.sequelize.close(); });
    initGracefulShutdown(server);
};

start();
module.exports = app;
