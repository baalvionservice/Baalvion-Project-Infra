import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import MainLayout from "@/components/layout/MainLayout";
import PageSeo from "@/components/seo/PageSeo";
import PageHeader from "@/components/directory/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CheckCircle2, FileText, Film, Paperclip, X } from "lucide-react";
import { submitHelpRequest, uploadHelpFile, type HelpUpload } from "@/lib/publicApi";

const STAGES = ["Idea", "Pre-seed", "Seed", "Series A", "Series B", "Series C or later", "Growth / private equity", "Not sure"];

// Digits only, shown with thousands separators, so 10,000,000 cannot be misread as 1,000,000.
const formatAmount = (raw: string) => {
  const digits = raw.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 13);
  return digits ? Number(digits).toLocaleString("en-US") : "";
};
// The amount read back in words: "$10,000,000 (10 million)".
const amountWords = (formatted: string) => {
  const n = Number(formatted.replace(/,/g, ""));
  if (!n) return "";
  const [div, word] = n >= 1e9 ? [1e9, "billion"] : n >= 1e6 ? [1e6, "million"] : n >= 1e3 ? [1e3, "thousand"] : [1, ""];
  const short = word ? ` (${Number((n / div).toFixed(2))} ${word})` : "";
  return `$${n.toLocaleString("en-US")}${short}`;
};
// Same rule as the server: optional, but 7 to 15 digits with a + only in front.
const phoneProblem = (v: string) => {
  const s = v.trim();
  if (!s) return "";
  if (s.slice(1).includes("+")) return "Put + only at the start, before the country code.";
  const digits = s.replace(/\D/g, "").length;
  if (digits > 15) return "Too many digits: a phone number has at most 15.";
  if (digits < 7) return "Too few digits for a phone number.";
  return "";
};

