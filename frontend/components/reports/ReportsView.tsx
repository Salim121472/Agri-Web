"use client";

import { useRouter } from "next/navigation";

import {
  ChartColumnIncreasing,
  TrendingUp,
  Boxes,
  CalendarClock,
  ShoppingCart,
  Wallet,
  Package,
  TriangleAlert,
  Truck,
  Users,
  CircleDollarSign,
  type LucideIcon,
} from "lucide-react";

import PageHeader from "@/components/ui/PageHeader";
import DashboardCard from "@/components/dashboard/DashboardCard";
import TrendChart from "@/components/ui/TrendChart";
import ReportCard from "./ReportCard";

import {
  reportDefinitions,
  type ReportType,
} from "@/data/reports/reports";
import { useSalesTrend } from "@/hooks/useReports";

const reportIcons: Record<ReportType, LucideIcon> = {
  sales: ChartColumnIncreasing,
  profit: TrendingUp,
  inventory: Boxes,
  expiry: CalendarClock,
  purchases: ShoppingCart,
  receivables: Wallet,
  "product-sales": Package,
  "low-stock": TriangleAlert,
  suppliers: Truck,
  customers: Users,
  expenses: CircleDollarSign,
};

export default function ReportsView() {
  const router = useRouter();
  const trend = useSalesTrend(14);

  function openReport(reportType: ReportType) {
    router.push(`/dashboard/reports?view=${reportType}`);
  }

  return (
    <div className="space-y-8">
      <PageHeader
        breadcrumbs={[
          {
            label: "Shop Management",
            href: "/dashboard",
          },
          { label: "Reports" },
        ]}
        eyebrow="Business Analytics"
        icon={ChartColumnIncreasing}
        title="Reports"
        description="Sales, profit, inventory, expiry, purchases, customer credit and expenses."
      />

      {/* Report cards */}
      <section
        aria-label="Available reports"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
      >
        {reportDefinitions.map((report) => (
          <ReportCard
            key={report.id}
            report={report}
            icon={reportIcons[report.id]}
            onOpen={openReport}
          />
        ))}
      </section>

      {/* Sales trend chart */}
      <DashboardCard
        title="Sales Trend"
        action={
          <span className="rounded-full bg-[#E7F2E9] px-3 py-1.5 text-xs font-semibold text-[#287B4B]">
            Last 14 days
          </span>
        }
      >
        <TrendChart
          data={trend}
          label="Net sales per day for the last 14 days (completed sales minus approved customer returns)"
        />
      </DashboardCard>

      {/* Footer */}
      <p className="pb-3 text-center text-xs text-[#919D92]">
        Agribusiness Reports · Built from shop records
      </p>
    </div>
  );
}