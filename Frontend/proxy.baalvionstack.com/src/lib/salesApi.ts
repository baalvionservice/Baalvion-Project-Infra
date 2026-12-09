import { useQuery } from "@tanstack/react-query";
import { get } from "@/lib/adminApiClient";

export interface SalesReport {
  settings: {
    inrPerGb: number;
    supplierUsdPerGb: number;
    inrPerUsd: number;
    gstPercent: number;
    feePercent: number;
    foreignFeePercent: number;
    chargingOn: boolean;
  };
  topups: {
    count: number;
    totalInr: number;
    monthInr: number;
    recent: { at: string; amountInr: number; customer: string }[];
  };
  planPayments: { currency: string; count: number; total: number }[];
  usage: { totalGb: number; monthGb: number; walletGb: number } | null;
  counts: { customers: number; users: number; newUsersThisMonth: number };
  customers: {
    id: string;
    name: string;
    email: string | null;
    plan: string | null;
    joinedAt: string | null;
    paidInr: number;
    balanceInr: number;
    usedGb: number;
  }[];
  plans: { name: string; priceUsd: number; includedGb: number }[];
}

export const useSalesReport = () =>
  useQuery({ queryKey: ["admin", "sales"], queryFn: () => get<SalesReport>("/admin/sales"), staleTime: 15_000 });

export const rupees = (n: number) =>
  `${n < 0 ? "−" : ""}₹${Math.abs(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export const gigabytes = (n: number) => `${n.toLocaleString("en-IN", { maximumFractionDigits: 3 })} GB`;
