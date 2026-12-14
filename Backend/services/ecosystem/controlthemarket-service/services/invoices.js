'use strict';
// Tax invoices for money received in rupees. Off until the company's tax details are set, so no
// invoice ever carries made-up details.
const config = require('../config');
const { financialYear, gstParts } = require('../lib/tax');

const enabled = () => Boolean(config.company.name && config.company.address && config.company.gstin && config.company.gstPercent > 0);

/**
 * Issues one document for one movement of money. Call inside the transaction that records it.
 * `source` names that movement ('funding:12', 'order:3'), so it can never be billed twice.
 */
async function issue(db, { kind = 'invoice', source, brandId, totalPaise, description }) {
  if (!enabled()) return null;
  if (await db.one('SELECT 1 FROM ctmarket.invoices WHERE source=$1', [source])) return null;
  const brand = await db.one('SELECT legal_name, gstin, contact_email FROM ctmarket.brands WHERE id=$1', [brandId]);
  const fy = financialYear(new Date());
  // Numbers must run without gaps, so only one is handed out at a time.
  await db.q('SELECT pg_advisory_xact_lock(hashtext($1))', [`ctm-invoice-${kind}-${fy}`]);
  const { seq } = await db.one('SELECT coalesce(max(seq),0)+1 AS seq FROM ctmarket.invoices WHERE kind=$1 AND fy=$2', [kind, fy]);
  // At most 16 characters, the limit for a GST invoice number.
  const number = `${kind === 'invoice' ? 'CTM' : 'CTC'}/${fy.slice(2)}/${String(seq).padStart(6, '0')}`;
  const tax = gstParts(totalPaise, config.company.gstPercent, config.company.gstin, brand.gstin);
  const supplier = { name: config.company.name, address: config.company.address, gstin: config.company.gstin, sac: config.company.sac };
  const buyer = { name: brand.legal_name, gstin: brand.gstin, email: brand.contact_email };
  return db.one(
    `INSERT INTO ctmarket.invoices (number, kind, fy, seq, brand_id, source, description, total_paise, taxable_paise, cgst_paise, sgst_paise, igst_paise, gst_percent, supplier, buyer)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id, number`,
    [number, kind, fy, seq, brandId, source, description.slice(0, 300), totalPaise, tax.taxable, tax.cgst, tax.sgst, tax.igst, config.company.gstPercent, supplier, buyer]);
}

module.exports = { enabled, issue };
