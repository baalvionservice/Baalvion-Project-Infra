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
  hs_code?: string | null;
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

export type TransportService = 'truck_pickup' | 'container_booking' | 'truck_and_container' | 'customs_clearance';
export type RequestKind = 'transport' | 'customs';
export type CustomsSide = 'export' | 'import' | 'both';

export interface TransportQuote {
  id: string;
  requestId: string;
  partnerOrgId: string;
  partnerName?: string | null;
  status: 'submitted' | 'accepted' | 'declined' | 'withdrawn';
  price: string | null;
  currency: string | null;
  validUntil: string | null;
  note: string | null;
}

export interface TransportRequest {
  id: string;
  kind: RequestKind;
  service: TransportService;
  status: 'open' | 'awarded' | 'cancelled';
  createdAt: string;
  customsSide: CustomsSide | null;
  customsCountry: string | null;
  hsCode: string | null;
  pickupAddress?: string;
  pickupCity: string | null;
  pickupCountry: string | null;
  deliverTo: string | null;
  cargo: string;
  weightKg: string | null;
  containerType: string | null;
  containerCount: number | null;
  truckType: string | null;
  readyDate: string | null;
  notes?: string | null;
}

export interface OrderTransportRequest extends TransportRequest {
  targetName: string | null;
  sentTo: string;
  awardedQuoteId: string | null;
  quotes: TransportQuote[];
  declinedCount: number;
}

export interface PartnerRequest extends TransportRequest {
  sentToMe: boolean;
  awardedToMe: boolean;
  journeyId?: string;
  quote: TransportQuote | null;
}

export interface TransportRequestInput {
  service: TransportService;
  containerType?: string;
  containerCount?: number;
  truckType?: string;
  pickupAddress: string;
  pickupCity: string;
  pickupCountry: string;
  deliverTo?: string;
  cargo: string;
  weightKg: number;
  readyDate: string;
  notes?: string;
  partnerOrgId?: string;
}

export interface CustomsRequestInput {
  service: 'customs_clearance';
  customsSide: CustomsSide;
  customsCountry: string;
  cargo: string;
  hsCode?: string;
  notes?: string;
  partnerOrgId?: string;
}

export type RuleOnOrder = 'not_provided' | 'submitted' | 'verified' | 'rejected' | null;

export interface ProductRule {
  id: string;
  kind: 'document' | 'licence' | 'inspection' | 'restriction' | 'duty' | 'note';
  title: string;
  detail: string;
  documentType: string | null;
  sourceName: string;
  sourceUrl: string;
  checkedOn: string;
  onOrder: RuleOnOrder;
}

export interface ProductRules {
  hsCode: string | null;
  commodity: string | null;
  origin: string | null;
  destination: string | null;
  crossBorder: boolean;
  covered: boolean;
  reason: 'same_country' | 'no_hs_code' | 'no_rules_loaded' | null;
  export: ProductRule[];
  import: ProductRule[];
}

export interface CompanyRecord {
  name: string;
  contactEmail: string | null;
  country: string | null;
  registrationNumber: string | null;
  type: string;
  status: 'active' | 'pending' | 'suspended';
}

export interface MyCompany {
  record: CompanyRecord | null;
  canEdit: boolean;
  canBeListed: boolean;
}

export interface CompanyInput {
  name: string;
  contactEmail: string;
  country?: string;
  registrationNumber?: string;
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
  transport: (id: string) => get<{ canRequest: boolean; requests: OrderTransportRequest[] }>(`/order_journeys/${encodeURIComponent(id)}/transport-requests`),
  productRules: (id: string) => get<ProductRules>(`/order_journeys/${encodeURIComponent(id)}/product-rules`),
  requestTransport: async (id: string, input: TransportRequestInput | CustomsRequestInput) => {
    const res = await apiClient.post<{ id: string }>(`/order_journeys/${encodeURIComponent(id)}/transport-requests`, input);
    if (!res.success) throw new Error(res.error?.message || 'The request was not sent');
    return res.data;
  },
  cancelTransport: async (id: string, requestId: string) => {
    const res = await apiClient.post(`/order_journeys/${encodeURIComponent(id)}/transport-requests/${encodeURIComponent(requestId)}/cancel`, {});
    if (!res.success) throw new Error(res.error?.message || 'The request was not cancelled');
  },
  acceptQuote: async (id: string, requestId: string, quoteId: string) => {
    const res = await apiClient.post(`/order_journeys/${encodeURIComponent(id)}/transport-requests/${encodeURIComponent(requestId)}/quotes/${encodeURIComponent(quoteId)}/accept`, {});
    if (!res.success) throw new Error(res.error?.message || 'The quote was not accepted');
  },
  myCompany: () => get<MyCompany>('/order_journeys/_company'),
  saveCompany: async (input: CompanyInput) => {
    const res = await apiClient.put<CompanyRecord>('/order_journeys/_company', input);
    if (!res.success) throw new Error(res.error?.message || 'Your company details were not saved');
  },
  partnerInbox: () => get<{ requests: PartnerRequest[] }>('/order_journeys/_transport/inbox'),
  submitQuote: async (requestId: string, input: { price: string; currency: string; validUntil?: string; note?: string }) => {
    const res = await apiClient.post(`/order_journeys/_transport/requests/${encodeURIComponent(requestId)}/quote`, input);
    if (!res.success) throw new Error(res.error?.message || 'The quote was not sent');
  },
  declineRequest: async (requestId: string) => {
    const res = await apiClient.post(`/order_journeys/_transport/requests/${encodeURIComponent(requestId)}/decline`, {});
    if (!res.success) throw new Error(res.error?.message || 'Could not decline');
  },
  markRead: async (id: string, channel: MessageChannel): Promise<void> => {
    await apiClient.post(`/order_journeys/${encodeURIComponent(id)}/messages/read`, { channel });
  },
};
