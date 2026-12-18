import { SITE_URL } from "@/lib/site";
// Public pages only. /admin, /dashboard and /pay are private and stay out.
export default function sitemap() {
  return ["", "/why-baalvion-jets", "/how-to-charter", "/pricing", "/payments", "/empty-legs", "/for-operators", "/join", "/medical-flights", "/contact", "/privacy", "/terms", "/refunds"].map(p => ({ url: SITE_URL + p, lastModified: new Date() }));
}
