'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Headphones, MessageSquare, Clock, AlertTriangle, CheckCircle2,
  User, Building2, ArrowUpRight, Send, Tag, Activity, Search,
  ChevronDown, Filter, ShieldOff, Layers,
} from 'lucide-react';
import PageHeader from '@/components/common/PageHeader';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useUIStore } from '@/lib/store/uiStore';
import { supportApi, canDo } from '@/lib/api/support';
import TicketActions from '@/components/support/TicketActions';
import TicketActivity from '@/components/support/TicketActivity';
import SupportReports from '@/components/support/SupportReports';
import SupportTeam from '@/components/support/SupportTeam';
import SupportSites from '@/components/support/SupportSites';
import CreateDialog from '@/components/common/CreateDialog';
import { formatRelative, formatDateTime } from '@/lib/utils/format';
import type {
  SupportTicket, TicketMessage, TicketStatus, TicketPriority, SupportMe, SupportSite,
} from '@/lib/types/support.types';
import { cn } from '@/lib/utils/cn';

// ── Status badge ──────────────────────────────────────────────────────────────

const STATUS_COLORS: Record<TicketStatus, string> = {
  open:       'text-blue-400 border-blue-500/50',
  pending:    'text-yellow-400 border-yellow-500/50',
  resolved:   'text-green-400 border-green-500/50',
  closed:     'text-muted-foreground',
  escalated:  'text-red-400 border-red-500/50',
};

const PRIORITY_COLORS: Record<TicketPriority, string> = {
  low:    'text-muted-foreground',
  medium: 'text-blue-400',
  high:   'text-orange-400',
  urgent: 'text-red-400',
};

function TicketStatusBadge({ status }: { status: TicketStatus }) {
  return (
    <Badge variant="outline" className={cn('text-[10px] h-4 px-1.5 capitalize', STATUS_COLORS[status])}>
      {status}
    </Badge>
  );
}

function PriorityBadge({ priority }: { priority: TicketPriority }) {
  return (
    <span className={cn('text-[10px] font-semibold uppercase tracking-wide', PRIORITY_COLORS[priority])}>
      {priority}
    </span>
  );
}

// ── Ticket row ────────────────────────────────────────────────────────────────

function TicketRow({ ticket, selected, onClick }: { ticket: SupportTicket; selected: boolean; onClick: () => void }) {
  return (
    <div
      onClick={onClick}
      className={cn(
        'flex items-start gap-3 py-3 px-3 border-b last:border-0 cursor-pointer transition-colors hover:bg-muted/40',
        selected && 'bg-muted/60'
      )}
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-mono text-muted-foreground">{ticket.ticketNumber}</span>
          <TicketStatusBadge status={ticket.status} />
          {ticket.slaBreached && <Badge variant="destructive" className="text-[10px] h-4 px-1">SLA!</Badge>}
          {ticket.escalationLevel > 0 && <Badge variant="outline" className="text-[10px] h-4 px-1 text-red-400 border-red-500/50">L{ticket.escalationLevel}</Badge>}
          {ticket.siteName && <Badge variant="secondary" className="text-[10px] h-4 px-1">{ticket.siteName}</Badge>}
        </div>
        <p className="text-sm font-medium mt-0.5 leading-tight truncate">{ticket.subject}</p>
        <div className="flex items-center gap-2 mt-1 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1"><User className="h-3 w-3" />{ticket.userName}</span>
          {ticket.orgName && <span className="flex items-center gap-1"><Building2 className="h-3 w-3" />{ticket.orgName}</span>}
        </div>
      </div>
      <div className="shrink-0 text-right">
        <PriorityBadge priority={ticket.priority} />
        <p className="text-[10px] text-muted-foreground mt-1">{formatRelative(ticket.updatedAt)}</p>
        <p className="text-[10px] text-muted-foreground">{ticket.messageCount} msgs</p>
      </div>
    </div>
  );
}

// ── Ticket detail ─────────────────────────────────────────────────────────────

