import type { Metadata } from "next";

import AccountSecurityView from "@/components/account/AccountSecurityView";
import Can from "@/components/auth/Can";
import SignOutConfirmation from "@/components/auth/SignOutConfirmation";
import {
  WelcomeBanner,
  QuickAccess,
  BusinessOverview,
  SalesTrendCard,
  ExpiryAlertsCard,
  ShopSummary,
  RecentSalesCard,
  TopProductsCard,
} from "@/components/dashboard/DashboardSections";

export const metadata: Metadata = {
  title: "Dashboard | Agribusiness",
  description: "Live view of sales, profit, stock risk and receivables.",
};

type DashboardPageProps = {
  searchParams: Promise<{ view?: string }>;
};

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const { view } = await searchParams;

  // Every signed-in role may open their own account security page.
  if (view === "security") return <AccountSecurityView />;

  return (
    <div className="space-y-8">
      {view === "sign-out" && <SignOutConfirmation />}

      <WelcomeBanner />
      <QuickAccess />
      {/* Sales, profit and receivable figures are hidden from roles without financial access. */}
      <Can permission="reports.financial">
        <BusinessOverview />
      </Can>

      <section className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-5">
        <Can permission="reports.financial">
          <SalesTrendCard />
        </Can>
        <ExpiryAlertsCard />
      </section>

      <Can permission="reports.financial">
        <ShopSummary />

        <section className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-5">
          <RecentSalesCard />
          <TopProductsCard />
        </section>
      </Can>
    </div>
  );
}