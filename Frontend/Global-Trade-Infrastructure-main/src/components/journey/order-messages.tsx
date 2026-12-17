'use client';

/**
 * @file order-messages.tsx
 * @description Messages between the organisations on one order. The server decides which channels
 * this organisation may use: "Buyer and seller" is private to those two (price talk stays there),
 * "Everyone on the order" includes any forwarder or broker. Messages cannot be edited or deleted.
 */
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, MessageSquare, Send } from 'lucide-react';
import { journeyService, type MessageChannel } from '@/services/journey-service';
import { roleLabel } from '@/lib/journey-labels';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { EmptyState, InlineError, Panel, PanelSkeleton } from '@/components/dashboard/dashboard-kit';

const CHANNEL_LABEL: Record<MessageChannel, string> = { private: 'Buyer and seller', shared: 'Everyone on the order' };
const CHANNEL_HINT: Record<MessageChannel, string> = {
  private: 'Only the buyer and the seller can read this. Use it for prices and payment.',
  shared: 'Everyone on this order can read this, including the forwarder and the customs broker. Do not put prices here.',
};
const MAX = 4000;

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function OrderMessages({ journeyId }: { journeyId: string }) {
  const qc = useQueryClient();
  const [channel, setChannel] = useState<MessageChannel>('shared');
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLUListElement>(null);

  const thread = useQuery({
    queryKey: ['journeys', journeyId, 'messages', channel],
    queryFn: () => journeyService.messages(journeyId, channel),
    retry: 1,
    staleTime: 5_000,
    refetchInterval: 15_000,
    enabled: !!journeyId,
  });

  const channels = thread.data?.channels ?? [];
  const messages = thread.data?.messages ?? [];
  const unread = thread.data?.unread ?? 0;

  // Opening a channel with new messages marks it read.
  useEffect(() => {
    if (!unread) return;
    void journeyService.markRead(journeyId, channel).then(() => qc.invalidateQueries({ queryKey: ['journeys', journeyId, 'messages', channel] }));
  }, [unread, journeyId, channel, qc]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const send = useMutation({
    mutationFn: (body: string) => journeyService.send(journeyId, channel, body),
    onSuccess: () => {
      setDraft('');
      void qc.invalidateQueries({ queryKey: ['journeys', journeyId, 'messages', channel] });
    },
  });

  const text = draft.trim();
  const canSend = text.length > 0 && text.length <= MAX && !send.isPending;

  return (
    <Panel title="Messages" description="Talk to the other side of this order. Everything stays with the order.">
      {channels.length > 1 && (
        <div role="group" aria-label="Who can read this" className="mb-3 flex flex-wrap gap-2">
          {channels.map((c) => (
            <Button key={c} type="button" size="sm" variant={c === channel ? 'default' : 'outline'} aria-pressed={c === channel} className="min-h-11" onClick={() => setChannel(c)}>
              {CHANNEL_LABEL[c]}
            </Button>
          ))}
        </div>
      )}
      <p className="mb-3 text-sm text-muted-foreground">{CHANNEL_HINT[channel]}</p>

      {thread.isLoading && <PanelSkeleton rows={2} />}
      {thread.isError && <InlineError message="We couldn't load the messages." onRetry={() => void thread.refetch()} />}
      {thread.data && messages.length === 0 && (
        <EmptyState icon={MessageSquare} title="No messages yet" description="Write the first message below." />
      )}
      {messages.length > 0 && (
        <ul ref={listRef} aria-label="Messages" aria-live="polite" className="mb-4 max-h-96 space-y-3 overflow-y-auto pr-1">
          {messages.map((m) => (
            <li key={m.id} className={cn('flex', m.mine ? 'justify-end' : 'justify-start')}>
              <div className={cn('max-w-[85%] rounded-lg px-3 py-2 text-sm', m.mine ? 'bg-primary text-primary-foreground' : 'bg-muted')}>
                <p className={cn('mb-0.5 text-xs font-medium', m.mine ? 'text-primary-foreground/80' : 'text-muted-foreground')}>
                  {m.mine ? 'You' : roleLabel(m.senderRole)} · {when(m.createdAt)}
                </p>
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
              </div>
            </li>
          ))}
        </ul>
      )}

      {thread.data && (
        <form
          className="space-y-2"
          onSubmit={(e) => { e.preventDefault(); if (canSend) send.mutate(text); }}
        >
          <label htmlFor="order-message" className="text-sm font-medium">Your message</label>
          <Textarea
            id="order-message"
            value={draft}
            maxLength={MAX}
            rows={3}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && canSend) { e.preventDefault(); send.mutate(text); } }}
            placeholder="Write to the other side of this order"
          />
          {send.isError && <p role="alert" className="text-sm text-destructive">{(send.error as Error).message}</p>}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground">Messages cannot be edited or deleted.</span>
            <Button type="submit" disabled={!canSend} className="min-h-11">
              {send.isPending ? <Loader2 aria-hidden className="mr-2 h-4 w-4 animate-spin" /> : <Send aria-hidden className="mr-2 h-4 w-4" />}
              Send
            </Button>
          </div>
        </form>
      )}
    </Panel>
  );
}
