'use client';

import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { AxiosError } from 'axios';
import { serviceClients, normalizeError } from '@/lib/api/client';
import PageHeader from '@/components/common/PageHeader';
import { useUIStore } from '@/lib/store/uiStore';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Check, X, ShieldOff, Eye, AlertTriangle } from 'lucide-react';

/**
 * Directory ownership claims — the reviewer's queue.
 *
 * Every action here is a real decision with consequences on a public page, so the screen is
 * built to make the reviewer's job possible rather than fast: before approving, they can see
 * the claimant, the verification method, whether the code was actually completed, and where
 * each canonical field currently comes from.
 *
 * Authorization is NOT enforced here. The service checks the reviewer's role on every call;
 * this page only avoids showing controls that would be refused. A UI that hid a button would
 * be a suggestion, not a boundary.
 */

interface ClaimRow {
  id: string;
  business_id: string;
  claimant_user_id: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'revoked';
  verification_method: string;
  verification_reference: string | null;
  verification_completed_at: string | null;
  verification_destination_masked: string | null;
  verification_channel: string | null;
  claimant_note: string | null;
  rejection_reason: string | null;
  reviewer_id: string | null;
  submitted_at: string;
  reviewed_at: string | null;
  business?: { id: string; name: string; slug: string; status: string };
}

interface ProvenanceRow {
  field: string;
  layer: 'owner' | 'provider';
  providerKey: string | null;
  claimId: string | null;
}

const STATUS_STYLES: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-800',
  approved: 'bg-emerald-100 text-emerald-700',
  rejected: 'bg-red-100 text-red-700',
  cancelled: 'bg-gray-100 text-gray-600',
  revoked: 'bg-red-100 text-red-700',
};

const METHOD_LABELS: Record<string, string> = {
  email_domain: 'Email at business domain',
  phone_code: 'Phone code',
  document_review: 'Document review',
  provider_assisted: 'Provider assisted',
  manual_review: 'Manual review',
};

// Methods where a code must actually have been completed before approval is defensible.
// Mirrors DirectoryBusinessClaim.METHODS_REQUIRING_COMPLETION; the service enforces it and
// will refuse the request — this only warns the reviewer first.
const METHODS_REQUIRING_CODE = new Set(['email_domain', 'phone_code']);

