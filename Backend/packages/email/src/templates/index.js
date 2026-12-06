'use strict';

/**
 * Reusable, responsive, dark-mode-aware email templates.
 *
 * Each template is a pure function: (data, ctx) => { subject, html, text }.
 *  - `ctx` carries shared values injected by EmailService (appUrl, supportEmail).
 *  - Every interpolated value is HTML-escaped via `e()` to prevent injection.
 *  - A plain-text alternative is generated for each (improves deliverability + a11y).
 *
 * `category` declares which sender bucket the template belongs to so the EmailService
 * can pick the correct verified From address automatically.
 */

const { baseLayout, premiumLayout, escapeHtml: e } = require('./base');
const { htmlToText } = require('../text');

const btn = (href, label, danger = false) =>
    `<a href="${e(href)}" class="btn${danger ? ' btn-danger' : ''}" style="display:inline-block;background:${danger ? '#dc2626' : '#09090b'};color:#ffffff;text-decoration:none;padding:13px 30px;border-radius:8px;font-size:15px;font-weight:600;margin:18px 0;">${e(label)}</a>`;

const kv = (label, value) =>
    `<p class="kv" style="font-size:13px;margin:5px 0;"><strong>${e(label)}:</strong> ${e(value)}</p>`;

/** Format a date defensively (accepts Date | ISO string | epoch). */
const fmtDate = (d) => {
    if (!d) return '';
    const date = d instanceof Date ? d : new Date(d);
    if (Number.isNaN(date.getTime())) return String(d);
    return date.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }) + ' UTC';
};


// ── Premium (invitation / access) building blocks ────────────────────────────
const SERIF = "Georgia,'Times New Roman',Times,serif";
const pEyebrow = (t) => `<div style="font-size:11px;letter-spacing:0.28em;text-transform:uppercase;color:#8b8b93;margin:0 0 14px;">${e(t)}</div>`;
const pTitle = (t) => `<h1 class="p-title" style="font-family:${SERIF};font-size:32px;line-height:1.2;font-weight:400;color:#09090b;margin:0 0 22px;">${e(t)}</h1>`;
const pText = (html) => `<p class="p-text" style="font-size:15px;line-height:1.75;color:#52525b;margin:0 0 18px;">${html}</p>`;
const pRule = () => `<hr class="p-rule" style="border:none;border-top:1px solid #e6e3dd;margin:32px 0;" />`;
const pButton = (href, label) => `<div style="margin:28px 0 8px;"><a href="${e(href)}" class="p-btn" style="display:inline-block;background:#09090b;color:#ffffff;text-decoration:none;padding:15px 38px;border-radius:2px;font-size:13px;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;">${e(label)}</a></div>`;
const pDetail = (rows) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="p-detail" style="background:#f7f6f3;border:1px solid #e6e3dd;margin:26px 0;"><tbody>${rows
    .filter(([, v]) => v)
    .map(([k, v], i, a) => `<tr><td class="p-row" style="padding:14px 20px;width:34%;font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#8b8b93;${i < a.length - 1 ? 'border-bottom:1px solid #e6e3dd;' : ''}">${e(k)}</td><td class="p-row p-strong" style="padding:14px 20px;font-size:15px;color:#09090b;${i < a.length - 1 ? 'border-bottom:1px solid #e6e3dd;' : ''}">${v}</td></tr>`)
    .join('')}</tbody></table>`;
const pNote = (note) => note
    ? `<div style="border-left:2px solid #09090b;padding:4px 0 4px 18px;margin:26px 0;"><p class="p-text" style="font-family:${SERIF};font-style:italic;font-size:16px;line-height:1.7;color:#3f3f46;margin:0;">&ldquo;${e(note).replace(/\n/g, '<br />')}&rdquo;</p></div>`
    : '';
const pSteps = (steps) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 0;"><tbody>${steps
    .map((t, i) => `<tr><td style="vertical-align:top;width:34px;padding:7px 0;font-family:${SERIF};font-size:18px;color:#8b8b93;">${i + 1}</td><td class="p-text" style="padding:9px 0;font-size:14px;line-height:1.65;color:#52525b;">${e(t)}</td></tr>`)
    .join('')}</tbody></table>`;

// ── Templates ─────────────────────────────────────────────────────────────────

