/** Profit estimate for reselling bandwidth. All money results are in rupees. */

export interface PayAsYouGoInput {
  pricePerGbInr: number; // what the customer pays, GST included
  supplierUsdPerGb: number;
  inrPerUsd: number;
  gstPercent: number;
  feePercent: number; // payment gateway fee on the amount paid
}

export interface Breakdown {
  paid: number;
  gst: number;
  fee: number;
  supplier: number;
  keep: number;
  marginPercent: number; // share of the money left after GST
}

const clean = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);

export function payAsYouGo(i: PayAsYouGoInput): Breakdown {
  const paid = clean(i.pricePerGbInr);
  const afterGst = paid / (1 + clean(i.gstPercent) / 100);
  const gst = paid - afterGst;
  const fee = (paid * clean(i.feePercent)) / 100;
  const supplier = clean(i.supplierUsdPerGb) * clean(i.inrPerUsd);
  const keep = afterGst - fee - supplier;
  return { paid, gst, fee, supplier, keep, marginPercent: afterGst > 0 ? (keep / afterGst) * 100 : 0 };
}

/** A dollar plan sold abroad (no Indian GST), assuming the customer uses all included data. */
export function monthlyPlan(priceUsd: number, includedGb: number, supplierUsdPerGb: number, feePercent: number) {
  const price = clean(priceUsd);
  const afterFee = price * (1 - clean(feePercent) / 100);
  const keepUsd = afterFee - clean(includedGb) * clean(supplierUsdPerGb);
  return { keepUsd, marginPercent: price > 0 ? (keepUsd / price) * 100 : 0 };
}
