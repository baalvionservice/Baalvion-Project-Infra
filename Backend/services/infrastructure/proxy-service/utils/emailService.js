'use strict';
const { getEmailHub } = require('@baalvion/email');

// proxy-service mail (team invitations, email-OTP login) goes through the central email hub
// (@baalvion/email): shared design, verified senders, provider chain, durable log, de-duplication
// and retries. Dev: set SMTP_HOST/SMTP_PORT (e.g. Mailpit) to see mail.
const hub = () => getEmailHub({ source: 'proxy-service', logger: console });
const BRAND = process.env.OTP_EMAIL_BRAND || 'Baalvion NetStack';
const safe = (v) => String(v).replace(/[\r\n]+/g, ' ');

const sendInvitationEmail = async ({ toEmail, toName, inviterName, orgName, role, inviteUrl, idempotencyKey }) => {
  void toName;
  const res = await hub().send({
    template: 'teamInvitation', to: toEmail, idempotencyKey, source: 'proxy-service',
    data: { orgName, role, inviterName, inviteUrl, productName: BRAND, expiresDays: 7 },
  });
  console.log(`[Email] Invitation to ${safe(toEmail)} (${res.status})`);
  return { messageId: res.messageId || null, previewUrl: null, status: res.status };
};

/**
 * Whether a real mail provider is configured. Email-OTP login — where delivery IS the auth —
 * must check this and fail loudly in production rather than pretending a code was sent.
 */
const isMailerConfigured = () => hub().isConfigured();

const sendOtpEmail = async ({ toEmail, code, expiresInMinutes }) => {
  const res = await hub().sendOTP({ to: toEmail, code, expiresMinutes: expiresInMinutes, source: 'proxy-service' });
  console.log(`[Email] OTP login code to ${safe(toEmail)} (${res.status})`);
  if (['failed', 'error', 'invalid-recipient'].includes(res.status)) throw new Error(res.error || `OTP email ${res.status}`);
  return { messageId: res.messageId || null, previewUrl: null, status: res.status };
};

module.exports = { sendInvitationEmail, sendOtpEmail, isMailerConfigured };
