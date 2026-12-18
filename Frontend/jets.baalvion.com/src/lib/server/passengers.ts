import { now } from "./db";
const t = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
export type PaxInput = { full_name: string; nationality: string; dob: string; passport_no: string; passport_expiry: string };
/** Cleans and checks passenger details. Returns the cleaned values, or a message that says what to fix. */
export function cleanPassenger(b: Record<string, unknown>): PaxInput | string {
  const p = { full_name: t(b.full_name, 100), nationality: t(b.nationality, 60), dob: t(b.dob, 10), passport_no: t(b.passport_no, 20).toUpperCase(), passport_expiry: t(b.passport_expiry, 10) };
  if (!p.full_name || !p.nationality || !isDate(p.dob) || !/^[A-Z0-9]{5,20}$/.test(p.passport_no) || !isDate(p.passport_expiry)) return "Enter the name as on the passport, nationality, date of birth, passport number and expiry date.";
  if (p.passport_expiry <= now().slice(0, 10)) return "That passport has expired.";
  return p;
}
export const maskPassport = (n: string) => `${n.slice(0, 2)}•••${n.slice(-2)}`;
