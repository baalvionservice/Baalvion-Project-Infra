const dotenv = require('dotenv');
dotenv.config();

const parseList = (value, fallback = []) => {
    if (!value) return fallback;
    return value.split(',').map(s => s.trim()).filter(Boolean);
};

module.exports = {
    env:         process.env.NODE_ENV   || 'development',
    port:        Number(process.env.PORT || 3001),
    apiVersion:  'v1',
    baseUrl:     process.env.API_BASE_URL  || 'http://localhost:3001',
    frontendUrl: process.env.FRONTEND_URL  || 'http://localhost:8080',

    /**
     * Where a lifecycle link (verify, reset, invite) should point for a given brand.
     *
     * FRONTEND_URL is one global setting shared by every application on the platform, so a
     * verification link was always sent to whichever app it named — which meant CanWeMarry's
     * links landed on another product's origin. Rather than change the global and break the
     * others, each brand may override it with FRONTEND_URL_<BRAND>; anything without an
     * override keeps exactly the behaviour it has today.
     *
     *   FRONTEND_URL_CANWEMARRY=https://canwemarry.com
     *
     * @param {string|null} brand slug from utils/brandFromOrigin.js
     */
    frontendUrlFor(brand) {
        const base = process.env.FRONTEND_URL || 'http://localhost:8080';
        if (!brand) return base;
        // The group apex has no verify-email page, so GTI's links go to GTI in production.
        const fallback = brand === 'gti' && process.env.NODE_ENV === 'production' ? 'https://trade.baalvion.com' : base;
        const key = `FRONTEND_URL_${String(brand).toUpperCase().replace(/[^A-Z0-9]/g, '_')}`;
        const override = process.env[key];
        // Only an absolute http(s) origin is accepted: a malformed override must not turn a
        // verification link into something that points nowhere, or somewhere else.
        return /^https?:\/\//i.test(String(override || '')) ? override.replace(/\/$/, '') : fallback;
    },
    /**
     * The whole link in a "verify your email" message. A site that serves its own page keeps it;
     * every other account lands on the central sign-in site, which confirms addresses for all
     * brands. Before this they were sent to the group apex, which has no such page.
     *   FRONTEND_URL_<BRAND>  moves a site's own page
     *   AUTH_PORTAL_URL       the central page, default https://auth.baalvion.com
     */
    verifyUrlFor(brand, token) {
        const trim = (u) => String(u || '').replace(/\/+$/, '');
        const query = `token=${token}`;
        const set = brand ? trim(process.env[`FRONTEND_URL_${String(brand).toUpperCase().replace(/[^A-Z0-9]/g, '_')}`]) : '';
        if (/^https?:\/\//i.test(set)) return `${set}/verify-email?${query}`;
        if (process.env.NODE_ENV !== 'production') return `${this.frontendUrlFor(brand)}/verify-email?${query}`;
        const own = {
            gti: 'https://trade.baalvion.com/verify-email',
            ai: 'https://ai.baalvion.com/verify-email',
            canwemarry: 'https://canwemarry.baalvion.com/verify-email',
            community: 'https://community.marketunderworld.com/auth/verify-email',
        };
        if (own[brand]) return `${own[brand]}?${query}`;
        const portal = trim(process.env.AUTH_PORTAL_URL || 'https://auth.baalvion.com');
        return `${portal}/verify-email?brand=${encodeURIComponent(brand || 'baalvion')}&${query}`;
    },
    /**
     * Where an invitation link points when the caller names no site. The group apex has no
     * accept-invite page, so every such link led to "page not found"; GTI serves one.
     *   INVITE_URL  overrides it
     */
    inviteBaseUrl() {
        const set = String(process.env.INVITE_URL || '').replace(/\/+$/, '');
        if (/^https?:\/\//i.test(set)) return set;
        if (process.env.NODE_ENV === 'production') return 'https://trade.baalvion.com';
        return process.env.FRONTEND_URL || 'http://localhost:8080';
    },
    /**
     * Where a password-reset link points. Only a site that really serves a reset page may be named
     * here; every other account lands on the central sign-in site, which has one for all brands.
     * Before this, accounts with no (or an unlisted) signup site were sent to the group apex,
     * which has no reset page, and the link led to "page not found".
     *   RESET_PAGE_BRANDS  brands with their own page, default: brand-connector, media-admin
     *   AUTH_PORTAL_URL    the central page, default https://auth.baalvion.com
     * @returns {{ base: string, path: string, param: string, brandParam: boolean }}
     */
    resetTargetFor(brand) {
        const own = (process.env.RESET_PAGE_BRANDS || 'brand-connector,media-admin').split(',').map((s) => s.trim()).filter(Boolean);
        const trim = (u) => String(u).replace(/\/+$/, '');
        if (brand === 'media-admin' && own.includes(brand)) {
            return { base: trim(process.env.FRONTEND_URL_MEDIA_ADMIN || 'https://admin.media.baalvion.com'), path: '/', param: 'reset_token', brandParam: false };
        }
        if (brand && own.includes(brand)) {
            return { base: this.frontendUrlFor(brand), path: '/reset-password', param: 'token', brandParam: false };
        }
        return { base: trim(process.env.AUTH_PORTAL_URL || 'https://auth.baalvion.com'), path: '/reset-password', param: 'token', brandParam: true };
    },
    corsOrigins: parseList(process.env.CORS_ORIGINS, ['http://localhost:3000', 'http://localhost:5173', 'http://localhost:8080']),

    refreshCookieName: process.env.REFRESH_COOKIE_NAME || 'baalvion_refresh',
    // Cross-subdomain SSO: set to '.baalvion.com' in production so the refresh cookie is shared by
    // every *.baalvion.com site (the shared auth.baalvion.com surface signs the user in once).
    // Empty (default) = host-only cookie, preserving single-host/local behaviour.
    refreshCookieDomain: process.env.REFRESH_COOKIE_DOMAIN || '',

    jwt: {
        // RS256 is the ONLY signing path (config/vault.js + utils/jwtRsa.js). These HS256
        // secrets are deprecated and unused; read them OPTIONALLY so a missing value can never
        // block startup. Do NOT reintroduce requireEnv() here — that crash-on-boot was the
        // landmine that blocked clean redeploys (Phase 0). Locked by test/unit/publicContract.test.js.
        accessSecret:      process.env.JWT_ACCESS_SECRET  || null,
        refreshSecret:     process.env.JWT_REFRESH_SECRET || null,
        accessExpiresIn:   process.env.JWT_ACCESS_EXPIRES_IN  || '15m',
        refreshExpiresIn:  process.env.JWT_REFRESH_EXPIRES_IN || '7d',
        // Staff accounts stay signed in until they sign out themselves; the lifetime is long, not unlimited, so a lost laptop is not a permanent key.
        adminRefreshExpiresIn: process.env.ADMIN_REFRESH_EXPIRES_IN || '365d',
        issuer:            process.env.JWT_ISSUER   || 'baalvion-auth',
        audience:          process.env.JWT_AUDIENCE || 'baalvion-platform',
    },

    db: {
        host:     process.env.DB_HOST     || 'localhost',
        port:     Number(process.env.DB_PORT || 5432),
        name:     process.env.DB_NAME     || 'baalvion_db',
        user:     process.env.DB_USER     || 'baalvion',
        password: process.env.DB_PASSWORD || '',
    },

    redis: {
        host:     process.env.REDIS_HOST     || '',       // empty = disabled
        port:     Number(process.env.REDIS_PORT || 6379),
        password: process.env.REDIS_PASSWORD || '',
        db:       Number(process.env.REDIS_DB   || 0),
    },

    security: {
        bcryptRounds:  Number(process.env.BCRYPT_ROUNDS       || 12),
        ipRateLimit:   Number(process.env.RATE_LIMIT_IP_MAX   || 20),
        emailRateLimit:Number(process.env.RATE_LIMIT_EMAIL_MAX || 10),
        // Phone-verification OTP policy.
        otp: {
            length:         Number(process.env.OTP_LENGTH           || 6),   // digits
            ttlSeconds:     Number(process.env.OTP_TTL_SECONDS       || 600), // 10 minutes
            maxAttempts:    Number(process.env.OTP_MAX_ATTEMPTS      || 5),   // verify tries per code
            resendCooldown: Number(process.env.OTP_RESEND_COOLDOWN_S || 60),  // min seconds between sends
        },
        // Passwordless email-OTP login policy. Kept SEPARATE from the phone `otp` block so the
        // public sign-in/sign-up experience enforces its own (stricter) rules without changing
        // the authenticated phone-verification flow.
        emailOtp: {
            length:              Number(process.env.OTP_LENGTH                  || 6),   // digits
            ttlSeconds:          Number(process.env.EMAIL_OTP_TTL_SECONDS       || 300), // 5 minutes (spec)
            maxAttempts:         Number(process.env.EMAIL_OTP_MAX_ATTEMPTS      || 5),   // verify tries per code
            resendCooldown:      Number(process.env.EMAIL_OTP_RESEND_COOLDOWN_S || 60),  // min seconds between sends
            maxResends:          Number(process.env.EMAIL_OTP_MAX_RESENDS       || 3),   // hard cap of code re-sends…
            resendWindowSeconds: Number(process.env.EMAIL_OTP_RESEND_WINDOW_S   || 900), // …counted over this window
        },
        // Bot/spam defence on the public OTP-request endpoint. Cloudflare Turnstile token is
        // verified server-side. ENFORCED whenever a secret is configured (always in prod); skipped
        // in local dev when unset so the flow stays runnable without a captcha.
        turnstile: {
            secretKey: process.env.TURNSTILE_SECRET_KEY || '',
            verifyUrl: process.env.TURNSTILE_VERIFY_URL || 'https://challenges.cloudflare.com/turnstile/v0/siteverify',
        },
        // Genuine-email gate: reject disposable/temp inboxes and require a deliverable domain
        // (MX, falling back to A/AAAA) before a code is ever sent.
        emailValidation: {
            rejectDisposable: (process.env.EMAIL_REJECT_DISPOSABLE || 'true') !== 'false',
            requireMx:        (process.env.EMAIL_REQUIRE_MX        || 'true') !== 'false',
            dnsTimeoutMs:     Number(process.env.EMAIL_DNS_TIMEOUT_MS || 4000),
        },
    },

    // ── Session enrichment (Phase 2 — absorbed from the retired session-service) ──
    // Computes geo / device / risk inline after a session is created. FAIL-SOFT:
    // enrichment errors are swallowed and NEVER block login. Toggle off via
    // SESSION_ENRICHMENT_ENABLED=false. Thresholds migrated from session-service.
    sessionEnrichment: {
        enabled:             (process.env.SESSION_ENRICHMENT_ENABLED || 'true') !== 'false',
        impossibleTravelKmh: Number(process.env.IMPOSSIBLE_TRAVEL_KMH || 900),
        highRiskScore:       Number(process.env.HIGH_RISK_SCORE       || 70),
    },

    email: {
        from: process.env.EMAIL_FROM  || 'noreply@baalvion.com',
        host: process.env.SMTP_HOST   || '',
        port: Number(process.env.SMTP_PORT || 587),
        user: process.env.SMTP_USER   || '',
        pass: process.env.SMTP_PASS   || '',
    },

    // ── SMS / phone OTP delivery (utils/sms.js) ──────────────────────────────────────
    // provider: 'twilio' | 'webhook' | '' (DEV console fallback — logs the code, never sends).
    sms: {
        provider:     process.env.SMS_PROVIDER     || '',
        webhookUrl:   process.env.SMS_WEBHOOK_URL  || '',
        webhookToken: process.env.SMS_WEBHOOK_TOKEN || '',
        twilio: {
            accountSid: process.env.TWILIO_ACCOUNT_SID || '',
            authToken:  process.env.TWILIO_AUTH_TOKEN  || '',
            from:       process.env.TWILIO_FROM        || '',
        },
    },

    eventBus: {
        stream: process.env.EVENT_BUS_STREAM || 'baalvion:events',
    },

    // Consumer social login (Google / Facebook / Discord). Credentials are resolved per-site
    // from the CMS vault first (admin panel), then these env vars. See service/oauthLogin.js +
    // service/oauthProviders.js. Amarisé talks to auth-service directly (no gateway).
    oauth: {
        // Public origin the provider redirects the BROWSER back to. Must serve the SPA AND
        // /auth-bff/* (which the SPA rewrites to auth-service /v1/auth/*). e.g. https://amarisemaisonavenue.com
        publicBaseUrl: process.env.OAUTH_PUBLIC_BASE_URL || process.env.FRONTEND_URL || 'http://localhost:8080',
        // Where the post-login redirect lands (the site). Usually == publicBaseUrl.
        appUrl: process.env.OAUTH_APP_URL || process.env.OAUTH_PUBLIC_BASE_URL || process.env.FRONTEND_URL || 'http://localhost:8080',
        // CMS website slug this auth-service instance serves (per-site cred lookup).
        siteSlug: process.env.AUTH_SITE_SLUG || process.env.CMS_WEBSITE_SLUG || '',
        cmsBaseUrl: process.env.CMS_BASE_URL || process.env.CMS_INTERNAL_URL || 'http://localhost:3011/api/v1',
        stateTtlMs: Number(process.env.OAUTH_STATE_TTL_MS || 10 * 60 * 1000),
        // Further sites that sign in through the auth-gateway, as exact origins, e.g.
        // https://ai.baalvion.com. A site not listed here cannot be returned to.
        gatewayAppOrigins: String(process.env.OAUTH_GATEWAY_APP_ORIGINS || '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean),
        // Sites with their OWN provider keys, as "origin=website-slug" pairs. Their keys come only
        // from that website's entry in the admin panel, and are never lent to another site.
        siteApps: new Map(String(process.env.OAUTH_SITE_APPS
            || 'https://proxy.baalvionstack.com=proxy-baalvionstack,https://research.baalvion.com=research')
            .split(',').map((pair) => pair.split('=').map((s) => s.trim().replace(/\/$/, '')))
            .filter(([origin, slug]) => origin && slug)),
        google: {
            clientId: process.env.GOOGLE_OAUTH_CLIENT_ID || '',
            clientSecret: process.env.GOOGLE_OAUTH_CLIENT_SECRET || '',
        },
        facebook: {
            clientId: process.env.FACEBOOK_OAUTH_CLIENT_ID || '',
            clientSecret: process.env.FACEBOOK_OAUTH_CLIENT_SECRET || '',
        },
        // Sign in with Apple. clientId is the Services ID; the "secret" is made from the .p8 key.
        // Normally these come from the admin panel per site; env is the shared fallback.
        apple: {
            clientId: process.env.APPLE_OAUTH_CLIENT_ID || '',
            teamId: process.env.APPLE_OAUTH_TEAM_ID || '',
            keyId: process.env.APPLE_OAUTH_KEY_ID || '',
            privateKey: process.env.APPLE_OAUTH_PRIVATE_KEY || '',
        },
        discord: {
            clientId: process.env.DISCORD_CLIENT_ID || '',
            clientSecret: process.env.DISCORD_CLIENT_SECRET || '',
        },
    },
};
