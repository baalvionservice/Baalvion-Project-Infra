'use client';

import { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useBusinessCatalog, useGrantBusinessAccess } from '@/lib/queries/business-access.queries';

const BUSINESS_LABEL: Record<string, string> = {
  trade: 'Global Trade (GTI)', jobs: 'Jobs', ir: 'Investor Relations', ctm: 'Control the Market', mining: 'Mining',
  marketplace: 'Marketplace', law: 'Law Elite', brand: 'Brand', ai: 'Baalvion AI',
};
export const businessLabel = (b: string) => BUSINESS_LABEL[b] ?? b;

interface Target { userId: number; fullName: string; email: string; existing: string[] }

/**
 * Grants a person access to one business with that business's own role. The server is the
 * authority on both lists (catalog) and on who may grant (staff admins); this only offers what
 * it would accept. A grant applies on the person's next token, so the dialog says so.
 */
export function GrantBusinessDialog({ target, onClose }: { target: Target | null; onClose: () => void }) {
  const catalog = useBusinessCatalog();
  const { mutate: grant, isPending } = useGrantBusinessAccess();
  const [business, setBusiness] = useState('');
  const [role, setRole] = useState('');
  const [expires, setExpires] = useState('');

  useEffect(() => { setBusiness(''); setRole(''); setExpires(''); }, [target?.userId]);
  const roles = useMemo(() => (business ? catalog.data?.roles[business] ?? [] : []), [business, catalog.data]);
  useEffect(() => { setRole(''); }, [business]);

  const today = new Date().toISOString().slice(0, 10);
  const replacing = target && business && target.existing.includes(business);

  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Grant business access</DialogTitle>
          <DialogDescription>
            {target && <><span className="font-medium text-foreground">{target.fullName}</span>{target.fullName !== target.email && <> ({target.email})</>}. Takes effect the next time they sign in or their session refreshes, within 15 minutes.</>}
          </DialogDescription>
        </DialogHeader>

        {catalog.isError ? (
          <p className="text-sm text-destructive">The list of businesses could not be loaded.</p>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Business</Label>
              <Select value={business} onValueChange={setBusiness} disabled={catalog.isLoading}>
                <SelectTrigger><SelectValue placeholder={catalog.isLoading ? 'Loading…' : 'Choose a business'} /></SelectTrigger>
                <SelectContent>
                  {(catalog.data?.businesses ?? []).map((b) => <SelectItem key={b} value={b}>{businessLabel(b)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Role</Label>
              <Select value={role} onValueChange={setRole} disabled={!business}>
                <SelectTrigger><SelectValue placeholder={business ? 'Choose a role' : 'Choose a business first'} /></SelectTrigger>
                <SelectContent>
                  {roles.map((r) => <SelectItem key={r} value={r} className="capitalize">{r}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="grant-expires">Expires (optional)</Label>
              <Input id="grant-expires" type="date" min={today} value={expires} onChange={(e) => setExpires(e.target.value)} />
              <p className="text-xs text-muted-foreground">Leave empty for access until revoked. Contractors should always get a date.</p>
            </div>
            {replacing && <p className="text-xs text-amber-600 dark:text-amber-400">They already have access to {businessLabel(business)}. This replaces their current role.</p>}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isPending}>Cancel</Button>
          <Button
            disabled={!target || !business || !role || isPending}
            onClick={() => target && grant(
              // End of the chosen day, so "expires on the 5th" includes the 5th.
              { userId: target.userId, businesses: [business], role, expiresAt: expires ? new Date(`${expires}T23:59:59`).toISOString() : null },
              { onSuccess: onClose },
            )}
          >
            {isPending && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
            Grant access
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
