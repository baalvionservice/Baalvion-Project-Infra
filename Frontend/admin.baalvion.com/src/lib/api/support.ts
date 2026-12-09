import { adminApiClient } from './client';
import type { ApiResponse, PaginatedResponse, PaginationParams } from '@/lib/types/common.types';
import type {
  SupportTicket, TicketMessage, CustomerTimeline, SupportStats, Macro,
  TicketStatus, TicketPriority, TicketCategory,
  SupportMe, SupportSite, ActivityEntry, SupportAgent, ReportSummary, AgentReportRow,
} from '@/lib/types/support.types';

export interface ReportParams { siteId?: string; from?: string; to?: string }

export const supportApi = {
  // Who am I on the desk? 403 means "signed in, but not support staff".
  me: () => adminApiClient.get<ApiResponse<SupportMe>>('/support/me'),

  // Stats
  getStats: (params?: { siteId?: string }) =>
    adminApiClient.get<ApiResponse<SupportStats>>('/support/stats', { params }),

  // Sites (brands)
  listSites: () => adminApiClient.get<ApiResponse<SupportSite[]>>('/support/sites'),
  updateSite: (siteId: string, data: Partial<Pick<SupportSite, 'enabled' | 'supportEmail' | 'slaHours' | 'autoAck'>>) =>
    adminApiClient.put<ApiResponse<SupportSite>>(`/support/sites/${encodeURIComponent(siteId)}`, data),

  // Tickets
  listTickets: (params?: PaginationParams & {
    status?: TicketStatus;
    priority?: TicketPriority;
    category?: TicketCategory;
    assigneeId?: string;
    search?: string;
    siteId?: string;
    escalated?: boolean;
    mine?: boolean;
  }) =>
    adminApiClient.get<ApiResponse<PaginatedResponse<SupportTicket>>>('/support/tickets', { params }),

  getTicket: (id: string) =>
    adminApiClient.get<ApiResponse<SupportTicket>>(`/support/tickets/${id}`),

  updateTicket: (id: string, data: Partial<Pick<SupportTicket, 'status' | 'priority' | 'assigneeId' | 'tags'>>) =>
    adminApiClient.patch<ApiResponse<SupportTicket>>(`/support/tickets/${id}`, data),

  assignTicket: (id: string, assigneeId: string) =>
    adminApiClient.post<ApiResponse<SupportTicket>>(`/support/tickets/${id}/assign`, { assigneeId }),

  escalateTicket: (id: string, reason: string) =>
    adminApiClient.post<ApiResponse<SupportTicket>>(`/support/tickets/${id}/escalate`, { reason }),

  revokeCustomerAccess: (id: string) =>
    adminApiClient.post<ApiResponse<{ revoked: boolean }>>(`/support/tickets/${id}/revoke-access`, {}),
  closeTicket: (id: string, resolution: string) =>
    adminApiClient.post<ApiResponse<SupportTicket>>(`/support/tickets/${id}/close`, { resolution }),

  // Messages + history
  listMessages: (ticketId: string) =>
    adminApiClient.get<ApiResponse<TicketMessage[]>>(`/support/tickets/${ticketId}/messages`),

  sendMessage: (ticketId: string, data: { body: string; isInternal: boolean }) =>
    adminApiClient.post<ApiResponse<TicketMessage & { emailDelivered: boolean | null }>>(`/support/tickets/${ticketId}/messages`, data),

  listActivity: (ticketId: string) =>
    adminApiClient.get<ApiResponse<ActivityEntry[]>>(`/support/tickets/${ticketId}/activity`),

  // Customer timeline
  getCustomerTimeline: (userId: string) =>
    adminApiClient.get<ApiResponse<CustomerTimeline>>(`/support/customers/${userId}/timeline`),

  // Macros
  listMacros: (params?: { siteId?: string }) =>
    adminApiClient.get<ApiResponse<Macro[]>>('/support/macros', { params }),

  createMacro: (data: Partial<Macro>) =>
    adminApiClient.post<ApiResponse<Macro>>('/support/macros', data),

  updateMacro: (id: string, data: Partial<Macro>) =>
    adminApiClient.patch<ApiResponse<Macro>>(`/support/macros/${id}`, data),

  deleteMacro: (id: string) =>
    adminApiClient.delete<ApiResponse<void>>(`/support/macros/${id}`),

  // Reports
  reportSummary: (params?: ReportParams) =>
    adminApiClient.get<ApiResponse<ReportSummary>>('/support/reports/summary', { params }),
  reportAgents: (params?: ReportParams) =>
    adminApiClient.get<ApiResponse<AgentReportRow[]>>('/support/reports/agents', { params }),
  /** CSV is fetched through the authenticated client (a plain link would carry no bearer token). */
  reportCsv: (params?: ReportParams) =>
    adminApiClient.get<Blob>('/support/reports/tickets.csv', { params, responseType: 'blob' }),

  // Team
  listAgents: () => adminApiClient.get<ApiResponse<SupportAgent[]>>('/support/agents'),
  grantAgent: (data: { email: string; role: string; allSites?: boolean; siteIds?: string[]; displayName?: string }) =>
    adminApiClient.post<ApiResponse<SupportAgent>>('/support/agents', data),
  setAgentStatus: (userId: string, status: 'active' | 'suspended') =>
    adminApiClient.patch<ApiResponse<SupportAgent>>(`/support/agents/${userId}/status`, { status }),

  // Customer privacy (managers)
  exportCustomer: (email: string) =>
    adminApiClient.post<ApiResponse<unknown>>('/support/privacy/export', { email }),
  eraseCustomer: (email: string, reason: string) =>
    adminApiClient.post<ApiResponse<{ ticketsAnonymized: number; inboundRecordsCleared: number }>>('/support/privacy/erase', { email, reason }),
};

/** True when the signed-in desk user holds `permission` (the server re-checks every call). */
export const canDo = (me: SupportMe | undefined, permission: string): boolean =>
  !!me && me.permissions.includes(permission);
