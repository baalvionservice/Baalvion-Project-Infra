import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ReportState } from "@/components/admin/ReportState";
import { gigabytes, rupees, useSalesReport } from "@/lib/salesApi";

export default function AdminCustomers() {
  const { data, isLoading, isError, refetch } = useSalesReport();
  const [search, setSearch] = useState("");

  if (!data) return <ReportState loading={isLoading && !isError} onRetry={() => refetch()} />;

  const needle = search.trim().toLowerCase();
  const rows = data.customers.filter((c) => `${c.name} ${c.email ?? ""}`.toLowerCase().includes(needle));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Customers</h1>
        <p className="text-muted-foreground">
          {data.counts.customers} account(s). The newest {data.customers.length} are listed.
        </p>
      </div>
      <Input className="max-w-sm" placeholder="Search name or email" value={search} onChange={(e) => setSearch(e.target.value)} />
      <Card>
        <CardContent className="pt-6">
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">No customers found.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Customer</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead>Top-ups paid</TableHead>
                  <TableHead>Balance</TableHead>
                  <TableHead>Data used</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>
                      <div className="font-medium">{c.name}</div>
                      <div className="text-xs text-muted-foreground">{c.email ?? "no email"}</div>
                    </TableCell>
                    <TableCell>{c.plan ?? "—"}</TableCell>
                    <TableCell>{c.joinedAt ? new Date(c.joinedAt).toLocaleDateString("en-IN") : "—"}</TableCell>
                    <TableCell>{rupees(c.paidInr)}</TableCell>
                    <TableCell>{rupees(c.balanceInr)}</TableCell>
                    <TableCell>{data.usage ? gigabytes(c.usedGb) : "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
