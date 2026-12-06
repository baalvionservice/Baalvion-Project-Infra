import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import MainLayout from "@/components/layout/MainLayout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Inbox, Mail, Phone, Globe, FileText, Film, Download, PlayCircle } from "lucide-react";
import { investorPath } from "@/lib/directory-url";

type HelpRequest = {
  id: string;
  kind: "find_investors" | "intro";
  investor_id: string | null;
  investor_name: string | null;
  name: string;
  email: string;
  phone: string | null;
  company: string | null;
  website: string | null;
  country: string | null;
  sector: string | null;
  stage: string | null;
  amount_usd: string | number | null;
  message: string | null;
  business_summary: string | null;
  use_of_funds: string | null;
  traction: string | null;
  registration_details: string | null;
  video_url: string | null;
  files: { id: string; kind: "document" | "video"; original_name: string; size_bytes: number | string }[];
  status: "new" | "contacted" | "closed";
  team_note: string | null;
  handled_at: string | null;
  created_at: string;
};
type Status = HelpRequest["status"] | "all";

const fileSize = (n: number | string) => {
  const b = Number(n);
  return b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;
};

const GATEWAY = "/auth-bff";
const fmt = (d: string | null) => (d ? new Date(d).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—");
const usd = (v: HelpRequest["amount_usd"]) => (v == null || v === "" ? null : `$${Number(v).toLocaleString("en-US")}`);
const safeUrl = (u: string | null) => (u && /^https?:\/\//i.test(u) ? u : u ? `https://${u}` : null);

// Requests from the public "Get help finding investors" form and the "Ask us for an introduction"
// button. Each is a person waiting for a reply: the list opens on new ones, and marking one
// contacted or closed records who handled it and when.
export default function AdminRequests() {
  const { user } = useAuth();
  const isAdmin = !!user?.roles?.includes("admin");
  const [rows, setRows] = useState<HelpRequest[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [status, setStatus] = useState<Status>("new");
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const r = await fetch(`${GATEWAY}/api/insiders/v1/help-requests?status=${status}`, { credentials: "include" });
      const body = await r.json().catch(() => null);
      setRows(body?.success ? body.data.requests : []);
      setCounts(body?.success ? body.data.counts || {} : {});
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { if (isAdmin) load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [isAdmin, status]);

  if (user && !isAdmin) return <Navigate to="/dashboard" replace />;

  // Files are private: the admin API signs a download link valid for a few minutes, then the
  // browser downloads it directly. Nothing is ever linked permanently.
  const openFile = async (r: HelpRequest, fileId: string) => {
    setBusy(fileId);
    try {
      const res = await fetch(`${GATEWAY}/api/insiders/v1/help-requests/${r.id}/files/${fileId}/link`, { credentials: "include" });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success || !body.data?.url) throw new Error(body?.message || "Could not open the file");
      window.location.assign(body.data.url);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not open the file");
    } finally {
      setBusy(null);
    }
  };

  const update = async (r: HelpRequest, next: HelpRequest["status"]) => {
    setBusy(r.id);
    try {
      const csrf = document.cookie.split("; ").find((x) => x.startsWith("csrf_token="))?.split("=")[1] || "";
      const res = await fetch(`${GATEWAY}/api/insiders/v1/help-requests/${r.id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ status: next, ...(notes[r.id] !== undefined ? { team_note: notes[r.id] } : {}) }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) throw new Error(body?.message || "Could not save");
      toast.success(`Marked ${next}`);
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setBusy(null);
    }
  };

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-8 max-w-5xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-2"><Inbox className="w-7 h-7 text-primary" />Requests</h1>
            <p className="text-muted-foreground mt-1">People asking for help finding investors, or for an introduction. Reply by email, then mark it.</p>
          </div>
          <div className="flex gap-1">
            {(["new", "contacted", "closed", "all"] as const).map((s) => (
              <Button key={s} size="sm" variant={status === s ? "secondary" : "ghost"} onClick={() => setStatus(s)} className="capitalize">
                {s}{s !== "all" && counts[s] ? ` (${counts[s]})` : ""}
              </Button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-40 w-full rounded" />)}</div>
        ) : rows.length === 0 ? (
          <Card className="border-dashed"><CardContent className="py-16 text-center text-muted-foreground">
            No {status === "all" ? "" : status} requests.
          </CardContent></Card>
        ) : (
          <div className="space-y-4">
            {rows.map((r) => (
              <Card key={r.id} className="border-border"><CardContent className="p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold">
                      {r.kind === "intro" ? (
                        <>Introduction to{" "}
                          {r.investor_id
                            ? <Link to={investorPath({ id: r.investor_id, name: r.investor_name })} className="text-primary hover:underline">{r.investor_name}</Link>
                            : r.investor_name || "an investor"}
                        </>
                      ) : "Help finding investors"}
                    </h2>
                    <p className="text-sm text-muted-foreground mt-0.5">{r.name}{r.company ? ` · ${r.company}` : ""} · received {fmt(r.created_at)}</p>
                  </div>
                  <Badge variant={r.status === "new" ? "outline" : "secondary"} className="capitalize">{r.status}</Badge>
                </div>

                <dl className="grid sm:grid-cols-2 gap-x-8 gap-y-3 mt-5">
                  <div><dt className="label-eyebrow">Email</dt>
                    <dd className="text-sm font-medium mt-0.5 flex items-center gap-1.5"><Mail className="w-3.5 h-3.5 text-muted-foreground" />
                      <a href={`mailto:${r.email}`} className="text-primary hover:underline">{r.email}</a></dd></div>
                  {r.phone && <div><dt className="label-eyebrow">Telephone</dt><dd className="text-sm font-medium mt-0.5 flex items-center gap-1.5"><Phone className="w-3.5 h-3.5 text-muted-foreground" />{r.phone}</dd></div>}
                  {r.website && <div><dt className="label-eyebrow">Website</dt>
                    <dd className="text-sm mt-0.5 flex items-center gap-1.5"><Globe className="w-3.5 h-3.5 text-muted-foreground" />
                      <a href={safeUrl(r.website) || undefined} target="_blank" rel="noreferrer noopener" className="text-primary hover:underline truncate">{r.website}</a></dd></div>}
                  {(r.country || r.sector) && <div><dt className="label-eyebrow">Where · sector</dt><dd className="text-sm mt-0.5">{[r.country, r.sector].filter(Boolean).join(" · ")}</dd></div>}
                  {(r.stage || r.amount_usd) && <div><dt className="label-eyebrow">Stage · raising</dt><dd className="text-sm mt-0.5">{[r.stage, usd(r.amount_usd)].filter(Boolean).join(" · ")}</dd></div>}
                </dl>

                {r.message && <p className="text-sm mt-4 p-3 bg-secondary/60 rounded border border-border leading-relaxed whitespace-pre-wrap">{r.message}</p>}

                {([["What the company does", r.business_summary], ["Use of the money", r.use_of_funds], ["Traction so far", r.traction], ["Company registration", r.registration_details]] as const)
                  .filter(([, v]) => v).map(([k, v]) => (
                    <div key={k} className="mt-4">
                      <div className="label-eyebrow">{k}</div>
                      <p className="text-sm mt-1 leading-relaxed whitespace-pre-wrap">{v}</p>
                    </div>
                  ))}

                {(r.video_url || (r.files?.length ?? 0) > 0) && (
                  <div className="mt-4">
                    <div className="label-eyebrow">Pitch material</div>
                    <ul className="mt-2 space-y-1.5">
                      {r.video_url && (
                        <li className="text-sm flex items-center gap-2"><PlayCircle className="w-4 h-4 text-muted-foreground" />
                          <a href={safeUrl(r.video_url) || undefined} target="_blank" rel="noreferrer noopener" className="text-primary hover:underline truncate">{r.video_url}</a></li>
                      )}
                      {r.files?.map((f) => (
                        <li key={f.id} className="text-sm flex items-center gap-2">
                          {f.kind === "video" ? <Film className="w-4 h-4 text-muted-foreground" /> : <FileText className="w-4 h-4 text-muted-foreground" />}
                          <span className="truncate">{f.original_name}</span>
                          <span className="text-xs text-muted-foreground tabular-nums">{fileSize(f.size_bytes)}</span>
                          <Button size="sm" variant="outline" className="h-7 ml-auto" disabled={busy === f.id} onClick={() => openFile(r, f.id)}>
                            <Download className="w-3.5 h-3.5 mr-1.5" />Open
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="mt-5 space-y-3">
                  <Textarea rows={2} placeholder="Team note (only the team sees this)" value={notes[r.id] ?? r.team_note ?? ""}
                    onChange={(e) => setNotes((p) => ({ ...p, [r.id]: e.target.value }))} />
                  <div className="flex flex-wrap gap-2 items-center">
                    {r.status !== "contacted" && <Button disabled={busy === r.id} onClick={() => update(r, "contacted")}>Mark contacted</Button>}
                    {r.status !== "closed" && <Button variant="outline" disabled={busy === r.id} onClick={() => update(r, "closed")}>Close</Button>}
                    {r.status !== "new" && <Button variant="ghost" disabled={busy === r.id} onClick={() => update(r, "new")}>Reopen</Button>}
                    {r.handled_at && <span className="text-xs text-muted-foreground">Last updated {fmt(r.handled_at)}</span>}
                  </div>
                </div>
              </CardContent></Card>
            ))}
          </div>
        )}
      </div>
    </MainLayout>
  );
}