const TEMPLATES = {
    // 1. One-time passcode (login / verification code)
    otp: {
        category: 'auth',
        render: (d, ctx) => ({
            subject: `${d.code} is your Baalvion verification code`,
            preview: 'Your one-time verification code',
            text: `Your Baalvion verification code is ${d.code}. It expires in ${d.expiresMinutes || 5} minutes. If you did not request this, ignore this email.`,
            body: `
<h1 class="h1">Your verification code</h1>
<p class="text">Use the code below to ${e(d.purpose || 'continue signing in')}. It expires in <strong>${e(d.expiresMinutes || 5)} minutes</strong>.</p>
<div class="code-box">${e(d.code)}</div>
<p class="muted">For your security, never share this code with anyone — Baalvion staff will never ask for it.</p>`,
        }),
    },

    // 2. Email verification (link)
    emailVerification: {
        category: 'auth',
        render: (d, ctx) => ({
            subject: 'Verify your Baalvion email address',
            preview: 'Confirm your email to continue',
            text: `Verify your email (${d.email || ''}): ${d.verifyUrl}\nThis link expires in 24 hours.`,
            body: `
<h1 class="h1">Verify your email address</h1>
<p class="text">Confirm <strong>${e(d.email || 'your email')}</strong> to activate your Baalvion account.</p>
${btn(d.verifyUrl, 'Verify Email Address')}
<p class="muted">Or paste this link into your browser:<br /><a href="${e(d.verifyUrl)}" style="color:#6b7280;word-break:break-all">${e(d.verifyUrl)}</a></p>
<p class="muted">This link expires in 24 hours. If you didn't create an account, you can safely ignore this email.</p>`,
        }),
    },

    // 3. Welcome
    welcome: {
        category: 'auth',
        render: (d, ctx) => ({
            subject: `Welcome to Baalvion${d.name ? `, ${d.name}` : ''}!`,
            preview: 'Your account is ready',
            text: `Welcome to Baalvion${d.name ? `, ${d.name}` : ''}! Get started: ${d.ctaUrl || ctx.appUrl}`,
            body: `
<h1 class="h1">Welcome to Baalvion${d.name ? `, ${e(d.name)}` : ''}!</h1>
<p class="text">Your account is ready. You now have access to the Baalvion platform — manage your profile, security, and everything in one place.</p>
${btn(d.ctaUrl || ctx.appUrl, 'Get Started')}
<p class="muted">Need a hand? Reach us any time at <a href="mailto:${e(ctx.supportEmail)}" style="color:#6b7280">${e(ctx.supportEmail)}</a>.</p>`,
        }),
    },

    // 4. Password reset. Premium shell; brandName lets a site's own name lead the message.
    passwordReset: {
        category: 'auth',
        render: (d) => {
            const mins = Number(d.expiresMinutes) || 60;
            const account = d.brandName || 'Baalvion';
            const when = d.requestedAt ? fmtDate(d.requestedAt) : '';
            return {
                layout: 'premium',
                subject: `Reset your ${account} password`,
                preview: `Choose a new password. This secure link works once and expires in ${mins} minutes.`,
                footerNote: 'You received this because a password reset was requested for your account. If that was not you, no action is needed.',
                text: `Reset your ${account} password\n\nWe received a request to reset the password for your account${d.email ? ` (${d.email})` : ''}.\nChoose a new password: ${d.resetUrl}\n\nThis secure link works once and expires in ${mins} minutes.\n${when ? `Requested: ${when}\n` : ''}${d.ipAddress ? `From IP address: ${d.ipAddress}\n` : ''}\nIf you did not request this, you can ignore this email. Your password has not been changed.`,
                body:
                    pEyebrow(`${account} · Account security`) +
                    pTitle('Reset your password.') +
                    pText(`We received a request to reset the password for your ${e(account)} account. Choose a new one below &mdash; it takes less than a minute.`) +
                    pButton(d.resetUrl, 'Choose a new password') +
                    pText(`<span style="font-size:13px;color:#8b8b93;">This secure link works once and expires in ${e(mins)} minutes.</span>`) +
                    pDetail([
                        ['Account', e(d.email || '')],
                        ['Requested', e(when)],
                        ['From IP address', e(d.ipAddress || '')],
                    ]) +
                    pRule() +
                    pEyebrow('Did not request this?') +
                    pText('You can safely ignore this email. Your password has not been changed and your account remains secure. If you keep receiving these, reply to this email and our security team will look into it.') +
                    pRule() +
                    pText(`<span style="font-size:12px;color:#8b8b93;">Button not working? Paste this link into your browser:<br /><a href="${e(d.resetUrl)}" style="color:#6b6b73;word-break:break-all;">${e(d.resetUrl)}</a></span>`),
            };
        },
    },

    // 5. Login alert (informational new sign-in)
    loginAlert: {
        category: 'security',
        render: (d, ctx) => ({
            subject: 'New sign-in to your Baalvion account',
            preview: `New sign-in${d.location ? ` from ${d.location}` : ''}`,
            text: `New sign-in to your Baalvion account.\nTime: ${fmtDate(d.time)}\nLocation: ${d.location || 'Unknown'}\nDevice: ${d.device || 'Unknown'}\nIP: ${d.ip || 'Unknown'}\nIf this wasn't you: ${d.secureUrl || ctx.appUrl}`,
            body: `
<h1 class="h1">New sign-in detected</h1>
<p class="text">We noticed a new sign-in to your account. If this was you, no action is needed.</p>
<div class="panel" style="background:#f4f5f7;border-radius:10px;padding:20px;margin:16px 0;">
  ${kv('Time', fmtDate(d.time))}
  ${kv('Location', d.location || 'Unknown')}
  ${kv('Device', d.device || 'Unknown')}
  ${kv('IP address', d.ip || 'Unknown')}
</div>
<div class="alert-box" style="border-left:4px solid #ef4444;background:#fef2f2;padding:16px 20px;border-radius:0 8px 8px 0;margin:16px 0;color:#7f1d1d;">
  Don't recognise this? <a href="${e(d.secureUrl || ctx.appUrl)}" style="color:#991b1b;font-weight:600">Secure your account immediately</a>.
</div>`,
        }),
    },

    // 6. Security alert (high-risk / suspicious)
    securityAlert: {
        category: 'security',
        render: (d, ctx) => ({
            subject: '[Security] Unusual activity on your Baalvion account',
            preview: 'Unusual activity detected on your account',
            text: `Security alert: ${d.reason || 'Unusual activity was detected on your account.'}\nTime: ${fmtDate(d.time)}\nIP: ${d.ip || 'Unknown'}\nLocation: ${d.location || 'Unknown'}\nSecure your account: ${d.secureUrl || ctx.appUrl}`,
            body: `
<h1 class="h1" style="color:#dc2626">Security alert</h1>
<p class="text">We detected activity that looks unusual for your account and flagged it for your review.</p>
<div class="alert-box" style="border-left:4px solid #ef4444;background:#fef2f2;padding:16px 20px;border-radius:0 8px 8px 0;margin:16px 0;color:#7f1d1d;">
  <strong>What happened:</strong> ${e(d.reason || 'A high-risk sign-in or change was detected.')}
</div>
<div class="panel" style="background:#f4f5f7;border-radius:10px;padding:20px;margin:16px 0;">
  ${kv('Time', fmtDate(d.time))}
  ${kv('IP address', d.ip || 'Unknown')}
  ${kv('Location', d.location || 'Unknown')}
  ${d.riskScore != null ? kv('Risk score', `${d.riskScore}/100`) : ''}
</div>
${btn(d.secureUrl || ctx.appUrl, 'Secure My Account', true)}
<p class="muted">If you recognise this activity, no action is needed.</p>`,
        }),
    },

    // 7. Order confirmation
    orderConfirmation: {
        category: 'notifications',
        render: (d, ctx) => {
            const items = Array.isArray(d.items) ? d.items : [];
            const rows = items.map((it) => `
    <tr>
      <td class="ln-td" style="padding:11px 0;font-size:14px;border-bottom:1px solid #f4f4f5;">${e(it.name)}</td>
      <td class="ln-td" align="center" style="padding:11px 0;font-size:14px;border-bottom:1px solid #f4f4f5;">${e(it.quantity)}</td>
      <td class="ln-td" align="right" style="padding:11px 0;font-size:14px;border-bottom:1px solid #f4f4f5;">${e(it.total)} ${e(d.currency || '')}</td>
    </tr>`).join('');
            return {
                subject: `Order confirmed: ${d.orderNumber}`,
                preview: `We received your order ${d.orderNumber}`,
                text: `Thank you${d.name ? `, ${d.name}` : ''}! Order ${d.orderNumber} confirmed. Total: ${d.total} ${d.currency || ''}. View: ${d.orderUrl || ctx.appUrl}`,
                body: `
<h1 class="h1">Thank you${d.name ? `, ${e(d.name)}` : ''}!</h1>
<p class="text">We've received your order <strong>${e(d.orderNumber)}</strong> and it's now being processed.</p>
<table class="ln-table" role="presentation" width="100%" style="width:100%;border-collapse:collapse;margin:16px 0;">
  <thead><tr>
    <th class="ln-th" style="padding:8px 0;font-size:11px;color:#a1a1aa;border-bottom:1px solid #e4e4e7;text-transform:uppercase;letter-spacing:0.6px;text-align:left;">Item</th>
    <th class="ln-th" align="center" style="padding:8px 0;font-size:11px;color:#a1a1aa;border-bottom:1px solid #e4e4e7;text-transform:uppercase;letter-spacing:0.6px;">Qty</th>
    <th class="ln-th" align="right" style="padding:8px 0;font-size:11px;color:#a1a1aa;border-bottom:1px solid #e4e4e7;text-transform:uppercase;letter-spacing:0.6px;">Total</th>
  </tr></thead>
  <tbody>${rows}</tbody>
  <tfoot><tr>
    <td colspan="2" align="right" class="ln-total" style="padding:14px 0 0;font-size:16px;font-weight:700;">Total</td>
    <td align="right" class="ln-total" style="padding:14px 0 0;font-size:16px;font-weight:700;">${e(d.total)} ${e(d.currency || '')}</td>
  </tr></tfoot>
</table>
${btn(d.orderUrl || ctx.appUrl, 'View Your Order')}`,
            };
        },
    },

    // 8. Invoice
    invoice: {
        category: 'billing',
        render: (d, ctx) => {
            const items = Array.isArray(d.items) ? d.items : [];
            const rows = items.map((it) => `
    <tr>
      <td class="ln-td" style="padding:11px 0;font-size:14px;border-bottom:1px solid #f4f4f5;">${e(it.description || it.name)}</td>
      <td class="ln-td" align="right" style="padding:11px 0;font-size:14px;border-bottom:1px solid #f4f4f5;">${e(it.amount)} ${e(d.currency || '')}</td>
    </tr>`).join('');
            return {
                subject: `Invoice ${d.invoiceNumber} from Baalvion`,
                preview: `Invoice ${d.invoiceNumber} — ${d.total} ${d.currency || ''}`,
                text: `Invoice ${d.invoiceNumber}\nIssued: ${fmtDate(d.issuedAt)}\nDue: ${fmtDate(d.dueAt)}\nTotal: ${d.total} ${d.currency || ''}\nView/pay: ${d.invoiceUrl || ctx.appUrl}`,
                body: `
<h1 class="h1">Invoice ${e(d.invoiceNumber)}</h1>
<p class="text">${d.name ? `Hi ${e(d.name)}, h` : 'H'}ere is your invoice from Baalvion.</p>
<div class="panel" style="background:#f4f5f7;border-radius:10px;padding:20px;margin:16px 0;">
  ${kv('Invoice number', d.invoiceNumber)}
  ${d.issuedAt ? kv('Issued', fmtDate(d.issuedAt)) : ''}
  ${d.dueAt ? kv('Due', fmtDate(d.dueAt)) : ''}
  ${d.status ? kv('Status', d.status) : ''}
</div>
<table class="ln-table" role="presentation" width="100%" style="width:100%;border-collapse:collapse;margin:16px 0;">
  <thead><tr>
    <th class="ln-th" style="padding:8px 0;font-size:11px;color:#a1a1aa;border-bottom:1px solid #e4e4e7;text-transform:uppercase;letter-spacing:0.6px;text-align:left;">Description</th>
    <th class="ln-th" align="right" style="padding:8px 0;font-size:11px;color:#a1a1aa;border-bottom:1px solid #e4e4e7;text-transform:uppercase;letter-spacing:0.6px;">Amount</th>
  </tr></thead>
  <tbody>${rows}</tbody>
  <tfoot><tr>
    <td align="right" class="ln-total" style="padding:14px 0 0;font-size:16px;font-weight:700;">Total</td>
    <td align="right" class="ln-total" style="padding:14px 0 0;font-size:16px;font-weight:700;">${e(d.total)} ${e(d.currency || '')}</td>
  </tr></tfoot>
</table>
${d.invoiceUrl ? btn(d.invoiceUrl, 'View & Pay Invoice') : ''}
<p class="muted">Questions about this invoice? Contact <a href="mailto:${e(ctx.billingEmail)}" style="color:#6b7280">${e(ctx.billingEmail)}</a>.</p>`,
            };
        },
    },

    // 9. Support reply
    supportReply: {
        category: 'support',
        render: (d, ctx) => ({
            subject: d.ticketId ? `Re: [#${d.ticketId}] ${d.subject || 'Your support request'}` : `Re: ${d.subject || 'Your support request'}`,
            preview: 'A reply from the Baalvion support team',
            text: `${d.agentName || 'Baalvion Support'} replied${d.ticketId ? ` to ticket #${d.ticketId}` : ''}:\n\n${(d.message || '').replace(/<[^>]+>/g, '')}\n\n${d.ticketUrl ? `View the conversation: ${d.ticketUrl}` : ''}`,
            body: `
<h1 class="h1">${d.ticketId ? `Re: ticket #${e(d.ticketId)}` : 'A reply from support'}</h1>
<p class="text">${e(d.agentName || 'The Baalvion support team')} replied to your request:</p>
<div class="panel" style="background:#f4f5f7;border-radius:10px;padding:20px;margin:16px 0;">
  <div class="text" style="margin:0;">${d.messageHtml || e(d.message || '').replace(/\n/g, '<br />')}</div>
</div>
${d.ticketUrl ? btn(d.ticketUrl, 'View Conversation') : ''}
<p class="muted">Reply to this email to continue the conversation${d.ticketId ? ` (ticket #${e(d.ticketId)})` : ''}.</p>`,
        }),
    },

    // 10. Newsletter (the ONLY marketing template — gets a List-Unsubscribe header)
    newsletter: {
        category: 'notifications',
        marketing: true,
        render: (d, ctx) => ({
            subject: d.subject || 'Baalvion Newsletter',
            preview: d.preview || d.subject || 'News and updates from Baalvion',
            text: `${d.title || 'Baalvion Newsletter'}\n\n${(d.bodyText || (d.bodyHtml || '').replace(/<[^>]+>/g, ''))}\n\nUnsubscribe: ${d.unsubscribeUrl || ''}`,
            footerNote: d.unsubscribeUrl
                ? `You're receiving this newsletter because you subscribed at Baalvion. <a href="${e(d.unsubscribeUrl)}" style="color:#71717a">Unsubscribe</a>.`
                : '',
            body: `
${d.title ? `<h1 class="h1">${e(d.title)}</h1>` : ''}
<div class="text" style="margin:0 0 16px;">${d.bodyHtml || e(d.bodyText || '').replace(/\n/g, '<br />')}</div>
${d.ctaUrl ? btn(d.ctaUrl, d.ctaLabel || 'Read More') : ''}`,
        }),
    },
    // 11. Contributor / member invitation (cms-service: invite someone without an account)
    contributorInvitation: {
        category: 'notifications',
        render: (d) => {
            const pub = d.publication || 'a Baalvion publication';
            const who = d.inviterName || 'The Baalvion team';
            return {
                layout: 'premium',
                subject: `${who} has invited you to ${pub}`,
                preview: `Your seat at ${pub} is reserved. Accept within ${d.expiresHours || 72} hours.`,
                footerNote: 'This invitation was sent to you by name. Please do not forward it &mdash; the link is personal to you.',
                text: `${who} has invited you to ${pub} as ${d.roleName || 'a contributor'}.\n${d.roleDescription ? `\n${d.roleDescription}\n` : ''}${d.personalNote ? `\n"${d.personalNote}"\n` : ''}\nAccept your invitation: ${d.acceptUrl}\n\nThe link is personal to you and expires in ${d.expiresHours || 72} hours. If you were not expecting this, you can safely ignore this email.\n\nBaalvion`,
                body:
                    pEyebrow('Invitation') +
                    pTitle(`You have been invited to ${d.publication || 'Baalvion'}.`) +
                    pText(`${e(who)} has reserved a seat for you on <strong class="p-strong" style="color:#09090b;">${e(pub)}</strong>. Accept below to create your account and begin.`) +
                    pDetail([
                        ['Publication', e(d.publication || '')],
                        ['Your role', e(d.roleName || '')],
                        ['Invited by', e(d.inviterName || '')],
                        ['Invited as', e(d.email || '')],
                    ]) +
                    (d.roleDescription ? pText(e(d.roleDescription)) : '') +
                    pNote(d.personalNote) +
                    pButton(d.acceptUrl, 'Accept invitation') +
                    pText(`<span style="font-size:13px;color:#8b8b93;">This invitation expires in ${e(d.expiresHours || 72)} hours.</span>`) +
                    pRule() +
                    pEyebrow('What happens next') +
                    pSteps(['Accept the invitation and set up your secure sign-in.', 'You land directly on your workspace for this publication.', 'You see only the sites you have been assigned &mdash; nothing else.'].map((t) => t.replace(/&mdash;/g, '—'))) +
                    pRule() +
                    pText(`<span style="font-size:12px;color:#8b8b93;">Button not working? Paste this link into your browser:<br /><a href="${e(d.acceptUrl)}" style="color:#6b6b73;word-break:break-all;">${e(d.acceptUrl)}</a></span>`),
            };
        },
    },
    // 12. Access granted (cms-service: an EXISTING account was given access to one or more sites)
    siteAccessGranted: {
        category: 'notifications',
        render: (d) => {
            const sites = Array.isArray(d.sites) && d.sites.length ? d.sites : [{ name: d.publication || 'a Baalvion site', url: d.openUrl }];
            const many = sites.length > 1;
            const first = sites[0];
            const who = d.inviterName || 'A Baalvion administrator';
            const names = sites.map((s) => s.name).join(', ');
            return {
                layout: 'premium',
                subject: many ? `You now have access to ${sites.length} Baalvion sites` : `You now have access to ${first.name}`,
                preview: `${who} gave you ${d.roleName || 'access'} on ${names}. Sign in to start.`,
                footerNote: 'You are receiving this because an administrator changed your access. If this was unexpected, contact your administrator.',
                text: `${who} gave you ${d.roleName || 'access'} on ${names}.\n${d.roleDescription ? `\n${d.roleDescription}\n` : ''}${d.personalNote ? `\n"${d.personalNote}"\n` : ''}\n${sites.map((s) => `${s.name}: ${s.url}`).join('\n')}\n\nSign in with your existing Baalvion account. You will only see the sites you are assigned.\n\nBaalvion`,
                body:
                    pEyebrow('Access granted') +
                    pTitle(many ? `You now have access to ${sites.length} sites.` : `You now have access to ${first.name}.`) +
                    pText(`${e(who)} has added you as <strong class="p-strong" style="color:#09090b;">${e(d.roleName || 'a member')}</strong>. Sign in with your existing account &mdash; there is nothing to set up.`.replace(/&mdash;/g, '—')) +
                    pDetail([
                        [many ? 'Sites' : 'Site', sites.map((s) => `<a href="${e(s.url)}" style="color:#09090b;">${e(s.name)}</a>`).join('<br />')],
                        ['Your role', e(d.roleName || '')],
                        ['Granted by', e(d.inviterName || '')],
                        ['Expires', d.expiresAt ? e(fmtDate(d.expiresAt)) : ''],
                    ]) +
                    (d.roleDescription ? pText(e(d.roleDescription)) : '') +
                    pNote(d.personalNote) +
                    pButton(first.url, many ? 'Open my workspace' : `Open ${first.name}`) +
                    pRule() +
                    pText(`<span style="font-size:12px;color:#8b8b93;">You will only see the sites you are assigned. Need access to another one? Use <strong>Access requests</strong> inside the admin console.</span>`),
            };
        },
    },
};

