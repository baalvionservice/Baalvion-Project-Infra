import nodemailer from "nodemailer";
// Sends an email through the configured SMTP account. Without SMTP_HOST it only logs, and never fails the caller.
export async function sendMail(to: string, subject: string, text: string, replyTo?: string) {
  if (!process.env.SMTP_HOST) { console.warn("[mail] SMTP not configured; not sent:", subject.replace(/[\r\n]+/g, " ").slice(0, 80)); return false; }
  try {
    const t = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587), secure: process.env.SMTP_SECURE === "true",
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined });
    await t.sendMail({ from: process.env.SMTP_FROM || "Baalvion Jets <jets@baalvion.com>", to, replyTo, subject: subject.replace(/[\r\n]+/g, " "), text });
    return true;
  } catch (e) { console.error("[mail] failed:", e instanceof Error ? e.message : e); return false; }
}
