// Build-time only: scripts/prerender.mjs calls this once per public page.
import { renderToString } from "react-dom/server";
import App from "./App";
import { PUBLIC_PAGES, SITE_URL } from "./data/publicPages";

export { PUBLIC_PAGES, SITE_URL };

export function render(url: string) {
  const context: { helmet?: Record<string, { toString(): string }> } = {};
  const html = renderToString(<App url={url} helmetContext={context} />);
  const h = context.helmet;
  const head = h ? [h.title, h.meta, h.link, h.script].map((t) => t.toString()).join("") : "";
  return { html, head };
}
