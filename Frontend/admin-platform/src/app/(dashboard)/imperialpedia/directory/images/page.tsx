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
import { Checkbox } from '@/components/ui/checkbox';
import { Check, X, AlertTriangle, ImageOff } from 'lucide-react';

/**
 * Owner image moderation queue.
 *
 * Nothing shown here is public. Every image on this page sits in quarantine storage, and the
 * only way to see one is the authenticated preview endpoint — which is why the thumbnails are
 * fetched as blobs with the reviewer's bearer token rather than set as a plain <img src>. A
 * public URL would defeat the entire quarantine model.
 *
 * Approving copies the normalised derivative into public storage and purges the affected
 * business pages. Rejecting leaves the bytes in quarantine, where they remain available for an
 * appeal but are never served.
 */

interface PendingImage {
  id: string;
  businessId: string;
  business?: { id: string; name: string; slug: string };
  status: string;
  width: number | null;
  height: number | null;
  alt: string | null;
  caption: string | null;
  detectedType: string | null;
  byteSize: number | null;
  originalFilename: string | null;
  uploadedBy: string | null;
  sourceLayer: string;
  createdAt: string;
}

const formatBytes = (n: number | null) => (n ? `${Math.round(n / 1024)} KB` : '—');

export default function DirectoryImagesPage() {
  const { setBreadcrumbs } = useUIStore();
  const queryClient = useQueryClient();
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [makePrimary, setMakePrimary] = useState<Record<string, boolean>>({});
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setBreadcrumbs([
      { label: 'Imperialpedia', href: '/imperialpedia' },
      { label: 'Directory', href: '/imperialpedia/directory/claims' },
      { label: 'Image moderation' },
    ]);
  }, [setBreadcrumbs]);

  const { data, isLoading } = useQuery({
    queryKey: ['imperialpedia', 'directory', 'images', 'pending'],
    queryFn: () =>
      serviceClients.imperialpedia
        .get('/admin/directory/images/pending', { params: { perPage: 50 } })
        .then((r) => r.data?.data),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['imperialpedia', 'directory', 'images'] });

  const approve = useMutation({
    mutationFn: ({ id, primary }: { id: string; primary: boolean }) =>
      serviceClients.imperialpedia.post(`/admin/directory/images/${id}/approve`, { makePrimary: primary }),
    onSuccess: () => { setActionError(null); invalidate(); },
    onError: (err) => setActionError(normalizeError(err as AxiosError).message),
  });

  const reject = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      serviceClients.imperialpedia.post(`/admin/directory/images/${id}/reject`, { reason }),
    onSuccess: () => { setActionError(null); invalidate(); },
    onError: (err) => setActionError(normalizeError(err as AxiosError).message),
  });

  const images: PendingImage[] = data?.images ?? [];

  return (
    <div>
      <PageHeader
        title="Image moderation"
        description="Owner-uploaded photos awaiting review. Nothing here is publicly visible until it is approved."
        titleAdornment={images.length > 0 ? <Badge className="bg-amber-100 text-amber-800">{images.length} pending</Badge> : undefined}
      />

      {actionError && (
        <div className="mb-4 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1].map((i) => <Skeleton key={i} className="h-72 w-full" />)}
        </div>
      ) : images.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 p-12 text-center">
            <ImageOff className="h-8 w-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Nothing waiting for review.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {images.map((image) => (
            <Card key={image.id}>
              <CardContent className="p-4">
                <QuarantinePreview imageId={image.id} />

                <div className="mt-3">
                  <div className="font-medium">{image.business?.name ?? image.businessId}</div>
                  <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <Row label="Detected type" value={image.detectedType ?? '—'} />
                    <Row label="Size" value={formatBytes(image.byteSize)} />
                    <Row label="Dimensions" value={image.width && image.height ? `${image.width}×${image.height}` : '—'} />
                    <Row label="Uploaded" value={new Date(image.createdAt).toLocaleDateString()} />
                    <Row label="Filename" value={image.originalFilename ?? '—'} />
                    <Row label="Source" value={image.sourceLayer} />
                  </dl>

                  {image.alt ? (
                    <p className="mt-2 text-sm"><span className="text-muted-foreground">Alt text: </span>{image.alt}</p>
                  ) : (
                    // Flagged rather than auto-filled: generated alt text would either be
                    // useless or keyword stuffing, and both are worse than none.
                    <p className="mt-2 text-xs text-amber-700">No alt text supplied — the page will fall back to a generic description.</p>
                  )}
                  {image.caption && <p className="mt-1 text-sm text-muted-foreground">{image.caption}</p>}
                </div>

                <div className="mt-4 space-y-3 border-t pt-3">
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={Boolean(makePrimary[image.id])}
                      onCheckedChange={(v) => setMakePrimary((m) => ({ ...m, [image.id]: v === true }))}
                    />
                    Make this the primary image
                  </label>

                  <Textarea
                    value={reasons[image.id] ?? ''}
                    onChange={(e) => setReasons((r) => ({ ...r, [image.id]: e.target.value }))}
                    rows={2}
                    placeholder="Rejection reason (required to reject)"
                  />

                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      disabled={approve.isPending}
                      onClick={() => approve.mutate({ id: image.id, primary: Boolean(makePrimary[image.id]) })}
                    >
                      <Check className="mr-1 h-4 w-4" /> Approve &amp; publish
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={reject.isPending}
                      onClick={() => {
                        const reason = (reasons[image.id] ?? '').trim();
                        if (!reason) {
                          setActionError('A rejection reason is required — the owner is told why.');
                          return;
                        }
                        reject.mutate({ id: image.id, reason });
                      }}
                    >
                      <X className="mr-1 h-4 w-4" /> Reject
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Renders a quarantined image.
 *
 * Fetched as a blob through the authenticated client, because the bytes are NOT publicly
 * reachable — that is the whole point of quarantine. The object URL is revoked on unmount so
 * a long moderation session does not leak blob handles.
 */
function QuarantinePreview({ imageId }: { imageId: string }) {
    const [src, setSrc] = useState<string | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let objectUrl: string | null = null;
        let cancelled = false;

        serviceClients.imperialpedia
            .get(`/admin/directory/images/${imageId}/preview`, { responseType: 'blob' })
            .then((response) => {
                if (cancelled) return;
                objectUrl = URL.createObjectURL(response.data as Blob);
                setSrc(objectUrl);
            })
            .catch(() => { if (!cancelled) setFailed(true); });

        return () => {
            cancelled = true;
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [imageId]);

    if (failed) {
        return (
            <div className="flex h-56 items-center justify-center rounded-md border bg-muted text-sm text-muted-foreground">
                Preview unavailable
            </div>
        );
    }
    if (!src) return <Skeleton className="h-56 w-full rounded-md" />;
    return (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="Awaiting moderation" className="h-56 w-full rounded-md border bg-muted object-contain" />
    );
}

function Row({ label, value }: { label: string; value: string }) {
    return (
        <>
            <dt>{label}</dt>
            <dd className="text-right text-foreground">{value}</dd>
        </>
    );
}