/**
 * Render a named template to { subject, html, text, category }.
 * @param {string} name
 * @param {Record<string, any>} data
 * @param {{ appUrl: string, supportEmail: string, billingEmail: string }} ctx
 */
function render(name, data = {}, ctx) {
    const tmpl = TEMPLATES[name];
    if (!tmpl) throw new Error(`Unknown email template: "${name}"`);
    const r = tmpl.render(data, ctx);
    const layoutFn = r.layout === 'premium' ? premiumLayout : baseLayout;
    const html = layoutFn({
        content: r.body,
        preview: r.preview,
        appUrl: ctx.appUrl,
        footerNote: r.footerNote || '',
    });
    return { subject: r.subject, html, text: r.text || '', category: tmpl.category };
}


// ── Module templates (payments, subscriptions, credits, AI, generic) ─────────
// One builder keeps every module email on the same premium design. Add a template by adding a spec.
const money = (amount, currency) => (amount === undefined || amount === null || amount === '' ? '' : `${amount} ${currency || ''}`.trim());
function moduleTemplate({ category, eyebrow, title, subject, intro, rows, cta, note, footer }) {
    return {
        category,
        render: (d) => {
            const T = (v) => (typeof v === 'function' ? v(d) : v);
            const detail = (T(rows) || []).filter(([, v]) => v);
            const ctaUrl = T(cta && cta.url);
            const intr = T(intro);
            return {
                layout: 'premium',
                subject: T(subject),
                preview: htmlToText(intr).replace(/s+/g, ' ').trim().slice(0, 140),
                footerNote: T(footer) || 'You are receiving this because of activity on your Baalvion account.',
                text: `${T(title)}\n\n${intr.replace(/<[^>]+>/g, '')}\n${detail.map(([k, v]) => `${k}: ${String(v).replace(/<[^>]+>/g, '')}`).join('\n')}${ctaUrl ? `\n\n${cta.label}: ${ctaUrl}` : ''}${T(note) ? `\n\n${T(note)}` : ''}\n\nBaalvion`,
                body:
                    pEyebrow(T(eyebrow)) + pTitle(T(title)) + pText(intr) +
                    (detail.length ? pDetail(detail.map(([k, v]) => [k, e(v)])) : '') +
                    (ctaUrl ? pButton(ctaUrl, cta.label) : '') +
                    (T(note) ? pRule() + pText(`<span style="font-size:13px;color:#8b8b93;">${e(T(note))}</span>`) : ''),
            };
        },
    };
}
Object.assign(TEMPLATES, {
    paymentReceipt: moduleTemplate({
        category: 'billing', eyebrow: 'Payment received', title: 'Thank you. Your payment is confirmed.',
        subject: (d) => `Payment received${d.amount ? ` — ${money(d.amount, d.currency)}` : ''}`,
        intro: (d) => `We have received your payment${d.description ? ` for ${e(d.description)}` : ''}. Keep this email as your receipt.`,
        rows: (d) => [['Amount', money(d.amount, d.currency)], ['For', d.description], ['Reference', d.reference], ['Method', d.method], ['Date', d.paidAt ? fmtDate(d.paidAt) : '']],
        cta: { url: (d) => d.receiptUrl, label: 'View receipt' },
        note: 'Questions about this payment? Reply to this email and our billing team will help.',
    }),
    paymentFailed: moduleTemplate({
        category: 'billing', eyebrow: 'Payment problem', title: 'We could not process your payment.',
        subject: () => 'Action needed: your payment did not go through',
        intro: (d) => `Your payment${d.description ? ` for ${e(d.description)}` : ''} did not complete${d.reason ? ` (${e(d.reason)})` : ''}. No charge was kept. You can try again below.`,
        rows: (d) => [['Amount', money(d.amount, d.currency)], ['For', d.description], ['Reference', d.reference]],
        cta: { url: (d) => d.retryUrl, label: 'Try again' },
        note: 'If money left your account, it is returned automatically by your bank, usually within 5–7 working days.',
    }),
    subscriptionStarted: moduleTemplate({
        category: 'billing', eyebrow: 'Subscription', title: (d) => `Welcome to ${d.plan || 'your plan'}.`,
        subject: (d) => `Your ${d.plan || 'Baalvion'} subscription is active`,
        intro: () => 'Your subscription is active and everything included in your plan is ready to use.',
        rows: (d) => [['Plan', d.plan], ['Price', money(d.amount, d.currency) + (d.interval ? ` / ${d.interval}` : '')], ['Next renewal', d.renewsAt ? fmtDate(d.renewsAt) : '']],
        cta: { url: (d) => d.manageUrl, label: 'Manage subscription' },
    }),
    subscriptionRenewal: moduleTemplate({
        category: 'billing', eyebrow: 'Renewal notice', title: 'Your subscription renews soon.',
        subject: (d) => `Your ${d.plan || 'Baalvion'} plan renews ${d.renewsAt ? fmtDate(d.renewsAt) : 'soon'}`,
        intro: () => 'This is a courtesy reminder. No action is needed if you want to continue.',
        rows: (d) => [['Plan', d.plan], ['Amount', money(d.amount, d.currency)], ['Renews on', d.renewsAt ? fmtDate(d.renewsAt) : '']],
        cta: { url: (d) => d.manageUrl, label: 'Manage subscription' },
    }),
    subscriptionCancelled: moduleTemplate({
        category: 'billing', eyebrow: 'Subscription', title: 'Your subscription has been cancelled.',
        subject: () => 'Your Baalvion subscription was cancelled',
        intro: (d) => `Your plan stays active until ${d.endsAt ? e(fmtDate(d.endsAt)) : 'the end of the paid period'}. You will not be charged again.`,
        rows: (d) => [['Plan', d.plan], ['Access until', d.endsAt ? fmtDate(d.endsAt) : '']],
        cta: { url: (d) => d.resubscribeUrl, label: 'Resubscribe' },
    }),
    creditsPurchased: moduleTemplate({
        category: 'billing', eyebrow: 'Credits', title: 'Your credits have been added.',
        subject: (d) => `${d.credits || ''} credits added to your account`.trim(),
        intro: () => 'Your purchase is complete and the credits are available now.',
        rows: (d) => [['Credits added', d.credits], ['New balance', d.balance], ['Paid', money(d.amount, d.currency)], ['Reference', d.reference]],
        cta: { url: (d) => d.dashboardUrl, label: 'Open dashboard' },
    }),
    creditsLow: moduleTemplate({
        category: 'notifications', eyebrow: 'Credits', title: 'Your credits are running low.',
        subject: () => 'Your Baalvion credits are running low',
        intro: (d) => `You have ${e(d.balance === undefined ? 'few' : d.balance)} credits left. Top up to keep your work uninterrupted.`,
        rows: (d) => [['Remaining', d.balance], ['Alert threshold', d.threshold]],
        cta: { url: (d) => d.topUpUrl, label: 'Add credits' },
    }),
    aiGenerationReady: moduleTemplate({
        category: 'notifications', eyebrow: 'Baalvion AI', title: 'Your generation is ready.',
        subject: (d) => `Ready: ${d.title || 'your generation'}`,
        intro: (d) => `${d.title ? `<strong>${e(d.title)}</strong> has` : 'Your request has'} finished processing and is ready to view.`,
        rows: (d) => [['Type', d.kind], ['Requested', d.requestedAt ? fmtDate(d.requestedAt) : ''], ['Credits used', d.creditsUsed]],
        cta: { url: (d) => d.resultUrl, label: 'View result' },
    }),
    teamInvitation: moduleTemplate({
        category: 'notifications', eyebrow: (d) => d.productName || 'Team invitation', title: (d) => `Join ${d.orgName || 'the team'}.`,
        subject: (d) => `You've been invited to join ${d.orgName || 'a team'} on ${d.productName || 'Baalvion'}`,
        intro: (d) => `<strong>${e(d.inviterName || 'A teammate')}</strong> invited you to join <strong>${e(d.orgName || 'their team')}</strong>${d.role ? ` as <strong>${e(d.role)}</strong>` : ''}.`,
        rows: (d) => [['Team', d.orgName], ['Your role', d.role], ['Invited by', d.inviterName]],
        cta: { url: (d) => d.inviteUrl, label: 'Accept invitation' },
        note: (d) => `This invitation expires in ${d.expiresDays || 7} days. If you did not expect it, you can ignore this email.`,
    }),
    notification: moduleTemplate({
        category: 'notifications', eyebrow: (d) => d.eyebrow || 'Notification', title: (d) => d.title || 'You have a new notification.',
        subject: (d) => d.subject || d.title || 'Notification from Baalvion',
        intro: (d) => e(d.message || ''),
        rows: (d) => (Array.isArray(d.details) ? d.details.map((x) => [x.label, x.value]) : []),
        cta: { url: (d) => d.ctaUrl, label: 'Open' },
    }),
});

const TEMPLATE_NAMES = Object.keys(TEMPLATES);
const categoryOf = (name) => (TEMPLATES[name] ? TEMPLATES[name].category : undefined);
/** True only for marketing/newsletter templates — these may carry a List-Unsubscribe header. */
const isMarketing = (name) => !!(TEMPLATES[name] && TEMPLATES[name].marketing);

module.exports = { render, TEMPLATE_NAMES, categoryOf, isMarketing, TEMPLATES };
