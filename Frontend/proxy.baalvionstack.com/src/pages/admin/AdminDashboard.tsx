import { Link } from "react-router";
import { SEOHead } from "@/components/SEOHead";
import { ReportState, Stat } from "@/components/admin/ReportState";
import { gigabytes, rupees, useSalesReport } from "@/lib/salesApi";

export default function AdminDashboard() {
  const { data, isLoading, isError, refetch } = useSalesReport();

  return (
    <div className="space-y-6">
      <SEOHead title="Admin Overview" description="Live figures for Baalvion NetStack." />
      <div>
        <h1 className="text-2xl font-bold">Overview</h1>
        <p className="text-muted-foreground">Live figures from your database.</p>
      </div>

      {!data ? (
        <ReportState loading={isLoading && !isError} onRetry={() => refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Stat label="Customer accounts" value={String(data.counts.customers)} />
            <Stat label="Users" value={String(data.counts.users)} note={`${data.counts.newUsersThisMonth} new this month`} />
            <Stat label="Top-ups this month" value={rupees(data.topups.monthInr)} />
            <Stat label="All top-ups" value={rupees(data.topups.totalInr)} note={`${data.topups.count} payment(s)`} />
            <Stat label="Data used this month" value={data.usage ? gigabytes(data.usage.monthGb) : "Not counted yet"} />
            <Stat label="Data selling" value={data.settings.chargingOn ? "Switched on" : "Not switched on"} />
          </div>
          <div className="flex gap-4 text-sm">
            <Link to="/admin/sales" className="text-primary hover:underline">Sales & Profit</Link>
            <Link to="/admin/customers" className="text-primary hover:underline">Customers</Link>
          </div>
        </>
      )}
    </div>
  );
}
