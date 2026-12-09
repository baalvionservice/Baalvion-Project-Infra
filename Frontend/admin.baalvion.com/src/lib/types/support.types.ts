export type TicketStatus = 'open' | 'pending' | 'resolved' | 'closed' | 'escalated';
export type TicketPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TicketCategory = 'billing' | 'technical' | 'account' | 'security' | 'feature_request' | 'abuse' | 'other';

export interface SupportTicket {
  id:           string;
  ticketNumber: string;
  subject:      string;
  description:  string;
  status:       TicketStatus;
  priority:     TicketPriority;
  category:     TicketCategory;
  /** Which Baalvion site the request came from (an id in @baalvion/sites). Null = pre-multi-brand legacy ticket. */
  siteId:       string | null;
  siteName:     string | null;
  sourceHost:   string | null;
  channel:      string;
  escalationLevel: number;
  escalatedToRole: string | null;
  escalatedAt:  string | null;
  closedAt:     string | null;
  userId:       string | null;
  userEmail:    string;
  userName:     string;
  orgId:        string | null;
  orgName:      string | null;
  assigneeId:   string | null;
  assigneeName: string | null;
  tags:         string[];
  slaDeadline:  string | null;
  slaBreached:  boolean;
  messageCount: number;
  firstResponseAt: string | null;
  resolvedAt:   string | null;
  createdAt:    string;
  updatedAt:    string;
}

export interface TicketMessage {
  id:          string;
  ticketId:    string;
  authorId:    string;
  authorName:  string;
  authorRole:  'user' | 'agent' | 'system';
  channel?:    string;
  body:        string;
  isInternal:  boolean;
  /** Customer messages only: false = we cannot show it came from the requester's mailbox. */
  senderVerified?: boolean | null;
  attachments: Array<{ name: string; url: string; size: number }>;
  createdAt:   string;
}

export interface CustomerTimeline {
  userId:       string;
  email:        string;
  name:         string;
  plan:         string;
  signedUpAt:   string;
  lastActiveAt: string;
  events:       Array<{
    id:        string;
    type:      'auth' | 'payment' | 'support' | 'security' | 'account';
    action:    string;
    meta:      Record<string, unknown>;
    createdAt: string;
  }>;
  tickets:      SupportTicket[];
  payments:     Array<{ id: string; amount: number; currency: string; status: string; createdAt: string }>;
}

export interface SupportStats {
  openTickets:       number;
  pendingTickets:    number;
  escalatedTickets:  number;
  resolvedToday:     number;
  avgFirstResponseMs: number;
  avgResolutionMs:   number;
  slaBreached:       number;
  csat:              number | null;
  csatResponses:     number;
}

export interface Macro {
  id:       string;
  name:     string;
  body:     string;
  category: string;
  /** null = usable by every brand */
  siteId:   string | null;
  usageCount: number;
}

export type SupportRole = 'support_readonly' | 'support_agent' | 'support_lead' | 'support_manager' | 'platform_admin';

/** The caller's own standing on the desk — drives which tabs and buttons render. */
export interface SupportMe {
  userId:      string;
  role:        SupportRole;
  allSites:    boolean;
  siteIds:     string[];
  platform:    boolean;
  permissions: string[];
}

export interface SupportSite {
  id:           string;
  name:         string;
  domain:       string | null;
  status:       string;
  enabled:      boolean;
  supportEmail: string | null;
  slaHours:     Partial<Record<TicketPriority, number>> | null;
  autoAck:      boolean;
}

export interface ActivityEntry {
  id:         string;
  actorType:  'staff' | 'customer' | 'system' | 'email';
  actorId:    string | null;
  actorLabel: string | null;
  action:     string;
  details:    Record<string, unknown>;
  createdAt:  string;
}

export interface SupportAgent {
  userId:      string;
  email:       string;
  displayName: string;
  role:        Exclude<SupportRole, 'platform_admin'>;
  allSites:    boolean;
  siteIds:     string[];
  status:      'active' | 'suspended';
}

export interface Keyed { key: string; count: number }
export interface ReportSummary {
  range:    { from: string; to: string };
  totals:   { created: number; resolved: number; open: number; escalated: number; slaBreached: number; viaEmail: number; avgFirstResponseSeconds: number; avgResolutionSeconds: number };
  csat:     { average: number | null; responses: number; lowRatings: number };
  byStatus: Keyed[]; byPriority: Keyed[]; byCategory: Keyed[];
  bySite:   Array<{ siteId: string | null; siteName: string; created: number; open: number; slaBreached: number; avgFirstResponseSeconds: number; csat: number | null }>;
  perDay:   Array<{ day: string; created: number }>;
}
export interface AgentReportRow {
  agentId: string; name: string; assigned: number; resolved: number; open: number; slaBreached: number; avgResolutionSeconds: number; csat: number | null;
}
