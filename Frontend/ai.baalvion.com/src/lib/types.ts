export type Category = 'image' | 'video' | 'audio' | '3d';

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

export interface Model {
  id: string;
  name: string;
  description: string;
  category: Category;
  task: string;
  tier: 'fast' | 'quality' | 'premium' | 'tool';
  commercialUse: 'permitted' | 'restricted' | 'unverified';
  enabled: boolean;
  available: boolean;
  unavailableReason: 'disabled' | 'unpriced' | 'provider_not_configured' | null;
  pricing: { unit: 'megapixel' | 'second' | 'kchar' | 'request'; creditsPerUnit: number | null } | null;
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
  category: Category;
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
  currency: string;
  validDays: number | null;
}

export interface BillingCatalogue {
  paymentsEnabled: boolean;
  plans: Plan[];
  packs: Pack[];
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
  id: string;
  name: string;
  description: string | null;
  items: number;
  createdAt: string;
  updatedAt: string;
}

export const ACTIVE_STATUSES: JobStatus[] = ['queued', 'submitted', 'running'];
