'use strict';
// Tax arithmetic in whole paise. The rates and thresholds come from the settings; an
// accountant has to confirm them before they are switched on.

/** Indian financial year of a date, by India time: April to March, e.g. '2026-27'. */
function financialYear(date) {
  const india = new Date(date.getTime() + 5.5 * 3_600_000);
  const start = india.getUTCMonth() >= 3 ? india.getUTCFullYear() : india.getUTCFullYear() - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

/**
 * Splits a received amount that already includes GST. Same state as the supplier: CGST + SGST,
 * otherwise IGST. The state is the first two digits of a GSTIN; a buyer without one is treated
 * as being in the supplier's state.
 */
function gstParts(total, percent, supplierGstin, buyerGstin) {
  const tax = total - Math.round((total * 100) / (100 + percent));
  const sameState = !buyerGstin || buyerGstin.slice(0, 2) === supplierGstin.slice(0, 2);
  const cgst = sameState ? Math.floor(tax / 2) : 0;
  return { taxable: total - tax, cgst, sgst: sameState ? tax - cgst : 0, igst: sameState ? 0 : tax };
}

/**
 * Tax to hold back from a payout. Nothing until the year's total passes the threshold; once it
 * does, the whole year is brought up to the rate, as far as this payout can cover it.
 */
function taxToDeduct({ amount, earlierGross, earlierTax, percent, threshold }) {
  if (!(percent > 0) || earlierGross + amount <= threshold) return 0;
  const due = Math.round(((earlierGross + amount) * percent) / 100) - earlierTax;
  return Math.max(0, Math.min(due, amount));
}

module.exports = { financialYear, gstParts, taxToDeduct };
