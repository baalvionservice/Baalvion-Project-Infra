'use strict';
/**
 * Designed account emails for products with their own look. A brand not listed here gets null,
 * and the caller keeps its existing message.
 *
 * Nothing a visitor typed goes into these emails (not even their name): anyone can sign up with
 * someone else's address, so typed text would be a way to send that person a message.
 */

const BRANDS = {
    ctm: {
        name: 'Control The Market',
        wordmark: 'Control<span style="color:#0b7a55;">The</span>Market',
        powered: 'Powered by Baalvion',
        tagline: 'One platform. Every creator. Global reach.',
        accent: '#0b7a55',
        support: 'support@baalvion.com',
    },
};

const MESSAGES = {
    verify: (name) => ({
        subject: `Confirm your email for ${name}`,
        heading: 'Confirm your email',
        intro: `Welcome to ${name}. Press the button below to confirm this email address and finish setting up your account.`,
        button: 'Confirm my email',
        expiry: 'This link works for 24 hours.',
        ignore: 'If you did not create an account, you can ignore this email. Nothing will happen.',
    }),
    reset: (name) => ({
        subject: `Reset your ${name} password`,
        heading: 'Reset your password',
        intro: `We received a request to set a new password for your ${name} account.`,
        button: 'Choose a new password',
        expiry: 'This link works for 1 hour and can be used once.',
        ignore: 'If you did not ask for this, you can ignore this email. Your password stays the same.',
    }),
};

const escapeHtml = (value) => String(value).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function brandEmail(brand, kind, url) {
    const b = Object.prototype.hasOwnProperty.call(BRANDS, brand) ? BRANDS[brand] : null;
    if (!b) return null;
    const m = MESSAGES[kind](b.name);
    const link = escapeHtml(url);
    const font = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
    const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${m.subject}</title></head>
<body style="margin:0;padding:0;background:#f4f5f7;font-family:${font};">
<div style="display:none;max-height:0;overflow:hidden;">${m.intro}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f7;">
<tr><td align="center" style="padding:32px 16px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e6e8eb;border-radius:14px;">
    <tr><td style="padding:24px 32px;border-bottom:1px solid #eef0f2;">
      <div style="font-size:20px;font-weight:800;letter-spacing:-0.02em;color:#101418;">${b.wordmark}</div>
      <div style="font-size:12px;color:#667085;padding-top:2px;">${b.powered}</div>
    </td></tr>
    <tr><td style="padding:32px;">
      <h1 style="margin:0 0 12px;font-size:24px;line-height:1.3;color:#101418;">${m.heading}</h1>
      <p style="margin:0 0 24px;font-size:15px;line-height:1.65;color:#475467;">${m.intro}</p>
      <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:999px;background:${b.accent};">
        <a href="${link}" style="display:inline-block;padding:14px 30px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;">${m.button}</a>
      </td></tr></table>
      <p style="margin:20px 0 0;font-size:13px;color:#667085;">${m.expiry}</p>
      <p style="margin:24px 0 0;padding-top:20px;border-top:1px solid #eef0f2;font-size:13px;line-height:1.6;color:#667085;">
        Button not working? Copy this address into your browser:<br>
        <a href="${link}" style="color:${b.accent};word-break:break-all;">${link}</a>
      </p>
      <p style="margin:16px 0 0;font-size:13px;line-height:1.6;color:#667085;">${m.ignore}</p>
    </td></tr>
  </table>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
    <tr><td align="center" style="padding:20px 24px;font-size:12px;line-height:1.7;color:#98a2b3;">
      ${b.tagline}<br>
      Questions? Write to <a href="mailto:${b.support}" style="color:#667085;">${b.support}</a><br>
      Baalvion Industries Private Limited, Odisha, India
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
    const text = `${m.heading}\n\n${m.intro}\n\n${m.button}: ${url}\n\n${m.expiry}\n${m.ignore}\n\n${b.name}, ${b.powered}\nQuestions? ${b.support}`;
    return { subject: m.subject, html, text };
}

module.exports = { brandEmail };
