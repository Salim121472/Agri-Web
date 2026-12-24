"use client";

import Link from "next/link";
import {
  ArrowUpRight, ArrowRight, TrendingUp, Package, ShoppingCart,
  Wallet, TriangleAlert, CalendarClock, Receipt, Truck, Trophy,
  type LucideIcon,
} from "lucide-react";

import DashboardCard from "@/components/dashboard/DashboardCard";
import TrendChart from "@/components/ui/TrendChart";
import StatusBadge from "@/components/ui/StatusBadge";
import { quickActions } from "@/data/dashboard/dashboardData";
import { formatCurrency, formatDate } from "@/lib/format";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { useDashboardMetrics } from "@/hooks/useBusinessData";

const icons: Record<string, LucideIcon> = {
  sales: ShoppingCart,
  profit: TrendingUp,
  stock: Package,
  products: Package,
  credit: Wallet,
  purchases: Truck,
  expiry: CalendarClock,
  payables: Truck,
};

const detailColors = {
  positive: "text-[#287B4B]",
  warning: "text-[#C78313]",
  danger: "text-[#C44236]",
} as const;

export function SectionHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-4">
      <h2 className="text-base font-bold text-[#1C2D22] sm:text-lg">{title}</h2>
      {subtitle && <p className="mt-1 text-xs text-[#78857B] sm:text-sm">{subtitle}</p>}
    </div>
  );
}

