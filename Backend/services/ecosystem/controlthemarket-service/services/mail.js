'use strict';
// Sends the in-site notices by email too, through the company's central email package.
// Only notices made while sending is on are queued, so switching it on never mails a backlog.
const config = require('../config');
const { q, one } = require('../lib/core');

let hubInstance;
const hub = () => {
  hubInstance ??= require('@baalvion/email').getEmailHub({ source: 'controlthemarket-service', logger: console });
  return hubInstance;
};

const escapeHtml = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

async function send({ to, subject, text, key }) {
  if (config.email.testUrl) { // automated tests only; never set in production
    const res = await fetch(config.email.testUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ to, subject, text, key }) });
    if (!res.ok) throw new Error(`test mail answered ${res.status}`);
    return;
  }
  const result = await hub().sendRaw({
    to, subject, text, html: `<p>${escapeHtml(text).replace(/\n/g, '<br>')}</p>`,
    category: 'notifications', template: 'controlthemarket', idempotencyKey: key, source: 'controlthemarket-service',
  });
  if (!['sent', 'duplicate', 'retrying'].includes(result.status)) throw new Error(result.error || `email ${result.status}`);
}

// The address a person gave this site, whichever side of it they are on.
const addressOf = async (userId) => (await one(
  `SELECT email FROM (
     SELECT 1 AS n, email FROM ctmarket.creators WHERE user_id=$1
     UNION ALL SELECT 2, contact_email FROM ctmarket.brands WHERE owner_user_id=$1
     UNION ALL SELECT 3, email FROM ctmarket.brand_members WHERE user_id=$1) a
   ORDER BY n LIMIT 1`, [userId]))?.email;

async function sendNext() {
  // Claim first, so two running copies cannot send the same notice.
  const notice = await one(
    `UPDATE ctmarket.notifications SET email_state='sending' WHERE id=(
       SELECT id FROM ctmarket.notifications WHERE email_state='queued' ORDER BY id FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`);
  if (!notice) return false;
  let state = 'none'; // no address on file
  try {
    const to = await addressOf(notice.user_id);
    if (to) {
      await send({ to, subject: `Control The Market: ${notice.title}`, text: `${notice.body}\n\n${config.siteUrl}`, key: `ctm-notice-${notice.id}` });
      state = 'sent';
    }
  } catch (err) {
    console.error(JSON.stringify({ level: 'error', message: `email for notice ${notice.id} failed: ${err.message}` }));
    state = 'failed';
  }
  await q('UPDATE ctmarket.notifications SET email_state=$2 WHERE id=$1', [notice.id, state]);
  return true;
}

function startWorker() {
  if (!config.email.on) return () => {};
  let stopped = false;
  const loop = async () => {
    if (stopped) return;
    const busy = await sendNext().catch((err) => { console.error(err.message); return false; });
    setTimeout(loop, busy ? 200 : 5000).unref();
  };
  q("UPDATE ctmarket.notifications SET email_state='queued' WHERE email_state='sending'").then(loop, (err) => console.error(err.message));
  return () => { stopped = true; };
}

module.exports = { send, startWorker };
