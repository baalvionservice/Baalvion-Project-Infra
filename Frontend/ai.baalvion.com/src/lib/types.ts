export type Category = 'image' | 'video' | 'audio' | '3d';
/** Writing models have no studio of their own; they are used from the Writing page. */
export type MediaKind = Category | 'text';

export interface ModelParam {
  name: string;
  type: 'text' | 'enum' | 'int' | 'number' | 'bool' | 'media';
  values?: string[];
  labels?: Record<string, string>;
  min?: number;
  max?: number;
  step?: number;
  default?: string | number | boolean;
  required: boolean;
  label: string;
  media?: 'image' | 'audio';
  advanced: boolean;
}

export type UnavailableReason = 'disabled' | 'unpriced' | 'provider_disabled' | 'provider_not_configured' | 'not_permitted' | 'unverified' | 'no_adapter' | 'provider_unhealthy' | 'licence_unreviewed' | 'licence_restricted' | 'testing_not_permitted';

export interface Model {
  id: string;
  family: string;
  provider: { id: string; name: string };
  verified: boolean;
  priceBasis: 'listed' | 'published_example' | 'live_api' | 'none';
  priceCheckedAt: string | null;
  version: number;
  name: string;
  description: string;
  category: MediaKind;
  task: string;
  tier: 'fast' | 'quality' | 'premium' | 'tool';
  commercialUse: 'permitted' | 'restricted' | 'unverified';
  enabled: boolean;
  available: boolean;
  unavailableReason: UnavailableReason | null;
  pricing: { unit: 'megapixel' | 'second' | 'kchar' | 'request' | 'text'; creditsPerUnit: number | null } | null;
  typicalSeconds: number | null;
  params: ModelParam[];
}

export interface Output {
  id: string;
  kind: 'image' | 'video' | 'audio' | 'model3d' | 'text';
  contentType: string | null;
  width: number | null;
  height: number | null;
  text: string | null;
  url?: string;
  downloadUrl?: string;
  createdAt: string;
}

export type JobStatus = 'queued' | 'submitted' | 'running' | 'succeeded' | 'failed' | 'canceled';

export interface Job {
  id: string;
  model: { id: string; name: string };
  provider: { id: string; name: string };
  routing: { strategy: string | null; reason: string | null; failedOver: boolean };
  category: MediaKind;
  task: string;
  status: JobStatus;
  params: Record<string, unknown>;
  projectId: string | null;
  estimatedCredits: number;
  chargedCredits: number | null;
  error: { code: string; message: string } | null;
  typicalSeconds: number | null;
  createdAt: string;
  submittedAt: string | null;
  completedAt: string | null;
  outputs: Output[];
}

export interface Credits {
  available: number;
  held: number;
  bySource: Partial<Record<'subscription' | 'purchase' | 'promotional' | 'refund' | 'adjustment', number>>;
  nextExpiry: string | null;
}

export interface Me {
  userId: string;
  roles: string[];
  emailVerified: boolean | null;
  credits: Credits;
  subscription: { plan: string; planName: string; status: string; currentPeriodEnd?: string | null; cancelAtPeriodEnd?: boolean };
  unreadNotifications: number;
}

export interface Plan {
  code: string;
  name: string;
  priceMinor: number;
  currency: string;
  interval: 'month' | 'year' | 'none';
  monthlyCredits: number;
  features: string[];
  purchasable: boolean;
}

export interface Pack {
  code: string;
  name: string;
  credits: number;
  priceMinor: number;
  usdPriceMinor?: number | null;
  currency: string;
  validDays: number | null;
}

export interface BillingCatalogue {
  paymentsEnabled: boolean;
  plans: Plan[];
  packs: Pack[];
  internationalEnabled?: boolean;
}

export interface Upload {
  id: string;
  kind: 'image' | 'audio';
  contentType: string;
  width: number | null;
  height: number | null;
  name: string | null;
  url: string;
  createdAt: string;
}

export interface Project {
  workspace?: { id: string; name: string } | null;
  id: string;
  name: string;
  description: string | null;
  items: number;
  createdAt: string;
  updatedAt: string;
}

export const ACTIVE_STATUSES: JobStatus[] = ['queued', 'submitted', 'running'];
