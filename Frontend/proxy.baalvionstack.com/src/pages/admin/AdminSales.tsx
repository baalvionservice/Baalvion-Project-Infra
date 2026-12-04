import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ReportState, Stat } from "@/components/admin/ReportState";
import { useAdminPendingOrders, useMarkOrderPaid } from "@/hooks/useAdmin";
import { monthlyPlan, payAsYouGo } from "@/lib/proxyProfit";
import { gigabytes, rupees, useSalesReport } from "@/lib/salesApi";

const tone = (n: number) => (n < 0 ? "text-destructive" : "text-success");

export default function AdminSales() {
  const { data, isLoading, isError, refetch } = useSalesReport();
  const { data: pending = [] } = useAdminPendingOrders();
  const markPaid = useMarkOrderPaid();

  if (!data) return <ReportState loading={isLoading && !isError} onRetry={() => refetch()} />;

  const { settings: s, topups, usage, plans, planPayments } = data;
  const one = payAsYouGo({
    pricePerGbInr: s.inrPerGb,
    supplierUsdPerGb: s.supplierUsdPerGb,
    inrPerUsd: s.inrPerUsd,
    gstPercent: s.gstPercent,
    feePercent: s.feePercent,
  });
  const lines = [
    ["Customer pays", one.paid],
    ["GST (goes to government)", -one.gst],
    ["Payment fee", -one.fee],
    ["Supplier cost", -one.supplier],
  ] as const;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Sales & Profit</h1>
        <p className="text-muted-foreground">Read from your database. Zero means nothing has happened yet.</p>
      </div>

      {!s.chargingOn && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">
          <strong>Data selling is not switched on yet.</strong> Customer data use is not being counted.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Stat label="Top-ups received" value={rupees(topups.totalInr)} note={`${topups.count} payment(s)`} />
        <Stat label="This month" value={rupees(topups.monthInr)} />
        <Stat label="Data used by customers" value={usage ? gigabytes(usage.totalGb) : "Not counted yet"} />
        <Stat
          label="Estimated supplier cost of that data"
          value={usage ? rupees(usage.totalGb * s.supplierUsdPerGb * s.inrPerUsd) : "—"}
        />
      </div>

      {planPayments.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Paid plan invoices: {planPayments.map((p) => `${p.count} totalling ${p.total.toLocaleString("en-IN")} ${p.currency}`).join(", ")}.
        </p>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle className="text-base">Each GB at your current price</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {lines.map(([label, value]) => (
              <div key={label} className="flex justify-between text-sm">
                <span className="text-muted-foreground">{label}</span>
                <span className="font-mono">{rupees(value)}</span>
              </div>
            ))}
            <div className="flex justify-between border-t border-border pt-2 font-semibold">
              <span>You keep (estimate)</span>
              <span className={`font-mono ${tone(one.keep)}`}>{rupees(one.keep)} · {one.marginPercent.toFixed(0)}%</span>
            </div>
            <p className="text-xs text-muted-foreground pt-2">
              Uses supplier cost ${s.supplierUsdPerGb} per GB, ₹{s.inrPerUsd} per dollar, GST {s.gstPercent}% and payment fee {s.feePercent}%.
              Advertising, refunds and income tax are not included.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Your monthly plans, if fully used</CardTitle></CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow><TableHead>Plan</TableHead><TableHead>Data</TableHead><TableHead>Estimate</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {plans.map((p) => {
                  const r = monthlyPlan(p.priceUsd, p.includedGb, s.supplierUsdPerGb, s.foreignFeePercent);
                  return (
                    <TableRow key={p.name}>
                      <TableCell>{p.name} ${p.priceUsd}</TableCell>
                      <TableCell>{p.includedGb} GB</TableCell>
                      <TableCell className={tone(r.keepUsd)}>
                        {r.keepUsd < 0 ? "Loses" : "Keeps"} ${Math.round(Math.abs(r.keepUsd)).toLocaleString("en-US")}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <p className="text-xs text-muted-foreground pt-2">For a customer outside India, with a {s.foreignFeePercent}% card fee.</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Latest top-ups</CardTitle></CardHeader>
        <CardContent>
          {topups.recent.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">No paid top-ups yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow><TableHead>When</TableHead><TableHead>Customer</TableHead><TableHead>Amount</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {topups.recent.map((t) => (
                  <TableRow key={`${t.at}-${t.customer}-${t.amountInr}`}>
                    <TableCell>{new Date(t.at).toLocaleString("en-IN")}</TableCell>
                    <TableCell>{t.customer}</TableCell>
                    <TableCell>{rupees(t.amountInr)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {pending.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">Bank transfers waiting for you</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {pending.map((o) => (
              <div key={o.invoiceId} className="flex items-center justify-between gap-3 rounded bg-secondary/30 p-3 text-sm">
                <span>{o.orgName} · {o.planSlug ?? "plan"} · {Number(o.total).toLocaleString("en-IN")}</span>
                <Button
                  size="sm"
                  disabled={markPaid.isPending}
                  onClick={() => {
                    if (window.confirm(`Confirm the money from ${o.orgName} is in your bank account?`)) markPaid.mutate(o.invoiceId);
                  }}
                >
                  Money received
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