function TicketDetail({ ticket, me, onChanged }: { ticket: SupportTicket; me: SupportMe; onChanged: (t: SupportTicket) => void }) {
  const [view, setView] = useState<'conversation' | 'history'>('conversation');
  const canReply = canDo(me, 'ticket.reply');
  const canNote = canDo(me, 'ticket.note');
  const [reply, setReply] = useState('');
  const [isInternal, setIsInternal] = useState(!canReply); // note-only roles start on the note tab
  const qc = useQueryClient();

  const { data: messagesData, isLoading } = useQuery({
    queryKey: ['ticket-messages', ticket.id],
    queryFn: () => supportApi.listMessages(ticket.id).then((r) => r.data.data),
  });

  const sendMsg = useMutation({
    mutationFn: () => supportApi.sendMessage(ticket.id, { body: reply, isInternal }),
    onSuccess: (r) => {
      setReply('');
      if (!isInternal && r.data.data.emailDelivered === false) toast.warning('Saved, but the customer email could not be sent. Check email settings.');
      void qc.invalidateQueries({ queryKey: ['ticket-messages', ticket.id] });
      void qc.invalidateQueries({ queryKey: ['ticket-activity', ticket.id] });
      void qc.invalidateQueries({ queryKey: ['support-tickets'] });
    },
    onError: () => toast.error('Could not send'),
  });

  const messages: TicketMessage[] = messagesData ?? [];

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="border-b px-4 py-3">
        <div className="flex items-start gap-2">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span className="text-xs font-mono text-muted-foreground">{ticket.ticketNumber}</span>
              <TicketStatusBadge status={ticket.status} />
              <PriorityBadge priority={ticket.priority} />
            </div>
            <h2 className="text-sm font-semibold leading-tight">{ticket.subject}</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {ticket.userEmail}{ticket.siteName ? ' · ' + ticket.siteName : ''}{ticket.sourceHost ? ' (' + ticket.sourceHost + ')' : ''} · via {ticket.channel}
              {ticket.assigneeName ? ' · assigned to ' + ticket.assigneeName : ' · unassigned'}
              {ticket.escalationLevel > 0 ? ' · escalated to ' + (ticket.escalatedToRole ?? '').replace('support_', '') : ''}
            </p>
          </div>
        </div>
      </div>

      <TicketActions ticket={ticket} me={me} onChanged={onChanged} />

      <div className="flex gap-1 border-b px-3 py-1">
        <Button variant={view === 'conversation' ? 'secondary' : 'ghost'} size="sm" className="h-6 px-2 text-xs" onClick={() => setView('conversation')}>Conversation</Button>
        {canDo(me, 'activity.read') && <Button variant={view === 'history' ? 'secondary' : 'ghost'} size="sm" className="h-6 px-2 text-xs" onClick={() => setView('history')}>History</Button>}
      </div>

      {view === 'history' ? <TicketActivity ticketId={ticket.id} /> : (<>
      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3" style={{ maxHeight: 420 }}>
        {isLoading ? (
          <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}</div>
        ) : messages.map((msg) => (
          <div key={msg.id} className={cn(
            'rounded-lg p-3 text-xs',
            msg.authorRole === 'user' ? 'bg-muted ml-4' : msg.isInternal ? 'bg-yellow-500/5 border border-yellow-500/20' : 'bg-blue-500/5 border border-blue-500/20 mr-4'
          )}>
            <div className="flex items-center justify-between mb-1">
              <span className="font-medium">{msg.authorName}</span>
              {msg.isInternal && <Badge variant="outline" className="text-[10px] h-4 px-1 text-yellow-500 border-yellow-500/50">Internal</Badge>}
              {msg.senderVerified === false && <Badge variant="outline" className="text-[10px] h-4 px-1 text-orange-500 border-orange-500/50" title="Not proven to come from this email address. Do not disclose account details on the strength of it.">Unverified sender</Badge>}
              <span className="text-muted-foreground">{formatDateTime(msg.createdAt)}</span>
            </div>
            <p className="leading-relaxed whitespace-pre-wrap">{msg.body}</p>
          </div>
        ))}
      </div>

      {/* Reply */}
      {(canReply || canNote) && ticket.status !== 'closed' && (
      <div className="border-t px-4 py-3 space-y-2">
        <div className="flex items-center gap-2 mb-1">
          {canReply && <Button
            variant={isInternal ? 'secondary' : 'ghost'}
            size="sm"
            className="text-xs h-6 px-2"
            onClick={() => setIsInternal(false)}
          >
            Reply
          </Button>}
          <Button
            variant={isInternal ? 'secondary' : 'ghost'}
            size="sm"
            className="text-xs h-6 px-2"
            onClick={() => setIsInternal(true)}
          >
            Internal Note
          </Button>
        </div>
        <Textarea
          placeholder={isInternal ? 'Add internal note…' : 'Write reply…'}
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          className="min-h-[80px] text-xs"
        />
        <div className="flex justify-end">
          <Button
            size="sm"
            className="gap-1.5 text-xs"
            onClick={() => sendMsg.mutate()}
            disabled={!reply.trim() || sendMsg.isPending}
          >
            <Send className="h-3.5 w-3.5" />
            {isInternal ? 'Add Note' : 'Send Reply'}
          </Button>
        </div>
      </div>
      )}
      </>)}
    </div>
  );
}