export default function DirectoryClaimsPage() {
  const { setBreadcrumbs } = useUIStore();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('pending');
  const [selected, setSelected] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setBreadcrumbs([
      { label: 'Imperialpedia', href: '/imperialpedia' },
      { label: 'Directory', href: '/imperialpedia/directory/claims' },
      { label: 'Claims' },
    ]);
  }, [setBreadcrumbs]);

  const { data, isLoading } = useQuery({
    queryKey: ['imperialpedia', 'directory', 'claims', { status }],
    queryFn: () =>
      serviceClients.imperialpedia
        .get('/admin/directory/claims', { params: { perPage: 50, ...(status !== 'all' ? { status } : {}) } })
        .then((r) => r.data?.data),
  });

  // Loaded only for the expanded row, so opening the queue does not fan out a request per claim.
  const { data: detail } = useQuery({
    enabled: Boolean(selected),
    queryKey: ['imperialpedia', 'directory', 'claim', selected],
    queryFn: () =>
      serviceClients.imperialpedia.get(`/admin/directory/claims/${selected}`).then((r) => r.data?.data),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['imperialpedia', 'directory', 'claims'] });
    queryClient.invalidateQueries({ queryKey: ['imperialpedia', 'directory', 'claim'] });
  };

  // Called directly, not through a wrapper: a hook invoked inside a helper function is a
  // rules-of-hooks violation waiting to break the moment the call becomes conditional.
  const onDone = () => { setReason(''); invalidate(); };
  const approve = useReviewMutation('approve', setActionError, onDone);
  const reject = useReviewMutation('reject', setActionError, onDone);
  const revoke = useReviewMutation('revoke', setActionError, onDone);

  const claims: ClaimRow[] = data?.claims ?? [];

  return (
    <div>
      <PageHeader
        title="Directory claims"
        description="Ownership claims on business listings. Approving one grants the claimant edit rights and marks the listing owner-verified."
        actions={
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              {['pending', 'approved', 'rejected', 'revoked', 'cancelled', 'all'].map((s) => (
                <SelectItem key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      {actionError && (
        <div className="mb-4 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : claims.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted-foreground">No claims with this status.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Business</TableHead>
                  <TableHead>Claimant</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead>Verification</TableHead>
                  <TableHead>Submitted</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {claims.map((claim) => {
                  const needsCode = METHODS_REQUIRING_CODE.has(claim.verification_method);
                  const codeDone = Boolean(claim.verification_completed_at);
                  return (
                    <>
                      <TableRow key={claim.id}>
                        <TableCell>
                          <div className="font-medium">{claim.business?.name ?? '—'}</div>
                          <div className="text-xs text-muted-foreground">{claim.business?.slug}</div>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{claim.claimant_user_id}</TableCell>
                        <TableCell className="text-sm">{METHOD_LABELS[claim.verification_method] ?? claim.verification_method}</TableCell>
                        <TableCell>
                          {!needsCode ? (
                            <span className="text-xs text-muted-foreground">Manual — no code</span>
                          ) : codeDone ? (
                            <span className="text-xs text-emerald-700">
                              ✓ {claim.verification_destination_masked ?? 'completed'}
                            </span>
                          ) : (
                            // The reviewer needs to see this BEFORE clicking approve: the
                            // service refuses, but an unexplained refusal wastes their time.
                            <span className="text-xs text-amber-700">Code not completed</span>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {new Date(claim.submitted_at).toLocaleDateString()}
                        </TableCell>
                        <TableCell>
                          <Badge className={STATUS_STYLES[claim.status]}>{claim.status}</Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button size="sm" variant="ghost"
                              onClick={() => setSelected(selected === claim.id ? null : claim.id)}>
                              <Eye className="h-4 w-4" />
                            </Button>
                            {claim.status === 'pending' && (
                              <>
                                <Button size="sm" variant="ghost"
                                  disabled={approve.isPending || (needsCode && !codeDone)}
                                  title={needsCode && !codeDone ? 'The verification code has not been completed' : 'Approve'}
                                  onClick={() => approve.mutate({ id: claim.id, body: { note: reason || undefined } })}>
                                  <Check className="h-4 w-4 text-emerald-600" />
                                </Button>
                                <Button size="sm" variant="ghost" disabled={reject.isPending}
                                  title="Reject — expand the row to give a reason"
                                  onClick={() => {
                                    if (!reason.trim()) {
                                      setSelected(claim.id);
                                      setActionError('Open the claim and give a rejection reason first.');
                                      return;
                                    }
                                    reject.mutate({ id: claim.id, body: { reason } });
                                  }}>
                                  <X className="h-4 w-4 text-red-600" />
                                </Button>
                              </>
                            )}
                            {claim.status === 'approved' && (
                              <Button size="sm" variant="ghost" disabled={revoke.isPending}
                                title="Revoke — restores provider data and un-verifies the listing"
                                onClick={() => revoke.mutate({ id: claim.id, body: { reason: reason || undefined } })}>
                                <ShieldOff className="h-4 w-4 text-red-600" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>

                      {selected === claim.id && (
                        <TableRow key={`${claim.id}-detail`}>
                          <TableCell colSpan={7} className="bg-muted/40">
                            <ClaimDetail
                              claim={claim}
                              detail={detail}
                              reason={reason}
                              onReason={setReason}
                            />
                          </TableCell>
                        </TableRow>
                      )}
                    </>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/** Shared mutation shape for the three review actions. A hook, named and used as one. */
function useReviewMutation(
  action: 'approve' | 'reject' | 'revoke',
  setError: (m: string | null) => void,
  onDone: () => void,
) {
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      serviceClients.imperialpedia.post(`/admin/directory/claims/${id}/${action}`, body),
    onSuccess: () => { setError(null); onDone(); },
    onError: (err) => setError(normalizeError(err as AxiosError).message),
  });
}

/**
 * Everything the reviewer needs to decide, in one place: the claimant's note, the verification
 * state, and where each canonical field currently comes from.
 *
 * The provenance table is the part that makes an informed decision possible — it shows what
 * approving would put under the claimant's control, and which provider currently supplies it.
 */
function ClaimDetail({
  claim, detail, reason, onReason,
}: {
  claim: ClaimRow;
  detail?: { provenance?: ProvenanceRow[]; sources?: Array<{ id: string; provider: { key: string; name: string; priority: number } | null; external_id: string; status: string }> };
  reason: string;
  onReason: (v: string) => void;
}) {
  const provenance = detail?.provenance ?? [];
  const sources = detail?.sources ?? [];

  return (
    <div className="grid gap-6 py-4 lg:grid-cols-3">
      <div>
        <h3 className="mb-2 text-sm font-semibold">Claim</h3>
        <dl className="space-y-1 text-sm">
          <Row label="Claimant" value={claim.claimant_user_id} mono />
          <Row label="Method" value={METHOD_LABELS[claim.verification_method] ?? claim.verification_method} />
          <Row label="Sent to" value={claim.verification_destination_masked ?? '—'} />
          <Row label="Code completed" value={claim.verification_completed_at ? new Date(claim.verification_completed_at).toLocaleString() : 'No'} />
          <Row label="Reference" value={claim.verification_reference ?? '—'} />
          <Row label="Reviewer" value={claim.reviewer_id ?? '—'} />
        </dl>
        {claim.claimant_note && (
          <>
            <h4 className="mt-3 text-xs font-semibold uppercase text-muted-foreground">Claimant note</h4>
            <p className="mt-1 whitespace-pre-line text-sm">{claim.claimant_note}</p>
          </>
        )}
      </div>

      <div>
        <h3 className="mb-2 text-sm font-semibold">Where each field comes from</h3>
        {provenance.length === 0 ? (
          <p className="text-sm text-muted-foreground">No provenance recorded yet.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {provenance.map((p) => (
              <li key={p.field} className="flex justify-between gap-3">
                <span className="text-muted-foreground">{p.field}</span>
                <span className={p.layer === 'owner' ? 'font-medium text-blue-700' : ''}>
                  {p.layer === 'owner' ? 'Claimed owner' : p.providerKey ?? 'provider'}
                </span>
              </li>
            ))}
          </ul>
        )}
        {sources.length > 0 && (
          <p className="mt-3 text-xs text-muted-foreground">
            {sources.length} provider source{sources.length === 1 ? '' : 's'} on record — none are
            modified by an approval.
          </p>
        )}
      </div>

      <div>
        <h3 className="mb-2 text-sm font-semibold">Decision note</h3>
        <Textarea
          value={reason}
          onChange={(e) => onReason(e.target.value)}
          rows={4}
          placeholder="Required for a rejection; optional for an approval or revocation."
        />
        <p className="mt-2 text-xs text-muted-foreground">
          Recorded in the audit trail against your account.
        </p>
      </div>
    </div>
  );
}

function Row({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={mono ? 'font-mono text-xs' : ''}>{value}</dd>
    </div>
  );
}
