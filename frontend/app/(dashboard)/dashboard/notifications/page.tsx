
import type { Metadata } from "next";
import { Suspense } from "react";
import NotificationsView from "@/components/notifications/NotificationsView";

export const metadata: Metadata = {
  title: "Notifications | Agribusiness",
  description:
    "Review inventory, expiry, payment, order and security notifications.",
};

export default function NotificationsPage() {
  return (
    <Suspense fallback={
      <div className="p-5 text-sm text-[#718075]">
        Loading notifications...
      </div>
    }>
      <NotificationsView />
    </Suspense>
  );
}
