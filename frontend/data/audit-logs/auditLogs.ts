import { createLocalStore } from "@/lib/localStore";

export type AuditLogResult = "Success" | "Blocked" | "Failed";

export const auditLogResults: AuditLogResult[] = ["Success", "Blocked", "Failed"];

export type AuditLog = {
  id: string;
  /** Display time, e.g. "07 Oct 01:18". */
  time: string;
  /** Local date and time (YYYY-MM-DDTHH:mm), used for date filters. Older saved entries may not have it. */
  at?: string;
  user: string;
  event: string;
  details: string;
  result: AuditLogResult;
};

export const auditLogs: AuditLog[] = [
  {
    id: "audit-001",
    time: "07 Oct 01:18",
    at: "2026-10-07T01:18",
    user: "Kamran Javaid",
    event: "Product price changed",
    details: "Crop Shield: 1,300 -> 1,350",
    result: "Success",
  },
  {
    id: "audit-002",
    time: "07 Oct 00:54",
    at: "2026-10-07T00:54",
    user: "Ali Raza",
    event: "Stock adjustment",
    details: "Fungi Stop: 15 -> 12",
    result: "Success",
  },
  {
    id: "audit-003",
    time: "06 Oct 22:12",
    at: "2026-10-06T22:12",
    user: "Usman Khan",
    event: "Invoice cancelled",
    details: "INV-1038",
    result: "Success",
  },
  {
    id: "audit-004",
    time: "06 Oct 18:40",
    at: "2026-10-06T18:40",
    user: "Unknown",
    event: "Failed login",
    details: "admin@agribusiness.pk",
    result: "Blocked",
  },
];

/** Audit entries recorded by the app (newest first). Staff cannot edit or delete them here. */
export const auditLogStore = createLocalStore<AuditLog[]>(
  "agribusiness-demo-audit-v1",
  [],
  Array.isArray
);

const pad = (value: number) => String(value).padStart(2, "0");

/** Records a sensitive action: who, what, which record, old → new values. */
export function logAudit(user: string, event: string, details: string, result: AuditLogResult = "Success") {
  if (typeof window === "undefined") return;

  const now = new Date();
  const time = now.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  const at = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;

  auditLogStore.save([
    { id: crypto.randomUUID(), time, at, user, event, details, result },
    ...auditLogStore.load(),
  ]);
}