export function WelcomeBanner() {
  return (
    <section className="relative isolate overflow-hidden rounded-2xl bg-[#174D32] px-5 py-8 text-white sm:px-9 sm:py-10 lg:px-10">
      <div className="pointer-events-none absolute -right-12 -top-24 -z-10 h-72 w-72 rounded-full border-[30px] border-white/5 sm:h-96 sm:w-96 sm:border-[45px]" />
      <div className="relative z-10 max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#B9D9BE]">Your Workspace</p>
        <h1 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl">Welcome to Agribusiness</h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-[#D5E6D8]">
          Live view of sales, profit, stock risk and receivables for your shop.
        </p>
        <Link
          href="#business-overview"
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-white px-4 py-3 text-xs font-bold text-[#174D32] transition hover:bg-[#ECF4EC] sm:text-sm"
        >
          View business overview
          <ArrowUpRight size={17} />
        </Link>
      </div>
    </section>
  );
}

export function QuickAccess() {
  return (
    <section>
      <SectionHeading title="Quick Access" subtitle="Jump straight into common daily tasks." />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {quickActions.map((action) => {
          const Icon = icons[action.icon];
          return (
            <Link key={action.title} href={action.href} className="group">
              <DashboardCard className="h-full transition group-hover:border-[#A6C8AE]">
                <div className="flex items-start justify-between">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E6F0E7] text-[#1E5A3B]">
                    <Icon size={21} strokeWidth={1.9} />
                  </span>
                  <ArrowUpRight size={18} className="text-[#A1ABA2] group-hover:text-[#1E5A3B]" />
                </div>
                <h3 className="mt-4 text-sm font-bold text-[#203126]">{action.title}</h3>
                <p className="mt-2 text-xs leading-5 text-[#78857B]">{action.description}</p>
              </DashboardCard>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export function BusinessOverview() {
  const m = useDashboardMetrics();
  const dashboardStats = [
    { title: "Today's Sales", value: formatCurrency(m.salesToday), detail: `${m.saleCountToday} ${m.saleCountToday === 1 ? "sale" : "sales"} today`, type: "positive", icon: "sales", href: "/dashboard/pos?view=sales" },
    { title: "Gross Profit (est.)", value: formatCurrency(m.profitToday), detail: "Sales minus batch cost, before expenses", type: "positive", icon: "profit", href: "/dashboard/reports?view=profit" },
    { title: "Low Stock", value: `${m.lowStock} products`, detail: m.lowStock > 0 ? "Needs action" : "All stocked", type: m.lowStock > 0 ? "warning" : "positive", icon: "stock", href: "/dashboard/inventory" },
    { title: "Receivables", value: formatCurrency(m.receivables), detail: `${m.overdueCustomers} overdue`, type: m.overdueCustomers > 0 ? "danger" : "positive", icon: "credit", href: "/dashboard/credit-ledger" },
  ] as const;

  return (
    <section id="business-overview" className="scroll-mt-24">
      <SectionHeading title="Business Overview" subtitle={m.error ? getApiErrorMessage(m.error) : m.isLoading ? "Loading today's figures..." : "Key performance indicators for today."} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {dashboardStats.map((stat) => {
          const Icon = icons[stat.icon];
          return (
            <Link key={stat.title} href={stat.href} className="group">
              <DashboardCard className="h-full transition group-hover:border-[#A6C8AE]">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-[#728075]">{stat.title}</p>
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#ECF3ED] text-[#287B4B]">
                    <Icon size={18} />
                  </span>
                </div>
                <p className="mt-4 break-words text-xl font-bold tracking-tight text-[#1A2C20] sm:text-2xl">{stat.value}</p>
                <p className={`mt-2 text-xs font-semibold ${detailColors[stat.type]}`}>{stat.detail}</p>
              </DashboardCard>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export function SalesTrendCard() {
  const m = useDashboardMetrics();

  return (
    <DashboardCard className="xl:col-span-3" title="Sales Trend">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-xl font-bold text-[#1C2D22] sm:text-2xl">{formatCurrency(m.weekTotal)}</span>
      </div>
      <p className="mb-4 text-xs text-[#869187]">Completed sales over the last 7 days</p>
      <TrendChart
        data={m.trend}
        width={620}
        height={220}
        label={`Sales over the last 7 days: ${m.trend.map((point) => `${point.day} ${formatCurrency(point.amount)}`).join(", ")}`}
      />
    </DashboardCard>
  );
}

export function ExpiryAlertsCard() {
  const m = useDashboardMetrics();
  const expiryAlerts = m.expiring.slice(0, 4);

  return (
    <DashboardCard
      className="xl:col-span-2"
      title="Expiry Alerts"
      action={
        <Link href="/dashboard/inventory?view=batches" className="text-xs font-semibold text-[#1E5A3B] hover:underline">
          View batches
        </Link>
      }
    >
      <p className="mb-4 text-xs text-[#78857B]">{m.expiryWindowDays ? `Batches in stock that expire within ${m.expiryWindowDays} days.` : "Batches in stock that expire soon."}</p>
      {expiryAlerts.length === 0 && <p className="py-4 text-sm text-[#78857B]">{m.error ? getApiErrorMessage(m.error) : m.isLoading ? "Loading..." : "No batches expiring soon."}</p>}
      <div className="divide-y divide-[#EDF0EB]">
        {expiryAlerts.map((item) => {
          const urgent = item.days <= 30;
          return (
            <div key={item.id} className="flex items-center justify-between gap-3 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${urgent ? "bg-[#FEF0DC] text-[#BD751B]" : "bg-[#ECF2EA] text-[#367A50]"}`}>
                  <TriangleAlert size={17} />
                </span>
                <div className="min-w-0">
                  <p className="break-words text-xs font-semibold text-[#233528] sm:text-sm">{item.product}</p>
                  <p className="mt-1 text-[11px] text-[#879288]">Expiring soon</p>
                </div>
              </div>
              <StatusBadge tone={urgent ? "warning" : "success"}>{item.days} days</StatusBadge>
            </div>
          );
        })}
      </div>
    </DashboardCard>
  );
}

export function ShopSummary() {
  const m = useDashboardMetrics();
  const shopSummary = [
    { label: "Products Sold", value: String(m.unitsToday), info: "Units sold today", icon: "products", href: "/dashboard/pos?view=sales" },
    { label: "Expiring Soon", value: `${m.expiring.length} batches`, info: m.expiryWindowDays ? `Within the ${m.expiryWindowDays}-day alert window` : "Within the alert window", icon: "expiry", href: "/dashboard/inventory?view=batches" },
    { label: "Supplier Payables", value: formatCurrency(m.payables), info: "Outstanding supplier balance", icon: "payables", href: "/dashboard/suppliers" },
  ];

  return (
    <section>
      <SectionHeading title="Shop Summary" subtitle="Stock risk and money owed by and to the shop." />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {shopSummary.map((item) => {
          const Icon = icons[item.icon];
          return (
            <Link key={item.label} href={item.href} className="group">
              <DashboardCard className="h-full transition group-hover:border-[#A6C8AE]">
                <div className="flex items-start justify-between">
                  <p className="text-sm text-[#768278]">{item.label}</p>
                  <Icon size={20} className="text-[#287B4B]" />
                </div>
                <p className="mt-4 text-2xl font-bold text-[#172A1F]">{item.value}</p>
                <p className="mt-2 text-xs text-[#8A958B]">{item.info}</p>
              </DashboardCard>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export function RecentSalesCard() {
  const recentSales = useDashboardMetrics().recentSales;

  return (
    <DashboardCard
      className="xl:col-span-3"
      title="Recent Sales"
      action={
        <Link href="/dashboard/pos?view=sales" className="inline-flex items-center gap-1 text-xs font-semibold text-[#287B4B] hover:underline">
          Sales history
          <ArrowRight size={15} />
        </Link>
      }
    >
      <div className="w-full overflow-x-auto">
        <table className="w-full min-w-130 border-collapse text-left">
          <thead>
            <tr className="bg-[#F5F7F3]">
              {["Invoice", "Customer", "Amount", "Payment"].map((heading) => (
                <th key={heading} className="px-4 py-3 text-xs font-semibold text-[#68786C]">{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {recentSales.map((sale) => (
              <tr key={sale.id} className="border-b border-[#EDF0EB] last:border-b-0">
                <td className="px-4 py-4 text-xs font-semibold text-[#233528]">
                  <Link href={`/dashboard/pos?view=sales&id=${encodeURIComponent(sale.id)}`} className="inline-flex items-center gap-2 hover:underline">
                    <Receipt size={14} className="text-[#7D8C80]" />
                    {sale.invoiceNumber}
                  </Link>
                  <span className="block text-[10px] font-normal text-[#879288]">{formatDate(sale.date)}</span>
                </td>
                <td className="px-4 py-4 text-xs text-[#647368]">{sale.customerName}</td>
                <td className="px-4 py-4 text-xs font-semibold text-[#233528]">{formatCurrency(sale.total)}</td>
                <td className="px-4 py-4">
                  <StatusBadge tone={sale.status === "Cancelled" ? "neutral" : sale.paymentMethod === "Credit" ? "warning" : "success"}>
                    {sale.status === "Cancelled" ? "Cancelled" : sale.paymentMethod}
                  </StatusBadge>
                </td>
              </tr>
            ))}
            {recentSales.length === 0 && (
              <tr><td colSpan={4} className="px-4 py-8 text-center text-xs text-[#879288]">No sales yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </DashboardCard>
  );
}

export function TopProductsCard() {
  const topSellingProducts = useDashboardMetrics().topProducts;

  return (
    <DashboardCard
      className="xl:col-span-2"
      title="Top-Selling Products"
      action={<Trophy size={18} className="text-[#B87520]" />}
    >
      {topSellingProducts.length === 0 && <p className="py-4 text-sm text-[#78857B]">No sales in the last 7 days.</p>}
      <div className="divide-y divide-[#EDF0EB]">
        {topSellingProducts.map((item, index) => (
          <div key={item.product} className="flex items-center justify-between gap-3 py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#ECF3ED] text-xs font-bold text-[#1E5A3B]">
                {index + 1}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#233528]">{item.product}</p>
                <p className="mt-1 text-[11px] text-[#879288]">{item.unitsSold} units this week</p>
              </div>
            </div>
            <span className="shrink-0 text-xs font-bold text-[#1E5A3B]">{formatCurrency(item.revenue)}</span>
          </div>
        ))}
      </div>
    </DashboardCard>
  );
}