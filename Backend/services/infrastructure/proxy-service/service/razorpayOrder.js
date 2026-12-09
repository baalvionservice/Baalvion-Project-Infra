'use strict';
/**
 * Reads an order back from Razorpay. Order notes are written by this backend at checkout; the notes
 * on a payment can be supplied by the browser, so fulfilment must only trust the order.
 */
const cmsVault = require('./cmsVault');

async function fetchOrder(orderId) {
  if (!/^order_[A-Za-z0-9]{6,40}$/.test(String(orderId || ''))) return null;
  const keyId = (await cmsVault.getSecret('razorpay', 'keyId')) || process.env.RAZORPAY_KEY_ID;
  const keySecret = (await cmsVault.getSecret('razorpay', 'keySecret')) || process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) throw new Error('Razorpay keys are not configured');
  const res = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}`, {
    headers: { authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Razorpay order lookup failed (HTTP ${res.status})`);
  return res.json();
}

module.exports = { fetchOrder };
