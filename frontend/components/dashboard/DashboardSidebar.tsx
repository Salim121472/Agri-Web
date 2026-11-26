"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  LayoutDashboard, Package, Boxes, ShoppingCart,
  Truck, Users, Receipt, Wallet, RotateCcw,
  CircleDollarSign, ChartColumnIncreasing,
  UserCog, Settings, Leaf, X, ScrollText, FolderTree,CreditCard,Bell,ShoppingBag,
  type LucideIcon,
} from "lucide-react";
import { dashboardNavigation } from "@/data/dashboard/dashboardData";
import { getInitials } from "@/data/auth/auth";
import { canAccessPath } from "@/data/auth/permissions";
import { useAuthSession } from "@/hooks/useAuthSession";

type SidebarProps = {
  open: boolean;
  onClose: () => void;
};

const icons: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  products: Package,
  inventory: Boxes,
  purchases: ShoppingCart,
  suppliers: Truck,
  customers: Users,
  sales: Receipt,
  credit: Wallet,
  returns: RotateCcw,
  expenses: CircleDollarSign,
  reports: ChartColumnIncreasing,
  users: UserCog,
  settings: Settings,
  audit: ScrollText,
  categories: FolderTree,
  payments: CreditCard,
  notifications: Bell,
  orders: ShoppingBag,

};

export default function DashboardSidebar({
  open,
  onClose,
}: SidebarProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { session } = useAuthSession();

  return (
    <>
      {open && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
        />
      )}

      <aside
        className={`
          fixed inset-y-0 left-0 z-50 flex w-65
          flex-col border-r border-[#E3E5DE]
          bg-[#FAFAF7] transition-transform duration-300
          lg:translate-x-0
          ${open ? "translate-x-0" : "-translate-x-full"}
        `}
      >
        <div className="flex h-19 shrink-0 items-center justify-between border-b border-[#E3E5DE] px-5">
          <Link href="/dashboard" onClick={onClose} className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1E5A3B] text-white">
              <Leaf size={23} />
            </div>
            <div>
              <h1 className="text-[17px] font-bold tracking-tight text-[#1E5A3B]">
                Agribusiness
              </h1>
              <p className="text-[10px] text-[#718075]">
                Shop Management
              </p>
            </div>
          </Link>

          <button type="button" onClick={onClose} aria-label="Close menu" className="lg:hidden">
            <X size={20} />
          </button>
        </div>

        <nav aria-label="Main navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
          {dashboardNavigation
            .filter((item) => session && canAccessPath(session.role, item.href))
            .map((item) => {
            const Icon = icons[item.icon];
            const currentView = searchParams.get("view");

            const active =
              item.href === "/dashboard/products?view=categories"
                ? pathname === "/dashboard/products" &&
                currentView === "categories"
                : item.href === "/dashboard/products"
                  ? pathname === "/dashboard/products" &&
                  currentView !== "categories"
                  : pathname === item.href;

            const classes = `
              flex items-center gap-3 rounded-lg px-3 py-2.5
              text-[13px] font-medium transition-colors
              ${active
                ? "bg-[#1E5A3B] text-white"
                : "text-[#47574C] hover:bg-[#EBF1EB]"}
            `;

            if (!item.ready) {
              return (
                <div
                  key={item.href}
                  title="This module is not implemented yet"
                  aria-disabled="true"
                  className={`${classes} cursor-not-allowed opacity-65`}
                >
                  <Icon size={18} strokeWidth={1.8} />
                  <span>{item.label}</span>
                </div>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                aria-current={active ? "page" : undefined}
                className={classes}
              >
                <Icon size={18} strokeWidth={1.8} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-[#E3E5DE] p-4">
          <div className="flex items-center gap-3 rounded-xl p-2">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#DCEBDD] font-semibold text-[#1E5A3B]">
              {getInitials(session?.name ?? "")}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#1C2D22]">
                {session?.name}
              </p>
              <p className="text-xs text-[#77847A]">
                {session?.role}
              </p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}