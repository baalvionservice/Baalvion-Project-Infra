// Pay As You Go is sold and drawn down in rupees. The server sets the real rate; this is the fallback.
export const DEFAULT_INR_PER_GB = 270;
export const MIN_TOPUP_INR = 1;
export const MAX_TOPUP_INR = 100000;

export const rupees = (amount: number) => `₹${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/** Bandwidth a rupee amount buys, in MB below one GB so small top-ups don't read as zero. */
export const bandwidthFor = (gb: number) => (gb < 1 ? `${(gb * 1024).toFixed(1)} MB` : `${gb.toFixed(1)} GB`);
