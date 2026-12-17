import { apiClient } from '@/lib/api-client';

export type StepState = 'done' | 'in_progress' | 'waiting' | 'blocked' | 'not_started' | 'not_applicable';

export interface JourneyRecordRef {
  kind: string;
  id: string;
  status: string;
  title: string | null;
  [extra: string]: unknown;
}

export interface JourneyStep {
  number: number;
  key: string;
  title: string;
  state: StepState;
  summary: string;
  partial: boolean;
  nextActor: { roles: string[]; text: string; isMyTurn: boolean } | null;
  records: JourneyRecordRef[];
  missing?: string[];
  notes?: string[];
}

export interface JourneySteps {
  journeyId: string;
  orderId: string;
  reference: string;
  origin: string | null;
  destination: string | null;
  incoterm: string | null;
  myRole: string | null;
  steps: JourneyStep[];
  currentStep: string | null;
  progress: { done: number; total: number };
  complete: boolean;
}

export interface JourneySummary {
  id: string;
  reference_no: string;
  origin_country: string | null;
  destination_country: string | null;
  incoterm: string | null;
  commodity: string | null;
  status: string;
  myRole: string;
  created_at: string;
}

export interface JourneyDetail extends JourneySummary {
  parties: { role: string; orgId: string | null; externalName: string | null; status: string }[];
}

export type MessageChannel = 'private' | 'shared';

export interface OrderMessage {
  id: string;
  channel: MessageChannel;
  senderRole: string;
  mine: boolean;
  body: string;
  createdAt: string;
}

export interface MessageThread {
  channel: MessageChannel;
  channels: MessageChannel[];
  messages: OrderMessage[];
  unread: number;
}

export type DocumentStatus = 'draft' | 'scanning' | 'available' | 'verified' | 'rejected' | 'quarantined' | 'archived' | 'expired';

export interface OrderDocument {
  id: string;
  docType: string;
  title: string | null;
  status: DocumentStatus;
  mine: boolean;
  ownerRole: string | null;
  issuedAt: string | null;
  expiresAt: string | null;
  updatedAt: string;
  file: { name: string; size: number; scan: string } | null;
  reviewNote: string | null;
  canReview: boolean;
}

export interface OrderDocuments {
  canAdd: boolean;
  allowedTypes: string[];
  documents: OrderDocument[];
}

async function get<T>(path: string): Promise<T> {
  const res = await apiClient.get<T>(path);
  // A failed call must throw so a screen can say "couldn't load" instead of showing an empty order.
  if (!res.success || res.data == null) throw new Error(res.error?.message || 'Could not load this order');
  return res.data;
}

export const journeyService = {
  list: () => get<JourneySummary[]>('/order_journeys'),
  detail: (id: string) => get<JourneyDetail>(`/order_journeys/${encodeURIComponent(id)}`),
  steps: (id: string) => get<JourneySteps>(`/order_journeys/${encodeURIComponent(id)}/steps`),
  messages: (id: string, channel: MessageChannel) => get<MessageThread>(`/order_journeys/${encodeURIComponent(id)}/messages?channel=${channel}`),
  send: async (id: string, channel: MessageChannel, body: string): Promise<OrderMessage> => {
    const res = await apiClient.post<OrderMessage>(`/order_journeys/${encodeURIComponent(id)}/messages`, { channel, body });
    if (!res.success || res.data == null) throw new Error(res.error?.message || 'Your message was not sent');
    return res.data;
  },
  documents: (id: string) => get<OrderDocuments>(`/order_journeys/${encodeURIComponent(id)}/documents`),
  addDocument: async (id: string, input: { docType: string; title?: string; issuedAt?: string; expiresAt?: string }) => {
    const res = await apiClient.post<{ id: string; uploadTo: string }>(`/order_journeys/${encodeURIComponent(id)}/documents`, input);
    if (!res.success || res.data == null) throw new Error(res.error?.message || 'The document was not added');
    return res.data;
  },
  uploadFile: async (documentId: string, file: File) => {
    await apiClient.upload(`/trade_documents/${encodeURIComponent(documentId)}/versions`, file);
  },
  reviewDocument: async (id: string, documentId: string, decision: 'verified' | 'rejected', reason?: string) => {
    const res = await apiClient.post(`/order_journeys/${encodeURIComponent(id)}/documents/${encodeURIComponent(documentId)}/review`, { decision, reason });
    if (!res.success) throw new Error(res.error?.message || 'The review was not saved');
  },
  downloadDocument: (id: string, documentId: string) => apiClient.download(`/order_journeys/${encodeURIComponent(id)}/documents/${encodeURIComponent(documentId)}/download`),
  markRead: async (id: string, channel: MessageChannel): Promise<void> => {
    await apiClient.post(`/order_journeys/${encodeURIComponent(id)}/messages/read`, { channel });
  },
};
