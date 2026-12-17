'use strict';
require('dotenv').config();
const path = require('path');
const { requireEnv } = require('@baalvion/auth-node');

const production = process.env.NODE_ENV === 'production';
const payoutKey = Buffer.from(requireEnv('CTM_PAYOUT_KEY'), 'base64');
if (payoutKey.length !== 32) throw new Error('CTM_PAYOUT_KEY must be 32 bytes, base64 encoded');

module.exports = {
  production,
  port: Number(process.env.PORT || 3120),
  host: process.env.HOST || '127.0.0.1',
  // In production two proxies sit in front (web server, then the website), so visitors are limited one by one.
  trustProxyHops: Number(process.env.TRUST_PROXY_HOPS || (production ? 2 : 1)),
  jwt: {
    publicKey: requireEnv('JWT_PUBLIC_KEY').replace(/\\n/g, '\n'),
    issuer: process.env.JWT_ISSUER || 'baalvion-auth',
    audience: process.env.JWT_AUDIENCE || 'baalvion-platform',
    jwksUri: process.env.JWKS_URI || undefined,
  },
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 5432),
    database: process.env.DB_NAME || 'baalvion_db',
    user: process.env.DB_USER || 'baalvion',
    password: process.env.DB_PASSWORD || '',
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : false,
  },
  payoutKey,
  siteUrl: (process.env.SITE_URL || 'http://localhost:3130').replace(/\/$/, ''),
  mediaDir: path.resolve(process.env.CTM_MEDIA_DIR || path.join(__dirname, '.local/media')),
  maxUploadBytes: Number(process.env.CTM_MAX_UPLOAD_BYTES || 200 * 1048576),
  ffmpeg: process.env.FFMPEG_PATH || 'ffmpeg',
  ffprobe: process.env.FFPROBE_PATH || 'ffprobe',
  fontFile: process.env.CTM_FONT_FILE || (process.platform === 'win32' ? 'C:/Windows/Fonts/arialbd.ttf' : '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'),
  // Arial and DejaVu have no Hindi letters, so Devanagari text uses its own font.
  devanagariFontFile: process.env.CTM_DEVANAGARI_FONT_FILE || (process.platform === 'win32' ? 'C:/Windows/Fonts/Nirmala.ttc' : '/usr/share/fonts/truetype/noto/NotoSansDevanagari-Bold.ttf'),
  creditsPerVersion: Number(process.env.CTM_CREDITS_PER_VERSION || 1),
  razorpay: {
    keyId: process.env.RAZORPAY_KEY_ID || '',
    keySecret: process.env.RAZORPAY_KEY_SECRET || '',
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
    // The provider addresses can only be changed outside production, for tests.
    apiBase: (!production && process.env.RAZORPAY_API_BASE) || 'https://api.razorpay.com/v1',
  },
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    privacy: process.env.CTM_YOUTUBE_PRIVACY || 'public',
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: (!production && process.env.GOOGLE_TOKEN_URL) || 'https://oauth2.googleapis.com/token',
    revokeUrl: (!production && process.env.GOOGLE_REVOKE_URL) || 'https://oauth2.googleapis.com/revoke',
    apiBase: (!production && process.env.GOOGLE_API_BASE) || 'https://www.googleapis.com',
  },
  meta: {
    appId: process.env.META_APP_ID || '',
    appSecret: process.env.META_APP_SECRET || '',
    // Login configuration for Instagram ("Unified login"): the id of a configuration made in the Meta dashboard.
    instagramConfigId: process.env.INSTAGRAM_CONFIG_ID || '',
    version: process.env.META_API_VERSION || 'v23.0',
    graphBase: (!production && process.env.META_GRAPH_BASE) || 'https://graph.facebook.com',
    dialogUrl: (!production && process.env.META_DIALOG_URL) || 'https://www.facebook.com',
  },
  // Instagram's own sign-in (no Facebook Page needed). Without these keys Instagram connects through Facebook.
  instagram: {
    appId: process.env.INSTAGRAM_APP_ID || '',
    appSecret: process.env.INSTAGRAM_APP_SECRET || '',
    dialogUrl: (!production && process.env.INSTAGRAM_DIALOG_URL) || 'https://www.instagram.com',
    tokenBase: (!production && process.env.INSTAGRAM_API_BASE) || 'https://api.instagram.com',
    graphBase: (!production && process.env.INSTAGRAM_API_BASE) || 'https://graph.instagram.com',
  },
  tiktok: {
    clientKey: process.env.TIKTOK_CLIENT_KEY || '',
    clientSecret: process.env.TIKTOK_CLIENT_SECRET || '',
    authUrl: 'https://www.tiktok.com/v2/auth/authorize/',
    apiBase: (!production && process.env.TIKTOK_API_BASE) || 'https://open.tiktokapis.com',
  },
  // Automatic posting: how many posts one account may get in 24 hours, and how many uploads run together.
  dailyPostsPerAccount: Number(process.env.CTM_DAILY_POSTS_PER_ACCOUNT || 2),
  publishConcurrency: Number(process.env.CTM_PUBLISH_CONCURRENCY || 3),
  viewSyncHours: Number(process.env.CTM_VIEW_SYNC_HOURS || 6),
  // Notices by email, through the company's central email package (its own provider settings apply).
  email: {
    on: process.env.CTM_EMAIL_SENDING === 'on',
    testUrl: (!production && process.env.CTM_EMAIL_TEST_URL) || '',
  },
  // Printed on tax invoices. Invoices stay off until name, address, GSTIN and rate are all set.
  company: {
    name: process.env.CTM_COMPANY_NAME || '',
    address: process.env.CTM_COMPANY_ADDRESS || '',
    gstin: process.env.CTM_COMPANY_GSTIN || '',
    sac: process.env.CTM_GST_SAC || '',
    gstPercent: Number(process.env.CTM_GST_PERCENT || 0),
  },
  // Tax held back from creator payouts. Off (0) until an accountant confirms the rate and limit.
  tds: {
    percent: Number(process.env.CTM_TDS_PERCENT || 0),
    noPanPercent: Number(process.env.CTM_TDS_NO_PAN_PERCENT || process.env.CTM_TDS_PERCENT || 0),
    thresholdPaise: Number(process.env.CTM_TDS_THRESHOLD_PAISE || 0),
  },
  // Sending creator payouts through RazorpayX. Off until the business account number is set.
  razorpayx: {
    keyId: process.env.RAZORPAYX_KEY_ID || process.env.RAZORPAY_KEY_ID || '',
    keySecret: process.env.RAZORPAYX_KEY_SECRET || process.env.RAZORPAY_KEY_SECRET || '',
    accountNumber: process.env.RAZORPAYX_ACCOUNT_NUMBER || '',
    webhookSecret: process.env.RAZORPAYX_WEBHOOK_SECRET || process.env.RAZORPAY_WEBHOOK_SECRET || '',
    apiBase: (!production && process.env.RAZORPAY_API_BASE) || 'https://api.razorpay.com/v1',
  },
  // Suggested opening lines. The key comes from the central vault, or ANTHROPIC_API_KEY.
  ai: {
    key: process.env.ANTHROPIC_API_KEY || '',
    model: process.env.CTM_AI_MODEL || 'claude-opus-5-5',
    baseUrl: (!production && process.env.CTM_AI_BASE_URL) || 'https://api.anthropic.com',
    dailyPerBrand: Number(process.env.CTM_AI_DAILY_PER_BRAND || 20),
    vaultUrl: (process.env.CMS_INTERNAL_URL || '').replace(/\/+$/, ''),
    vaultSecret: process.env.INTERNAL_SERVICE_SECRET || '',
  },
  // Video files of closed campaigns are deleted this many days after they ended. 0 keeps everything.
  mediaKeepDays: Number(process.env.CTM_MEDIA_KEEP_DAYS || 0),
  // Staff pages approve money, so they need two-factor sign-in (always in production).
  requireStaffMfa: process.env.CTM_REQUIRE_STAFF_MFA ? process.env.CTM_REQUIRE_STAFF_MFA === 'true' : production,
  authApiUrl: process.env.AUTH_API_URL || 'http://127.0.0.1:3101/v1/auth',
  // The fee Control The Market adds on top of a creator's fee in a direct offer, in percent. The brand pays it.
  offerAutoApproveDays: Math.max(1, Number(process.env.CTM_OFFER_AUTO_APPROVE_DAYS || 5)),
  offerFeeBps: Math.round(Number(process.env.CTM_OFFER_FEE_PERCENT || 15) * 100),
  // Affiliate program: share of a referred company's first monthly payment, and days it is held before it can be paid.
  affiliateBps: Math.round(Number(process.env.CTM_AFFILIATE_PERCENT || 25) * 100),
  affiliateHoldDays: Math.max(0, Number(process.env.CTM_AFFILIATE_HOLD_DAYS || 14)),
  // Creator referrals: the inviter earns a share of what the invited creator earns for a set time. 0 switches it off.
  referralBps: Math.round(Math.min(100, Math.max(0, Number(process.env.CTM_REFERRAL_PERCENT ?? 25))) * 100),
  // Paying for twelve months at once costs this much less than twelve single months.
  yearlyDiscountPercent: Math.min(60, Math.max(0, Number(process.env.CTM_YEARLY_DISCOUNT_PERCENT ?? 20))),
  referralWindowDays: Math.max(1, Number(process.env.CTM_REFERRAL_WINDOW_DAYS || 30)),
  referralHoldDays: Math.max(0, Number(process.env.CTM_REFERRAL_HOLD_DAYS || 14)),
  referralMaxPerCreator: Math.max(1, Number(process.env.CTM_REFERRAL_MAX || 25)),
  // Smallest balance that can be paid out, across all of a creator's campaigns. Rs 1,000 (owner, 2026-12-14).
  minPayoutPaise: Number(process.env.CTM_MIN_PAYOUT_PAISE || 100_000),
  termsVersion: process.env.CTM_TERMS_VERSION || '2026-12-14',
  requireVerifiedEmail: process.env.CTM_REQUIRE_VERIFIED_EMAIL
    ? process.env.CTM_REQUIRE_VERIFIED_EMAIL === 'true'
    : production,
};
