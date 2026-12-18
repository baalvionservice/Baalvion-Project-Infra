import { SITE_URL } from "@/lib/site";
export default function sitemap() {
  return ["", "/contact", "/privacy", "/terms", "/refunds"].map(p => ({ url: SITE_URL + p, lastModified: new Date() }));
}
