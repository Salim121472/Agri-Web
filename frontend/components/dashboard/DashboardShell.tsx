"use client";

import { Suspense, useState, type ReactNode } from "react";
import DashboardSidebar from "./DashboardSidebar";
import DashboardHeader from "./DashboardHeader";

type DashboardShellProps = {
  children: ReactNode;
};

export default function DashboardShell({
  children,
}: DashboardShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#F4F2EE] text-[#1C2D22]">
      {/* The sidebar reads ?view= for the active link, so it needs a Suspense boundary */}
      <Suspense fallback={null}>
        <DashboardSidebar
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />
      </Suspense>

      <div className="min-w-0 lg:pl-65">
        <DashboardHeader
          onMenuClick={() => setSidebarOpen(true)}
        />

        <main className="min-w-0 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto max-w-400">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}