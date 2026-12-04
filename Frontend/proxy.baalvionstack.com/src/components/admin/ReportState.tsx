import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";

/** Loading and failure states, so a failed request is never shown as zero sales. */
export function ReportState({ loading, onRetry }: { loading: boolean; onRetry: () => void }) {
  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-muted-foreground">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading your data…
      </div>
    );
  }
  return (
    <div className="py-16 text-center space-y-3">
      <p className="text-destructive">Could not load your data. Nothing is shown rather than a wrong number.</p>
      <Button variant="outline" onClick={onRetry}>Try again</Button>
    </div>
  );
}

export function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="text-2xl font-bold mt-1">{value}</p>
      {note && <p className="text-xs text-muted-foreground mt-1">{note}</p>}
    </div>
  );
}