const MB = 1024 * 1024;
const MAX_DOCS = 5;
const DOC_MAX = 20 * MB;
const VIDEO_MAX = 90 * MB;
const DOC_ACCEPT = ".pdf,.pptx,.docx,.xlsx,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const VIDEO_ACCEPT = ".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm";
const size = (n: number) => (n >= MB ? `${(n / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

type Item = { key: string; file: File; kind: "document" | "video"; progress: number; upload?: HelpUpload; error?: string };

// Anyone can ask the team for help, without an account. The investors in the directory were compiled
// from public filings and never asked to be messaged, so a person on the team reads each request and
// makes any introduction by hand. The page says that plainly instead of promising instant access.
export default function FindInvestors() {
  const [params] = useSearchParams();
  const investorId = params.get("investor") || "";
  const investorName = params.get("name") || "";
  const isIntro = Boolean(investorId);

  const [f, setF] = useState({ name: "", email: "", phone: "", company: "", website: "", country: "", sector: "", stage: "", amount_usd: "", message: "", website_confirm: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Editing a field clears the last error, so a fixed mistake does not keep showing.
  const set = (k: keyof typeof f, v: string) => { setF((p) => ({ ...p, [k]: v })); if (error) setError(""); };
  const [done, setDone] = useState("");
  const [pitch, setPitch] = useState({ business_summary: "", use_of_funds: "", traction: "", registration_details: "", video_url: "" });
  const setP = (k: keyof typeof pitch, v: string) => { setPitch((p) => ({ ...p, [k]: v })); if (error) setError(""); };
  const [items, setItems] = useState<Item[]>([]);
  const patch = (key: string, change: Partial<Item>) => setItems((list) => list.map((i) => (i.key === key ? { ...i, ...change } : i)));

  // Files upload as soon as they are chosen, one at a time, so a failure shows next to that file.
  const addFiles = (files: FileList | null, kind: Item["kind"]) => {
    if (!files) return;
    const docs = items.filter((i) => i.kind === "document").length;
    const chosen = Array.from(files).slice(0, kind === "video" ? 1 : Math.max(0, MAX_DOCS - docs));
    if (kind === "document" && files.length > chosen.length) setError(`You can send up to ${MAX_DOCS} documents.`);
    const fresh: Item[] = chosen.map((file) => ({ key: `${Date.now()}-${Math.random()}`, file, kind, progress: 0 }));
    setItems((list) => [...(kind === "video" ? list.filter((i) => i.kind !== "video") : list), ...fresh]);
    for (const item of fresh) {
      const limit = kind === "video" ? VIDEO_MAX : DOC_MAX;
      if (item.file.size > limit) {
        patch(item.key, { error: kind === "video" ? "Over 90 MB: please share this video as a link instead." : "Over 20 MB: please send a smaller file or a PDF." });
        continue;
      }
      uploadHelpFile(item.file, (p) => patch(item.key, { progress: p }))
        .then((upload) => patch(item.key, { upload, progress: 1 }))
        .catch((err) => patch(item.key, { error: err instanceof Error ? err.message : "Upload failed" }));
    }
  };
  const remove = (key: string) => setItems((list) => list.filter((i) => i.key !== key));
  const uploading = items.some((i) => !i.upload && !i.error);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (phoneProblem(f.phone)) { setError(`Phone: ${phoneProblem(f.phone)}`); return; }
    if (uploading) { setError("Please wait until your files finish uploading."); return; }
    if (items.some((i) => i.error)) { setError("Remove the files that could not be uploaded, then send."); return; }
    setBusy(true);
    setError("");
    try {
      const uploads = items.filter((i) => i.upload).map((i) => ({ id: i.upload!.id, token: i.upload!.token }));
      const r = await submitHelpRequest({ kind: isIntro ? "intro" : "find_investors", investor_id: investorId || undefined, ...f, ...pitch, uploads });
      setDone(r.message);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send your request");
    } finally {
      setBusy(false);
    }
  };

  const title = isIntro ? `Ask for an introduction${investorName ? ` to ${investorName}` : ""}` : "Get help finding investors";

  return (
    <MainLayout>
      <PageSeo
        title={`${title} | Baalvion Insiders`}
        description="Tell us what you are raising. A person on the Baalvion team reads every request and replies by email with investors who back companies like yours."
        path="/find-investors"
      />
      <PageHeader
        eyebrow="Ask our team"
        title={title}
        lede={isIntro
          ? "Tell us about your company. A person on our team reads every request and decides with you whether an introduction makes sense."
          : "Tell us what you are raising and where. A person on our team reads every request and replies by email with investors who back companies like yours."}
        crumbs={[{ label: "Home", to: "/" }, { label: "Investors", to: "/investors" }, { label: isIntro ? "Introduction" : "Find investors" }]}
      />

      <div className="container mx-auto px-4 py-8 max-w-2xl">
        {done ? (
          <div className="rounded-lg border border-border p-6 text-center space-y-3" role="status">
            <CheckCircle2 className="w-10 h-10 text-primary mx-auto" />
            <h2 className="text-xl font-semibold">Request sent</h2>
            <p className="text-muted-foreground">{done}</p>
            <p className="text-sm text-muted-foreground">Meanwhile, you can browse <Link to="/investors" className="text-primary underline">the investor directory</Link>.</p>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-5" noValidate>
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="hr-name">Your name *</Label>
                <Input id="hr-name" value={f.name} onChange={(e) => set("name", e.target.value)} required maxLength={120} autoComplete="name" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hr-email">Email *</Label>
                <Input id="hr-email" type="email" value={f.email} onChange={(e) => set("email", e.target.value)} required maxLength={200} autoComplete="email" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hr-company">Company</Label>
                <Input id="hr-company" value={f.company} onChange={(e) => set("company", e.target.value)} maxLength={200} autoComplete="organization" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hr-website">Website</Label>
                <Input id="hr-website" value={f.website} onChange={(e) => set("website", e.target.value)} maxLength={300} placeholder="https://" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hr-country">Country</Label>
                <Input id="hr-country" value={f.country} onChange={(e) => set("country", e.target.value)} maxLength={80} autoComplete="country-name" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hr-sector">Sector</Label>
                <Input id="hr-sector" value={f.sector} onChange={(e) => set("sector", e.target.value)} maxLength={120} placeholder="e.g. logistics software" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hr-stage">Stage</Label>
                <select id="hr-stage" value={f.stage} onChange={(e) => set("stage", e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                  <option value="">Choose…</option>
                  {STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hr-amount">Amount you want to raise (USD)</Label>
                <Input id="hr-amount" inputMode="numeric" value={f.amount_usd} onChange={(e) => set("amount_usd", formatAmount(e.target.value))} maxLength={19} placeholder="e.g. 2,000,000" aria-describedby="hr-amount-words" />
                {amountWords(f.amount_usd) && <p id="hr-amount-words" className="text-xs text-muted-foreground">= {amountWords(f.amount_usd)}</p>}
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="hr-phone">Phone (optional)</Label>
                <Input id="hr-phone" type="tel" value={f.phone} onChange={(e) => set("phone", e.target.value.replace(/[^\d\s()+.-]/g, ""))} maxLength={20} autoComplete="tel" placeholder="+91 98765 43210" aria-invalid={phoneProblem(f.phone) ? true : undefined} aria-describedby="hr-phone-hint" />
                {phoneProblem(f.phone) && <p id="hr-phone-hint" className="text-xs text-destructive">{phoneProblem(f.phone)}</p>}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="hr-message">{isIntro ? "Why this investor? (optional)" : "What are you raising for? *"}</Label>
              <Textarea id="hr-message" rows={5} value={f.message} onChange={(e) => set("message", e.target.value)} maxLength={3000}
                placeholder={isIntro ? "What your company does and why this investor is a fit." : "What your company does, who it serves, and what the money is for."} />
            </div>
            <fieldset className="space-y-4 rounded-lg border border-border p-4">
              <legend className="px-1 text-sm font-semibold">Your pitch (optional)</legend>
              <p className="text-xs text-muted-foreground -mt-1">The more we know, the better the investors we can suggest. Only our team sees this.</p>
              <div className="space-y-1.5">
                <Label htmlFor="hr-summary">What the company does</Label>
                <Textarea id="hr-summary" rows={3} value={pitch.business_summary} onChange={(e) => setP("business_summary", e.target.value)} maxLength={3000}
                  placeholder="The problem, your product, and who pays for it." />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hr-funds">How the money will be used</Label>
                <Textarea id="hr-funds" rows={3} value={pitch.use_of_funds} onChange={(e) => setP("use_of_funds", e.target.value)} maxLength={3000}
                  placeholder="e.g. 40% product, 35% sales in two new cities, 25% working capital, over 18 months." />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hr-traction">Traction so far</Label>
                <Textarea id="hr-traction" rows={2} value={pitch.traction} onChange={(e) => setP("traction", e.target.value)} maxLength={3000}
                  placeholder="Customers, revenue, growth, pilots, partnerships." />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hr-registration">Company registration</Label>
                <Input id="hr-registration" value={pitch.registration_details} onChange={(e) => setP("registration_details", e.target.value)} maxLength={1000}
                  placeholder="Registered name, country and registration number (e.g. CIN)." />
              </div>

              <div className="space-y-2">
                <Label htmlFor="hr-docs">Pitch deck and documents</Label>
                <p className="text-xs text-muted-foreground">PDF, PowerPoint, Word or Excel. Up to {MAX_DOCS} files, 20 MB each. Company records such as a certificate of incorporation are welcome.</p>
                <Input id="hr-docs" type="file" multiple accept={DOC_ACCEPT} onChange={(e) => { addFiles(e.target.files, "document"); e.target.value = ""; }}
                  disabled={items.filter((i) => i.kind === "document").length >= MAX_DOCS} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="hr-video-url">Pitch video (1 to 5 minutes)</Label>
                <Input id="hr-video-url" value={pitch.video_url} onChange={(e) => setP("video_url", e.target.value)} maxLength={500}
                  placeholder="Link: YouTube (unlisted), Google Drive, Loom, Vimeo or Dropbox" />
                <p className="text-xs text-muted-foreground">Or upload the video file instead (MP4, MOV or WebM, up to 90 MB):</p>
                <Input id="hr-video-file" aria-label="Upload a video file" type="file" accept={VIDEO_ACCEPT} onChange={(e) => { addFiles(e.target.files, "video"); e.target.value = ""; }} />
              </div>

              {items.length > 0 && (
                <ul className="space-y-2" aria-label="Files">
                  {items.map((i) => (
                    <li key={i.key} className="rounded-md border border-border px-3 py-2 text-sm">
                      <div className="flex items-center gap-2">
                        {i.kind === "video" ? <Film className="w-4 h-4 shrink-0 text-muted-foreground" /> : <FileText className="w-4 h-4 shrink-0 text-muted-foreground" />}
                        <span className="truncate flex-1">{i.file.name}</span>
                        <span className="text-xs text-muted-foreground tabular-nums">{size(i.file.size)}</span>
                        <button type="button" onClick={() => remove(i.key)} className="text-muted-foreground hover:text-foreground" aria-label={`Remove ${i.file.name}`}><X className="w-4 h-4" /></button>
                      </div>
                      {i.error ? (
                        <p className="text-xs text-destructive mt-1" role="alert">{i.error}</p>
                      ) : i.upload ? (
                        <p className="text-xs text-emerald-600 mt-1 flex items-center gap-1"><Paperclip className="w-3 h-3" />Uploaded</p>
                      ) : (
                        <div className="mt-1.5 h-1.5 rounded bg-secondary overflow-hidden" role="progressbar" aria-valuenow={Math.round(i.progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={`Uploading ${i.file.name}`}>
                          <div className="h-full bg-primary transition-[width]" style={{ width: `${Math.round(i.progress * 100)}%` }} />
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </fieldset>

            {/* Honeypot: hidden from people; bots fill it in. */}
            <div aria-hidden="true" className="absolute -left-[10000px] w-px h-px overflow-hidden">
              <label htmlFor="hr-website-confirm">Leave this empty</label>
              <input id="hr-website-confirm" tabIndex={-1} autoComplete="off" value={f.website_confirm} onChange={(e) => set("website_confirm", e.target.value)} />
            </div>
            {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
            <Button type="submit" disabled={busy || uploading} className="w-full sm:w-auto">{busy ? "Sending…" : uploading ? "Uploading files…" : "Send request"}</Button>
            <p className="text-xs text-muted-foreground">
              Free to ask. We use your details and files only to reply to this request; files are seen only by our team and deleted after 12 months. Investors in the directory are listed from public filings
              and are never contacted automatically. Any introduction is made by a person, with your agreement.
            </p>
          </form>
        )}
      </div>
    </MainLayout>
  );
}
