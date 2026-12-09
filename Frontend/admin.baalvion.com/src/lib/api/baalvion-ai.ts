import { serviceClients } from './client';

const client = serviceClients.baalvionAi;

export interface BaalvionAiOverview {
  users: { total: number; new7d: number };
  jobs: { last24h: number; active: number; failed24h: number };
  revenue: { currency: string; net30dMinor: number; netAllMinor: number };
  providerCost: { usdMicros30d: number };
  subscriptions: { active: number };
}

export interface BaalvionAiHealth {
  database: boolean;
  storage: string;
  providers: { name: string; configured: boolean; circuitOpen: boolean }[];
  payments: { razorpay: boolean; webhooks: boolean };
  providerWebhooks: boolean;
  queue: { status: string; n: number; oldest: string }[];
  failingPaymentWebhooks: number | null;
  paymentSpine: { enabled: boolean; pending?: number; oldest?: string | null };
  balances: { provider: string; amount?: number | null; currency?: string; low?: boolean; threshold?: number; error?: string }[];
  accountBlocked: { provider: string; count: number; last: string | null }[];
}

const unwrap = <T,>(res: { data: { data: T } }) => res.data.data;

export const baalvionAiApi = {
  overview: async () => unwrap<BaalvionAiOverview>(await client.get('/overview')),
  health: async () => unwrap<BaalvionAiHealth>(await client.get('/health')),
};

/** Where staff go for full operations. Overridable per environment. */
export const BAALVION_AI_ADMIN_URL = process.env.NEXT_PUBLIC_BAALVION_AI_ADMIN_URL || 'https://ai.baalvion.com/admin';
