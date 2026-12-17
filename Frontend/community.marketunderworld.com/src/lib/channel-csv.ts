// Reads the seller's bulk-upload spreadsheet (CSV, as saved by Excel or Google Sheets).
import { CATEGORIES } from "@/lib/api/channel-market";

const COLUMNS: [header: string, field: string, number?: boolean][] = [
  ["Channel link", "channelUrl"],
  ["Channel name", "title"],
  ["Niche", "niche"],
  ["Category", "category"],
  ["Language", "language"],
  ["Subscribers", "subscribers", true],
  ["Videos", "videos", true],
  ["Views last 3 months", "views90d", true],
  ["Watch hours last 3 months", "watchHours90d", true],
  ["New subscribers last 3 months", "subscribersGained90d", true],
  ["Earnings last 3 months", "revenue90d", true],
  ["Monetised (yes or no)", "monetised"],
  ["Price", "price", true],
  ["Currency", "currency"],
  ["Description", "description"],
];

export const MAX_ROWS = 500;
// The leading mark makes Excel read the file as UTF-8.
export const template = () => `\uFEFF${COLUMNS.map(([header]) => header).join(",")}\r\n`;

export function cells(text: string, separator: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i += 1; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === separator) { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export function readChannelCsv(text: string): Record<string, unknown>[] {
  const clean = text.replace(/^\uFEFF/, "");
  const first = clean.split("\n", 1)[0];
  const [head = [], ...body] = cells(clean, first.includes(";") && !first.includes(",") ? ";" : ",");
  const names = head.map((h) => h.trim().toLowerCase());
  const missing = COLUMNS.filter(([header]) => !names.includes(header.toLowerCase())).map(([header]) => header);
  if (missing.length) throw new Error(`These columns are missing: ${missing.join(", ")}. Download the template and use its first row.`);
  const rows = body.filter((r) => r.some((v) => v.trim()));
  if (!rows.length) throw new Error("The file has no channels under the first row.");
  if (rows.length > MAX_ROWS) throw new Error(`Upload up to ${MAX_ROWS} channels at a time.`);
  return rows.map((r) => Object.fromEntries(COLUMNS.map(([header, field, number]) => {
    const value = (r[names.indexOf(header.toLowerCase())] ?? "").trim();
    if (field === "monetised") return [field, /^(yes|y|true|1)$/i.test(value)];
    if (field === "category") return [field, CATEGORIES.find((c) => c.toLowerCase() === value.toLowerCase()) ?? value];
    if (field === "currency") return [field, value.toUpperCase() || undefined];
    // "1,25,000" and "$1,500" are how many spreadsheets write figures. Only the dollar sign is dropped:
    // another currency's sign stays, so a rupee price is refused instead of being read as dollars.
    return [field, number ? value.replace(/[,\s$]|usd/gi, "") : value];
  })));
}
