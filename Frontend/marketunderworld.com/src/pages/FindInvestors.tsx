import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import MainLayout from "@/components/layout/MainLayout";
import PageSeo from "@/components/seo/PageSeo";
import PageHeader from "@/components/directory/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CheckCircle2 } from "lucide-react";
import { submitHelpRequest } from "@/lib/publicApi";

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

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (phoneProblem(f.phone)) { setError(`Phone: ${phoneProblem(f.phone)}`); return; }
    setBusy(true);
    setError("");
    try {
      const r = await submitHelpRequest({ kind: isIntro ? "intro" : "find_investors", investor_id: investorId || undefined, ...f });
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
            {/* Honeypot: hidden from people; bots fill it in. */}
            <div aria-hidden="true" className="absolute -left-[10000px] w-px h-px overflow-hidden">
              <label htmlFor="hr-website-confirm">Leave this empty</label>
              <input id="hr-website-confirm" tabIndex={-1} autoComplete="off" value={f.website_confirm} onChange={(e) => set("website_confirm", e.target.value)} />
            </div>
            {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
            <Button type="submit" disabled={busy} className="w-full sm:w-auto">{busy ? "Sending…" : "Send request"}</Button>
            <p className="text-xs text-muted-foreground">
              Free to ask. We use your details only to reply to this request. Investors in the directory are listed from public filings
              and are never contacted automatically. Any introduction is made by a person, with your agreement.
            </p>
          </form>
        )}
      </div>
    </MainLayout>
  );
}
