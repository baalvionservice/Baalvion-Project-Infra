// Advance tickets and passes for club events (community-service /tickets and /admin/tickets), through
// the same-origin bridge that turns the sign-in cookie into the Bearer header. Money is in US cents.
const BASE = "/api/community-proxy";

export class TicketError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function call<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "include",
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) throw new TicketError(json.error?.message || `Request failed (${res.status})`, res.status);
  return json.data as T;
}

export type PayMethod = "upi" | "razorpay";
export type OrderStatus = "pending" | "submitted" | "paid" | "used" | "rejected" | "cancelled" | "refunding" | "refund_due" | "refunded";

export interface TicketType { id: string; eventId: string; name: string; price: number; quantity: number; left: number; active: boolean }
export interface PayDetails {
  upi?: { id: string; name: string; link: string };
  razorpay?: { keyId: string; orderId: string; amount: number; currency: string };
}
export interface TicketOrder {
  id: string; code: string | null; reference: string; status: OrderStatus; method: PayMethod; quantity: number; amount: number; type: string | null;
  event: { id: string; name: string; date: string; venue: string | null; city: string | null } | null;
  cancellable: boolean; createdAt: string; pay?: PayDetails;
  buyerName?: string; buyerPhone?: string; upiReference?: string | null;
}
export interface AdminTicketEvent { id: string; name: string; date: string; status: string; venue: string | null; types: TicketType[] }

export const dollars = (cents: number) => `$${(cents / 100).toLocaleString("en-US")}`;

export const tickets = {
  forEvent: (eventId: string) => call<{ methods: PayMethod[]; cancelUntil: string; types: TicketType[] }>(`/tickets/events/${eventId}`),
  buy: (typeId: string, body: { quantity: number; name: string; phone: string; method: PayMethod }) => call<TicketOrder>(`/tickets/types/${typeId}/orders`, "POST", body),
  mine: () => call<TicketOrder[]>("/tickets/orders/mine"),
  submitUpi: (orderId: string, reference: string) => call<TicketOrder>(`/tickets/orders/${orderId}/upi`, "POST", { reference }),
  verify: (orderId: string, paymentId: string, signature: string) => call<TicketOrder>(`/tickets/orders/${orderId}/verify`, "POST", { paymentId, signature }),
  cancel: (orderId: string) => call<TicketOrder>(`/tickets/orders/${orderId}/cancel`, "POST"),
};

export const adminTickets = {
  events: () => call<{ methods: PayMethod[]; events: AdminTicketEvent[] }>("/admin/tickets/events"),
  addType: (eventId: string, body: { name: string; price: number; quantity: number }) => call<TicketType>(`/admin/tickets/events/${eventId}/types`, "POST", body),
  updateType: (typeId: string, body: { active?: boolean; price?: number; quantity?: number }) => call<TicketType>(`/admin/tickets/types/${typeId}`, "PATCH", body),
  cancelSales: (eventId: string) => call<{ orders: number }>(`/admin/tickets/events/${eventId}/cancel-sales`, "POST"),
  orders: () => call<TicketOrder[]>("/admin/tickets/orders"),
  decide: (orderId: string, action: "confirm" | "reject" | "refunded") => call<TicketOrder>(`/admin/tickets/orders/${orderId}/${action}`, "POST"),
  checkIn: (code: string) => call<TicketOrder>("/admin/tickets/check-in", "POST", { code }),
};
