
import type { Metadata } from "next";
import AuditLogsView from "@/components/audit-logs/AuditLogsView";

export const metadata: Metadata = {
  title: "Audit Log | Agribusiness",
  description:
    "View staff activity, price changes, inventory adjustments, refunds and security events.",
};

export default function AuditLogsPage() {
  return <AuditLogsView />;
}
