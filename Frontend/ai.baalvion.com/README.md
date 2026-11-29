# ai.baalvion.com

Web app for Baalvion AI. Next.js 15 (App Router), Tailwind with the `@baalvion/design` preset,
sign-in through the platform auth-gateway (HttpOnly cookies via the same-origin `/auth-bff` proxy).
Backend: `Backend/services/ecosystem/ai-service`.

```bash
pnpm install --filter ai.baalvion.com...
GATEWAY_ORIGIN=http://localhost:3099 pnpm --filter ai.baalvion.com dev    # :3113
ALLOW_LOCALHOST_ORIGIN=1 pnpm --filter ai.baalvion.com build             # local production build
```

| Area | Routes |
|---|---|
| Marketing | `/`, `/models`, `/templates`, `/pricing`, `/enterprise`, `/developers`, `/docs`, `/about`, `/contact`, `/privacy`, `/terms`, tool pages (`/ai-image-generator` …) |
| Auth | `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email` |
| Studio | `/create`, `/create/{image,video,audio,3d}` |
| Dashboard | `/dashboard/*` |
| Staff | `/admin/*` (needs an ai-service role) |

Marketing pages are statically rendered and revalidate every 5 minutes; the model list and prices
come from the live catalogue, so they can never drift from what the studio charges.
