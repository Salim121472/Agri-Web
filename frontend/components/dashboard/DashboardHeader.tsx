"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Menu, ChevronDown, Store, Bell, LogOut, Settings, ShieldCheck,
} from "lucide-react";

import { getInitials } from "@/data/auth/auth";
import { useAuthSession } from "@/hooks/useAuthSession";

type HeaderProps = {
  onMenuClick: () => void;
};

const userMenuLinks = [
  { label: "Business settings", href: "/dashboard/settings", icon: Settings },
  { label: "Account security", href: "/dashboard?view=security", icon: ShieldCheck },
  { label: "Sign out", href: "/dashboard?view=sign-out", icon: LogOut },
];

export default function DashboardHeader({
  onMenuClick,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { session } = useAuthSession();

  return (
    <header className="sticky top-0 z-30 flex min-h-18 items-center justify-between gap-3 border-b border-[#E3E5DE] bg-[#FAFAF7] px-4 sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          aria-label="Open navigation"
          onClick={onMenuClick}
          className="rounded-lg p-2 text-[#1E5A3B] hover:bg-[#EBF1EB] lg:hidden"
        >
          <Menu size={22} />
        </button>

        <div className="flex min-w-0 items-center gap-2 rounded-lg border border-[#DFE4DC] bg-white px-3 py-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#1E5A3B] text-white">
            <Store size={17} />
          </span>
          <span className="truncate text-xs font-semibold text-[#24392B] sm:text-sm">
            Main Shop
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3 sm:gap-5">
        <Link
          href="/dashboard/notifications"
          aria-label="Notifications"
          className="rounded-lg p-2 text-[#5A675D] hover:bg-[#EBF1EB]"
        >
          <Bell size={19} />
        </Link>

        <div className="relative">
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
            className="flex items-center gap-2.5 rounded-lg p-1 hover:bg-[#EBF1EB]"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1E5A3B] text-xs font-semibold text-white">
              {getInitials(session?.name ?? "")}
            </span>
            <span className="hidden text-left sm:block">
              <span className="block text-xs font-semibold text-[#233528]">{session?.name}</span>
              <span className="block text-[11px] text-[#7A867D]">{session?.role}</span>
            </span>
            <ChevronDown size={15} className="hidden text-[#738077] sm:block" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full mt-2 w-52 rounded-xl border border-[#E0E4DD] bg-white p-1.5 shadow-lg"
            >
              {userMenuLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-[#2A3C30] hover:bg-[#F2F5F0]"
                >
                  <item.icon size={16} className="text-[#5A675D]" />
                  {item.label}
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}