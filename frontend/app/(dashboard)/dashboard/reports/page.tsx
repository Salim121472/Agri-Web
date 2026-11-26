
import type { Metadata } from "next";

import ReportsView from "@/components/reports/ReportsView";
import ReportDetailView from "@/components/reports/ReportDetailView";

import {
  reportDefinitions,
  type ReportType,
} from "@/data/reports/reports";

export const metadata: Metadata = {
  title: "Reports | Agribusiness",
  description:
    "View sales, profit, inventory, expiry, purchases and receivables reports.",
};

type ReportsPageProps = {
  searchParams: Promise<{
    view?: string;
  }>;
};

export default async function ReportsPage({
  searchParams,
}: ReportsPageProps) {
  const { view } = await searchParams;

  const validReport = reportDefinitions.find(
    (report) => report.id === view
  );

  if (validReport) {
    return (
      <ReportDetailView
        reportType={validReport.id as ReportType}
      />
    );
  }

  return <ReportsView />;
}
