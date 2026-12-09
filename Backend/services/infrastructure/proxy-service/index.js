const express = require('express');
const http = require('http');
const crypto = require('crypto');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');

const config = require('./config/appConfig');
const requestContext = require('./middleware/requestContext');
const rateLimit = require('./middleware/rateLimit');
const publicPrefix = require('./middleware/publicPrefix');
const v1Routes = require('./routes/v1');
const { errorHandler, notFoundHandler } = require('./middleware/errorMiddleware');
const { initializeSocketServer } = require('./service/socketService');
const { initializeQueues } = require('./service/queueService');
const store = require('./service/platformStore');
const db = require('./models');
const { initGracefulShutdown, registerShutdown } = require('@baalvion/graceful-shutdown');

const app = express();
const server = http.createServer(app);

app.set('trust proxy', 1);
app.use(publicPrefix);
app.use(helmet());
app.use(cors({ origin: config.corsOrigins, credentials: true }));

// KYC webhook needs the RAW body for HMAC verification — mount before json parser.
app.post('/v1/webhooks/kyc', rateLimit(), express.raw({ type: '*/*' }), require('./controller/privacyController').kycWebhook);

// Razorpay billing webhook (authoritative subscription activation) — also needs the RAW body for
// HMAC verification, so mount before the json parser. No JWT; authenticity is the provider signature.
app.post(
    ['/v1/billing/webhook/razorpay', '/api/v1/billing/webhook/razorpay', '/v1/payment/webhook/razorpay', '/api/v1/payment/webhook/razorpay'],
    rateLimit(),
    express.raw({ type: '*/*' }),
    require('./controller/billingWebhookController').razorpayWebhook,
);

// PayU callback (surl/furl) — form-encoded browser POST; needs the RAW body for the reverse-hash.
app.post(
    ['/v1/billing/webhook/payu', '/api/v1/billing/webhook/payu'],
    rateLimit(),
    express.raw({ type: '*/*' }),
    require('./controller/payuWebhookController').payuWebhook,
);

// Cashfree S2S webhook — needs the RAW body for base64(HMAC-SHA256(timestamp + body)) verification.
app.post(
    ['/v1/billing/webhook/cashfree', '/api/v1/billing/webhook/cashfree'],
    rateLimit(),
    express.raw({ type: '*/*' }),
    require('./controller/cashfreeWebhookController').cashfreeWebhook,
);

// Stripe S2S webhook — needs the RAW body for the t=,v1= signed-payload (HMAC over `t.body`) check.
app.post(
    ['/v1/billing/webhook/stripe', '/api/v1/billing/webhook/stripe'],
    rateLimit(),
    express.raw({ type: '*/*' }),
    require('./controller/stripeWebhookController').stripeWebhook,
);

app.use(express.urlencoded({ extended: true }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(requestContext);
app.use(rateLimit());

app.get('/', (req, res) => {
    res.json({ service: 'Baalvion NetStack API', version: config.apiVersion, wsPath: config.websocket.path });
});

// Public JWKS for RS256 token verification by other services (no shared secret).
const jwtServer = require('./utils/jwtserver');
app.get('/.well-known/jwks.json', (req, res) => {
    res.set('Cache-Control', 'public, max-age=300');
    res.json(jwtServer.getJwks());
});

// Prometheus metrics (auth + default runtime). No-op text if prom-client absent.
// Gated: only localhost/127.x/::1 or callers that present the correct
// METRICS_SECRET token (Authorization: Bearer <token> or ?token=<token>).
const authMetrics = require('./observability/authMetrics');

const METRICS_SECRET = process.env.METRICS_SECRET || '';
const METRICS_IP_ALLOWLIST = (() => {
    const raw = process.env.METRICS_IP_ALLOWLIST || '';
    const parsed = raw.split(',').map((s) => s.trim()).filter(Boolean);
    // Always allow loopback addresses regardless of configuration.
    return new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1', ...parsed]);
})();

// Fail-fast in production if METRICS_SECRET is absent or is the known dev placeholder.
if (config.env === 'production') {
    const DEV_PLACEHOLDERS = ['', 'changeme', 'secret', 'metrics-secret'];
    if (!METRICS_SECRET || DEV_PLACEHOLDERS.includes(METRICS_SECRET.toLowerCase())) {
        // eslint-disable-next-line no-console
        console.error('[FATAL] METRICS_SECRET must be set to a non-default value in production');
        process.exit(1);
    }
}

function metricsGuard(req, res, next) {
    const ip = req.ip || (req.socket && req.socket.remoteAddress) || '';
    if (METRICS_IP_ALLOWLIST.has(ip)) return next();

    // Bearer token or ?token= query param.
    if (METRICS_SECRET) {
        const authHeader = req.headers['authorization'] || '';
        const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
        const queryToken = req.query && req.query.token ? String(req.query.token) : '';
        const provided = bearer || queryToken;
        // Constant-time compare — never leak the secret's length/prefix via early-exit string equality.
        if (provided) {
            const a = Buffer.from(provided);
            const b = Buffer.from(METRICS_SECRET);
            if (a.length === b.length && crypto.timingSafeEqual(a, b)) return next();
        }
    }

    return res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied' } });
}

app.get('/metrics', metricsGuard, async (req, res) => {
    res.set('Content-Type', authMetrics.contentType);
    res.end(await authMetrics.metricsText());
});

app.get('/health', async (req, res) => {
    await store.ensureSeed();
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/v1', v1Routes);
app.use('/api/v1', v1Routes);
// SCIM 2.0 at the IdP-expected path (its own bearer auth + scim+json parser).
app.use('/scim/v2', require('./routes/scimRoutes'));
app.use(notFoundHandler);
app.use(errorHandler);

const startServer = async () => {
    try {
        await db.sequelize.authenticate();
    } catch (error) {
        // Say WHY. Exiting silently on a database failure means an operator sees a service that
        // will not start and has nothing to go on — no host, no database name, no reason.
        // eslint-disable-next-line no-console
        console.error(JSON.stringify({
            evt: 'startup.db_unreachable',
            msg: error.message,
            host: (config.db && config.db.host) || process.env.DB_HOST || null,
            database: (config.db && config.db.name) || process.env.DB_NAME || null,
        }));
        process.exit(1);
    }

    initializeSocketServer(server);
    initializeQueues().catch(() => {});

    store.ensureSeed().catch(() => {});

    // Drain this service's payment outbox onto the platform bus. Each service owns its own
    // `pcl` schema, so each runs its own relay; without it payments record locally and never
    // reach the cross-estate panel. Flag-gated and never fatal.
    try {
        const { startPaymentRelay } = require('./service/paymentSpine');
        startPaymentRelay();
    } catch (err) {
        console.error(JSON.stringify({ evt: 'payment_outbox.wire_failed', msg: err.message }));
    }
    // Charges customers for proxy bandwidth. Flag-gated: exactly one instance may run it.
    if (process.env.PREPAID_METER_ENABLED === 'true') {
        const prepaidMeter = require('./service/prepaidMeter');
        prepaidMeter.start().catch((err) => {
            console.error(JSON.stringify({ evt: 'prepaid_meter.start_failed', msg: err.message }));
        });
        registerShutdown('prepaid-meter', async () => prepaidMeter.stop());
    }
    server.listen(config.port, () => {
        // port is logged by the process manager / container runtime
    });

    registerShutdown('db', async () => { if (db.sequelize && db.sequelize.close) await db.sequelize.close(); });
    initGracefulShutdown(server);
};

startServer();

module.exports = app;