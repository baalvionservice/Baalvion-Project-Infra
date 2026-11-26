# Architecture Overview

## Technology Stack
- **Frontend**: Next.js 15 (React 19) with TypeScript, Tailwind CSS, Radix UI components.
- **State Management**: React Context + custom hooks (e.g., `auth-context`, `cart-context`).
- **Backend/API**: Embedded API routes under `src/app/api/*` (Next.js Serverless Functions). Uses the same repo; no separate microservice.
- **Database**: (not explicit in the current repo) – likely a PostgreSQL instance accessed via Prisma or a custom data layer (`src/lib/api/*`).
- **Authentication**: Custom `@baalvion/auth-sdk` with session handling (`gateway-session.ts`).
- **Payments**: Existing wallet/checkout flow (`src/components/wallet`, `src/lib/api/commerce.ts`).
- **Realtime**: Socket.io client (`socket.io-client`) and custom realtime library (`src/lib/realtime/community-chat-client.ts`).
- **AI/Genkit**: Integrated AI features (`src/ai/*`, `genkit` packages).
- **Deployments**: Cloudflare (`opennextjs-cloudflare` scripts) for edge deployment.

## Directory Overview
- `src/app/`: Next.js route definitions (pages, api, layouts).
- `src/components/`: UI components grouped by domain (marketplace, seller, buyer, admin, etc.).
- `src/lib/`: Utility libraries, API wrappers, realtime, auth helpers.
- `src/context/`: React contexts for auth, cart, notifications, language.
- `public/`: Static assets (images, favicons, payment QR codes).
- `node_modules/`: Dependencies.
- `components/ui/`: Low‑level UI primitives (button, dialog, toast, etc.).

## Existing Marketplace Module
The current marketplace lives under `src/app/marketplace/` with dashboards, seller and buyer pages, listings, filters, etc. This will be the integration point for the new **Social Media Asset Marketplace**.

## Integration Points for New Feature
1. **Routes** – Add new pages under `src/app/marketplace/social-assets/` (e.g., `youtube`, `instagram`, `facebook`).
2. **API** – Extend existing API (`src/lib/api/marketplace`) with endpoints for social‑asset listings, verification, offers, transactions.
3. **Database** – New tables: `social_asset_listings`, `social_asset_analytics`, `listing_verification`, `offers`, `transactions`.
4. **Admin** – Add screens under `src/app/admin/social-assets/` for verification workflow and commission configuration.
5. **UI Components** – Reuse existing UI primitives; create domain‑specific components (`SocialAssetCard`, `VerificationBadge`).

## Next Steps
- Verify the data access layer (Prisma? custom SQL) to plan migrations.
- Map current authentication/role system to support new roles (`seller_social`, `buyer_social`, `admin_social`).
- Document API contracts in `API_DOCUMENTATION.md`.

