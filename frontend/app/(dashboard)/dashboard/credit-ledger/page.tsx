import type { Metadata } from "next";
import CreditLedgerView from "@/components/credit-ledger/CreditLedgerView";

export const metadata: Metadata = {
  title: "Credit Ledger | Agribusiness",
  description:
    "View customer credit balances, outstanding receivables, and payment history.",
};

type CreditLedgerPageProps = {
  searchParams: Promise<{
    customer?: string;
  }>;
};

export default async function CreditLedgerPage({
  searchParams,
}: CreditLedgerPageProps) {
  const { customer } = await searchParams;

  return <CreditLedgerView key={customer ?? "all"} customerId={customer} />;
}