'use strict';
// Sends an approved creator payout through RazorpayX. Money is only ever released back to the
// creator's balance when the provider says clearly that it did not go out; anything uncertain
// stays 'sending' until a status check or the webhook settles it.
const config = require('../config');
const { q, one, tx, fail, found, audit, notify, decrypt } = require('../lib/core');
const referrals = require('./referrals');

const enabled = () => Boolean(config.razorpayx.keyId && config.razorpayx.keySecret && config.razorpayx.accountNumber);
const FAILED = new Set(['rejected', 'cancelled', 'reversed', 'failed']);
const rupees = (p) => `Rs ${(p / 100).toLocaleString('en-IN')}`;

async function api(path, { body, key } = {}) {
  let res;
  try {
    res = await fetch(`${config.razorpayx.apiBase}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: `Basic ${Buffer.from(`${config.razorpayx.keyId}:${config.razorpayx.keySecret}`).toString('base64')}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(key ? { 'X-Payout-Idempotency': key } : {}),
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return { unknown: true, reason: 'The payout provider did not answer' };
  }
  const json = await res.json().catch(() => ({}));
  if (res.ok && json.id) return { json };
  const reason = json.error?.description || `The payout provider answered ${res.status}`;
  // Only a plain refusal is certain: a server fault or a clash may still have moved money.
  return res.status >= 400 && res.status < 500 && res.status !== 409 && res.status !== 429 ? { refused: true, reason } : { unknown: true, reason };
}

/** Records what the provider says about one payout. */
async function apply(payoutId, { id, status, utr }) {
  return tx(async (db) => {
    const payout = found(await db.one('SELECT * FROM ctmarket.payouts WHERE id=$1 FOR UPDATE', [payoutId]), 'Payout');
    const reversed = payout.status === 'paid' && status === 'reversed';
    if (payout.status !== 'sending' && !reversed) return payout;
    await db.q('UPDATE ctmarket.payouts SET provider_payout_id=coalesce($2, provider_payout_id), provider_status=$3 WHERE id=$1', [payoutId, id ?? null, status]);
    if (status === 'processed') {
      await db.q("UPDATE ctmarket.payouts SET status='paid', reference=$2, paid_at=now() WHERE id=$1", [payoutId, utr || id]);
      await notify(db, payout.creator_id, 'Payout sent', `${rupees(payout.amount_paise - payout.tds_paise)}, reference ${utr || id}`);
      await audit(db, 'razorpayx', 'payout.paid', `payout:${payoutId}`, { provider: id });
      await referrals.firstPaid(db, payout);
    } else if (FAILED.has(status)) {
      await db.q("UPDATE ctmarket.payouts SET status='failed', note=$2 WHERE id=$1", [payoutId, `Provider: ${status}`]);
      await db.q('UPDATE ctmarket.reward_entries SET payout_id=NULL WHERE payout_id=$1', [payoutId]);
      await db.q('UPDATE ctmarket.creator_referral_bonuses SET payout_id=NULL WHERE payout_id=$1', [payoutId]);
      await notify(db, payout.creator_id, 'Payout did not go through', 'The amount is back in your balance.');
      await audit(db, 'razorpayx', 'payout.failed', `payout:${payoutId}`, { provider: id, status });
    }
    return db.one('SELECT * FROM ctmarket.payouts WHERE id=$1', [payoutId]);
  });
}

async function send(actor, payoutId) {
  if (!enabled()) fail(503, 'PAYOUTS_OFF', 'Gateway payouts are not set up. Pay by bank and record the reference.');
  const { payout, details, creator } = await tx(async (db) => {
    const row = found(await db.one('SELECT * FROM ctmarket.payouts WHERE id=$1 FOR UPDATE', [payoutId]), 'Payout');
    // A 'sending' payout with no provider id is a send whose answer was lost; it may be repeated safely.
    if (row.status !== 'approved' && !(row.status === 'sending' && !row.provider_payout_id)) fail(409, 'STATE', `Payout is ${row.status}`);
    const person = await db.one('SELECT * FROM ctmarket.creators WHERE user_id=$1', [row.creator_id]);
    if (person.status !== 'active') fail(409, 'SUSPENDED', 'This creator is suspended');
    const saved = decrypt(person.payout_encrypted);
    if (saved.method === 'international') fail(409, 'METHOD', 'International accounts are paid by bank, not through the gateway');
    await db.q("UPDATE ctmarket.payouts SET status='sending' WHERE id=$1", [payoutId]);
    await audit(db, actor, 'payout.send', `payout:${payoutId}`);
    return { payout: row, details: saved, creator: person };
  });

  const stop = async (step) => {
    // Nothing was sent if the contact or bank account could not be set up, or the payout was plainly refused.
    await q("UPDATE ctmarket.payouts SET status='approved', provider_status=$2 WHERE id=$1 AND status='sending'", [payoutId, step.reason.slice(0, 200)]);
    fail(502, 'GATEWAY', step.reason);
  };
  const contact = await api('/contacts', { body: { name: details.legal_name, email: creator.email, type: 'vendor', reference_id: `ctm-${creator.user_id}`.slice(0, 40) } });
  if (!contact.json) await stop(contact);
  const account = details.method === 'upi'
    ? { contact_id: contact.json.id, account_type: 'vpa', vpa: { address: details.upi_id } }
    : { contact_id: contact.json.id, account_type: 'bank_account', bank_account: { name: details.legal_name, ifsc: details.ifsc, account_number: details.account_number } };
  const fund = await api('/fund_accounts', { body: account });
  if (!fund.json) await stop(fund);

  const made = await api('/payouts', {
    key: `ctm-payout-${payout.id}`,
    body: {
      account_number: config.razorpayx.accountNumber, fund_account_id: fund.json.id, amount: payout.amount_paise - payout.tds_paise, currency: 'INR',
      mode: details.method === 'upi' ? 'UPI' : 'IMPS', purpose: 'payout', queue_if_low_balance: true,
      reference_id: `ctm-payout-${payout.id}`, narration: 'Control The Market',
    },
  });
  if (made.refused) await stop(made);
  if (made.unknown) {
    await q('UPDATE ctmarket.payouts SET provider_status=$2 WHERE id=$1', [payoutId, made.reason.slice(0, 200)]);
    return one('SELECT * FROM ctmarket.payouts WHERE id=$1', [payoutId]);
  }
  return apply(payoutId, made.json);
}

/** Asks the provider where a payout stands. */
async function check(payoutId) {
  if (!enabled()) fail(503, 'PAYOUTS_OFF', 'Gateway payouts are not set up');
  const payout = found(await one('SELECT * FROM ctmarket.payouts WHERE id=$1', [payoutId]), 'Payout');
  if (!payout.provider_payout_id) fail(409, 'STATE', 'The provider has not confirmed this payout. Press Send again; it cannot pay twice.');
  const res = await api(`/payouts/${encodeURIComponent(payout.provider_payout_id)}`);
  if (!res.json) fail(502, 'GATEWAY', res.reason);
  return apply(payoutId, res.json);
}

/** A payout event from the provider; the signature is checked by the caller. */
async function fromEvent(entity) {
  if (!entity?.id) return;
  const reference = /^ctm-payout-(\d+)$/.exec(entity.reference_id || '');
  const payout = await one('SELECT id FROM ctmarket.payouts WHERE provider_payout_id=$1 OR id=$2', [entity.id, reference ? Number(reference[1]) : 0]);
  if (payout) await apply(payout.id, entity);
}

module.exports = { enabled, send, check, fromEvent };