// ── Stats strip ───────────────────────────────────────────────────────────────

function SupportStatCard({ label, value, icon: Icon, color }: { label: string; value: string | number; icon: React.ComponentType<{className?: string}>; color: string }) {
  return (
    <Card>
      <CardContent className="pt-5">
        <div className="flex items-center justify-between mb-1.5">
          <p className="text-xs text-muted-foreground">{label}</p>
          <Icon className={cn('h-4 w-4', color)} />
        </div>
        <p className="text-2xl font-bold">{value}</p>
      </CardContent>
    </Card>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function SupportPage() {
  const { setBreadcrumbs } = useUIStore();
  const searchParams = useSearchParams();
  const [tab, setTab] = useState(searchParams.get('tab') ?? 'tickets');
  const [siteFilter, setSiteFilter] = useState('all');
  const [queue, setQueue] = useState<'all' | 'mine' | 'escalated'>('all');
  const [statusFilter, setStatusFilter] = useState<string>('open');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);

  useEffect(() => { setBreadcrumbs([{ label: 'Support Center' }]); }, [setBreadcrumbs]);

  // Who am I on the desk? Everything below is gated on this; the server re-checks each call.
  const { data: me, isLoading: meLoading, isError: noDesk } = useQuery({
    queryKey: ['support-me'], retry: false, staleTime: 60_000,
    queryFn: () => supportApi.me().then((r) => r.data.data),
  });
  const { data: sites } = useQuery({ queryKey: ['support-sites'], enabled: !!me, queryFn: () => supportApi.listSites().then((r) => r.data.data) });
  const siteList: SupportSite[] = sites ?? [];
  const siteParam = siteFilter === 'all' ? undefined : siteFilter;

  const { data: stats }  = useQuery({ queryKey: ['support-stats', siteParam], enabled: !!me, queryFn: () => supportApi.getStats({ siteId: siteParam }).then((r) => r.data.data), refetchInterval: 30_000 });
  const { data: tickets, isLoading } = useQuery({
    queryKey: ['support-tickets', { status: statusFilter, priority: priorityFilter === 'all' ? undefined : priorityFilter, search, siteParam, queue }],
    enabled: !!me,
    queryFn: () => supportApi.listTickets({
      page: 1, limit: 50,
      siteId: siteParam, mine: queue === 'mine' || undefined, escalated: queue === 'escalated' || undefined,
      status: (queue === 'escalated' ? 'all' : statusFilter) as TicketStatus,
      priority: priorityFilter === 'all' ? undefined : priorityFilter as TicketPriority,
      search: search || undefined,
    }).then((r) => r.data.data),
  });

  const ticketList: SupportTicket[] = tickets?.data ?? [];
  const urgentCount = ticketList.filter((t) => t.priority === 'urgent').length;

  if (meLoading) return <Skeleton className="h-64 w-full" />;
  if (noDesk || !me) {
    return (
      <Card className="mx-auto mt-10 max-w-lg">
        <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
          <ShieldOff className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm font-medium">You are not on the support desk</p>
          <p className="text-xs text-muted-foreground">Ask a support manager or a platform administrator to grant you access, then sign in again.</p>
        </CardContent>
      </Card>
    );
  }
  const sitePicker = siteList.length > 1;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Support Center"
        description="One desk for every Baalvion site: tickets, escalations, reports and customer feedback"
        actions={
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="gap-1 capitalize"><Layers className="h-3 w-3" />{me.role.replace('support_', '')} · {me.allSites ? 'all sites' : `${me.siteIds.length} site${me.siteIds.length === 1 ? '' : 's'}`}</Badge>
            {sitePicker && (
              <Select value={siteFilter} onValueChange={(v) => { setSiteFilter(v); setSelectedTicket(null); }}>
                <SelectTrigger className="h-8 w-44 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" className="text-xs">All my sites</SelectItem>
                  {siteList.map((s) => <SelectItem key={s.id} value={s.id} className="text-xs">{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
            <Badge variant="outline" className="gap-1"><Activity className="h-3 w-3 text-green-500" />Live</Badge>
          </div>
        }
      />

      {/* KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        <SupportStatCard label="Open Tickets"      value={stats?.openTickets ?? '—'}       icon={MessageSquare} color="text-blue-500"   />
        <SupportStatCard label="Pending"           value={stats?.pendingTickets ?? '—'}    icon={Clock}         color="text-yellow-500" />
        <SupportStatCard label="Escalated"         value={stats?.escalatedTickets ?? '—'} icon={ArrowUpRight}  color={stats && stats.escalatedTickets > 0 ? 'text-red-500' : 'text-muted-foreground'} />
        <SupportStatCard label="Resolved Today"   value={stats?.resolvedToday ?? '—'}     icon={CheckCircle2}  color="text-green-500"  />
        <SupportStatCard label="Satisfaction"      value={stats?.csat != null ? stats.csat + ' / 5' : '—'} icon={User} color="text-purple-500" />
        <SupportStatCard
          label="SLA Breaches"
          value={stats?.slaBreached ?? '—'}
          icon={AlertTriangle}
          color={stats && stats.slaBreached > 0 ? 'text-red-500' : 'text-muted-foreground'}
        />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-4">
          <TabsTrigger value="tickets">
            Tickets
            {urgentCount > 0 && <Badge variant="destructive" className="ml-1.5 text-[10px] h-4 px-1">{urgentCount} urgent</Badge>}
          </TabsTrigger>
          {canDo(me, 'report.read') && <TabsTrigger value="reports">Reports</TabsTrigger>}
          {canDo(me, 'agent.read') && <TabsTrigger value="team">Team</TabsTrigger>}
          {canDo(me, 'site.read') && <TabsTrigger value="sites">Sites</TabsTrigger>}
          <TabsTrigger value="macros">Macros</TabsTrigger>
        </TabsList>

        {/* Tickets */}
        <TabsContent value="tickets">
          <div className="grid lg:grid-cols-5 gap-6">
            {/* Ticket list */}
            <div className="lg:col-span-2">
              <Card className="h-full">
                <CardHeader className="pb-2">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                      <Input
                        placeholder="Search…"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="pl-7 h-7 text-xs"
                      />
                    </div>
                  </div>
                  <div className="mt-2 flex gap-1">
                    {(['all', 'mine', 'escalated'] as const).map((qv) => (
                      <Button key={qv} size="sm" variant={queue === qv ? 'secondary' : 'ghost'} className="h-6 px-2 text-xs capitalize" onClick={() => setQueue(qv)}>
                        {qv === 'all' ? 'Queue' : qv === 'mine' ? 'My tickets' : 'Escalations'}
                      </Button>
                    ))}
                  </div>
                  <div className="flex gap-2 mt-2">
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                      <SelectTrigger className="h-7 text-xs flex-1">
                        <SelectValue placeholder="Status" />
                      </SelectTrigger>
                      <SelectContent>
                        {['all', 'open', 'pending', 'resolved', 'closed', 'escalated'].map((s) => (
                          <SelectItem key={s} value={s} className="text-xs capitalize">{s}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                      <SelectTrigger className="h-7 text-xs flex-1">
                        <SelectValue placeholder="Priority" />
                      </SelectTrigger>
                      <SelectContent>
                        {['all', 'urgent', 'high', 'medium', 'low'].map((p) => (
                          <SelectItem key={p} value={p} className="text-xs capitalize">{p}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-y-auto" style={{ maxHeight: 600 }}>
                    {isLoading ? (
                      <div className="p-4 space-y-3">
                        {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-20 w-full" />)}
                      </div>
                    ) : ticketList.length === 0 ? (
                      <div className="flex flex-col items-center py-10 gap-2 text-muted-foreground">
                        <Headphones className="h-8 w-8 opacity-30" />
                        <p className="text-sm">No tickets found</p>
                      </div>
                    ) : (
                      ticketList.map((t) => (
                        <TicketRow
                          key={t.id}
                          ticket={t}
                          selected={selectedTicket?.id === t.id}
                          onClick={() => setSelectedTicket(t)}
                        />
                      ))
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Ticket detail */}
            <div className="lg:col-span-3">
              {selectedTicket ? (
                <Card className="h-full">
                  <TicketDetail key={selectedTicket.id} ticket={selectedTicket} me={me} onChanged={setSelectedTicket} />
                </Card>
              ) : (
                <Card className="h-full flex items-center justify-center">
                  <div className="text-center text-muted-foreground py-20">
                    <MessageSquare className="h-10 w-10 mx-auto mb-3 opacity-30" />
                    <p className="text-sm">Select a ticket to view details</p>
                  </div>
                </Card>
              )}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="reports"><SupportReports me={me} sites={siteList} /></TabsContent>
        <TabsContent value="team"><SupportTeam me={me} sites={siteList} /></TabsContent>
        <TabsContent value="sites"><SupportSites me={me} sites={siteList} /></TabsContent>

        {/* Macros */}
        <TabsContent value="macros">
          <MacrosPanel me={me} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ── Macros panel ──────────────────────────────────────────────────────────────

function MacrosPanel({ me }: { me: SupportMe }) {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['support-macros'],
    queryFn: () => supportApi.listMacros().then((r) => r.data.data),
  });
  const macros = data ?? [];

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Tag className="h-4 w-4" /> Canned Replies & Macros
          </CardTitle>
          {canDo(me, 'macro.manage') && <CreateDialog
            trigger="New Macro"
            triggerProps={{ size: 'sm', variant: 'outline', className: 'text-xs gap-1.5' }}
            title="New canned reply"
            description="A reusable reply agents can insert into any ticket."
            successMessage="Macro created"
            fields={[
              { name: 'name', label: 'Name', required: true, placeholder: 'Refund policy', maxLength: 120 },
              { name: 'category', label: 'Category', placeholder: 'billing', maxLength: 60, help: 'Optional. Groups macros in the picker.' },
              { name: 'siteId', label: 'Site id', placeholder: me.allSites ? 'empty = every site' : me.siteIds[0], maxLength: 64, help: me.allSites ? 'Empty makes the macro available on every site.' : 'Defaults to your site.' },
              { name: 'body', label: 'Reply text', type: 'textarea', required: true, maxLength: 4000 },
            ]}
            onSubmit={async (v) => {
              await supportApi.createMacro({ name: v.name, category: v.category || 'general', body: v.body, siteId: v.siteId || (me.allSites ? null : me.siteIds[0]) });
              await qc.invalidateQueries({ queryKey: ['support-macros'] });
            }}
          />}
        </div>
        <CardDescription>Reusable reply templates for common support scenarios</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-3">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
        ) : macros.length === 0 ? (
          <div className="flex flex-col items-center py-10 gap-2 text-muted-foreground">
            <Tag className="h-8 w-8 opacity-30" />
            <p className="text-sm">No macros created yet</p>
          </div>
        ) : (
          <div>
            {macros.map((m) => (
              <div key={m.id} className="flex items-center gap-3 py-3 border-b last:border-0">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium">{m.name}</p>
                  <p className="text-xs text-muted-foreground truncate">{m.body.substring(0, 80)}{m.body.length > 80 ? '…' : ''}</p>
                </div>
                <div className="shrink-0 text-right">
                  <Badge variant="secondary" className="text-[10px] h-4 px-1">{m.category}</Badge>
                  <p className="text-[10px] text-muted-foreground mt-1">{m.siteId ?? 'all sites'}</p>
                  <p className="text-[10px] text-muted-foreground mt-1">{m.usageCount} uses</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
