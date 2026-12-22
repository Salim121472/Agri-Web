"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, XCircle } from "lucide-react";

import StatusBadge from "@/components/ui/StatusBadge";
import {
  returnStatusTones,
  resolutionLabels,
  conditionLabels,
  formatReturnCurrency,
} from "@/data/returns/returns";
import { approveReturn, rejectReturn } from "@/data/returns/returnActions";
import { logAudit } from "@/data/audit-logs/auditLogs";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { formatDate } from "@/lib/format";
import { useReturnList } from "@/hooks/useReturnList";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useApproveReturnMutation, useRejectReturnMutation } from "@/redux/services/returnsApi";

export default function ReturnDetailsView({ returnId }: { returnId: string }) {
  // Returns from the API (Module 14), then the browser-saved demo returns.
  const { returns, apiIds, isFetching } = useReturnList();
  const [approveOnApi, { isLoading: isApproving }] = useApproveReturnMutation();
  const [rejectOnApi, { isLoading: isRejecting }] = useRejectReturnMutation();
  const isSaving = isApproving || isRejecting;
  const { session, can } = useAuthSession();
  const [rejectReason, setRejectReason] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // The return itself, also when a later product row ("<id>#2") was opened.
  const baseId = returnId.split("#")[0];
  const record = returns.find((item) => item.id === baseId);
  // Every product of this return. Returns made on the New Return page have one.
  const lines = returns.filter((item) => item.id.split("#")[0] === baseId);

  // Wait for the returns from the API before saying "not found".
  if (!record && isFetching) return null;

  if (!record) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold">Return not found</h1>
        <Link href="/dashboard/returns" className="text-sm font-semibold text-[#1E5A3B]">
          ← Back to returns
        </Link>
      </div>
    );
  }

  const isCustomerReturn = record.type === "Customer return";
  const user = session?.name ?? "Unknown";

  const sourceHref = isCustomerReturn
    ? `/dashboard/pos?view=sales&id=${encodeURIComponent(record.sourceId)}`
    : `/dashboard/purchases?view=details&id=${encodeURIComponent(record.sourceId)}`;

  const partyHref = record.partyId
    ? isCustomerReturn
      ? `/dashboard/customers?view=details&id=${encodeURIComponent(record.partyId)}`
      : `/dashboard/suppliers?view=details&id=${encodeURIComponent(record.partyId)}`
    : null;

  const totalValue = lines.reduce((total, line) => total + line.value, 0);

  const stockEffect = lines
    .map((line) =>
      isCustomerReturn
        ? line.condition === "Damaged"
          ? `${line.quantity} unit(s) booked in to batch ${line.batchNumber} and written off as damaged`
          : `+${line.quantity} unit(s) back into batch ${line.batchNumber}`
        : `−${line.quantity} unit(s) out of batch ${line.batchNumber}`
    )
    .join(", ");

  const moneyEffect =
    record.resolution === "Refund"
      ? `${formatReturnCurrency(totalValue)} ${isCustomerReturn ? "paid out to" : "received from"} ${record.partyName} by ${record.refundMethod} (shown in Payments & Cash)`
      : record.resolution === "Credit"
        ? isCustomerReturn
          ? `${formatReturnCurrency(totalValue)} taken off the customer's credit balance (Credit Ledger)`
          : `${formatReturnCurrency(totalValue)} taken off the amount owed to the supplier`
        : "No money change";

  const details = [
    { label: "Original document", value: <Link href={sourceHref} className="font-semibold text-[#1E5A3B] hover:underline">{record.reference}</Link> },
    { label: isCustomerReturn ? "Customer" : "Supplier", value: partyHref ? <Link href={partyHref} className="font-semibold text-[#1E5A3B] hover:underline">{record.partyName}</Link> : record.partyName },
    // With several products each one gets a number: "Product 1", "Batch 1"…
    ...lines.flatMap((line, index) => {
      const suffix = lines.length > 1 ? ` ${index + 1}` : "";
      return [
        { label: `Product${suffix}`, value: <Link href={`/dashboard/products?view=details&id=${encodeURIComponent(line.productId)}`} className="font-semibold text-[#1E5A3B] hover:underline">{line.productName}</Link> },
        { label: `Batch${suffix}`, value: line.batchNumber },
        { label: `Quantity${suffix}`, value: line.quantity },
        { label: `Price per unit${suffix}`, value: formatReturnCurrency(line.unitValue) },
      ];
    }),
    { label: "Return value", value: <strong>{formatReturnCurrency(totalValue)}</strong> },
    { label: "Settlement", value: resolutionLabels[record.type][record.resolution] },
    ...lines.flatMap((line, index) =>
      line.condition ? [{ label: lines.length > 1 ? `Condition ${index + 1}` : "Condition", value: conditionLabels[line.condition] }] : []
    ),
    { label: "Reason", value: record.reason },
    { label: "Requested", value: `${formatDate(record.createdAt)} by ${record.createdBy}` },
    ...(record.completedAt ? [{ label: "Approved", value: `${formatDate(record.completedAt)} by ${record.completedBy}` }] : []),
    ...(record.rejectedAt ? [{ label: "Rejected", value: `${formatDate(record.rejectedAt)} by ${record.rejectedBy} — ${record.rejectReason}` }] : []),
  ];

  /** Database return: POST /api/returns/:id/approve. Demo return: approved in the browser as before. */
  async function handleApprove() {
    setError("");

    if (apiIds.has(baseId)) {
      try {
        const saved = await approveOnApi(baseId).unwrap();
        logAudit(user, "Return approved", `${saved.returnNumber} (${saved.type}) for ${saved.reference}: ${formatReturnCurrency(saved.value)} — ${saved.resolution}`);
      } catch (approveError) {
        return setError(getApiErrorMessage(approveError));
      }
    } else {
      const result = approveReturn(baseId, user);
      if (result) return setError(result);
    }
    setMessage("Return approved. Stock and money entries were created.");
  }

  /** Database return: POST /api/returns/:id/reject. Demo return: rejected in the browser as before. */
  async function handleReject() {
    setError("");

    if (apiIds.has(baseId)) {
      const reason = rejectReason.trim();
      if (reason.length < 5) return setError("Please enter a clear rejection reason (at least 5 characters).");
      try {
        const saved = await rejectOnApi({ id: baseId, reason }).unwrap();
        logAudit(user, "Return rejected", `${saved.returnNumber} for ${saved.reference}: ${reason}`);
      } catch (rejectError) {
        return setError(getApiErrorMessage(rejectError));
      }
    } else {
      const result = rejectReturn(baseId, rejectReason, user);
      if (result) return setError(result);
    }
    setMessage("Return rejected. Nothing in stock or money was changed.");
  }

  return (
    <div className="w-full space-y-6">
      <Link href="/dashboard/returns" className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E5A3B]">
        <ArrowLeft size={16} /> Back to returns
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-semibold text-[#192B20]">Return {record.returnNumber}</h1>
          <p className="mt-1 text-xs text-[#718075]">{record.type} · {record.reference}</p>
        </div>
        <StatusBadge tone={returnStatusTones[record.status]}>{record.status}</StatusBadge>
      </div>

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {message && <p role="status" className="text-sm text-[#1E5A3B]">{message}</p>}

      <section className="rounded-xl border border-[#DCE4DC] bg-white p-5">
        <h2 className="mb-4 font-semibold">Return details</h2>
        <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
          {details.map((item) => (
            <div key={item.label}>
              <dt className="text-xs text-[#718075]">{item.label}</dt>
              <dd className="mt-1 text-sm text-[#25382A]">{item.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="rounded-xl border border-[#DCE4DC] bg-[#F7F9F7] p-5">
        <h2 className="font-semibold">{record.status === "Completed" ? "What this return changed" : "What approval will change"}</h2>
        <dl className="mt-4 grid gap-5 md:grid-cols-2">
          {[
            { label: "Stock", value: record.status === "Rejected" ? "Nothing — return rejected" : stockEffect },
            { label: "Money", value: record.status === "Rejected" ? "Nothing — return rejected" : moneyEffect },
          ].map((item) => (
            <div key={item.label}>
              <dt className="text-xs text-[#718075]">{item.label}</dt>
              <dd className="mt-2 text-sm font-semibold text-[#25382A]">{item.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {record.status === "Pending" && (
        can("returns.approve") ? (
          <section className="rounded-xl border border-[#F0D9A7] bg-[#FFF8E8] p-5">
            <p className="text-sm font-semibold text-[#8B5E13]">Check the product and the original document before approving.</p>
            <p className="mt-1 text-xs text-[#8B5E13]">Approving creates the stock and money entries above. They cannot be edited later — a mistake needs a new adjustment.</p>

            <div className="mt-4 flex flex-wrap items-end gap-3">
              <button type="button" onClick={handleApprove} disabled={isSaving} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1E5A3B] px-5 text-xs font-semibold text-white">
                <CheckCircle2 size={16} /> Approve return
              </button>

              <label className="min-w-[220px] flex-1">
                <span className="mb-2 block text-xs font-semibold text-[#8B5E13]">Rejection reason</span>
                <input value={rejectReason} onChange={(event) => setRejectReason(event.target.value)} placeholder="Why is this return rejected?" className="h-10 w-full rounded-lg border border-[#E7D3AC] bg-white px-3 text-sm outline-none focus:border-[#1E5A3B]" />
              </label>

              <button type="button" onClick={handleReject} disabled={isSaving} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#E7C2BD] bg-white px-5 text-xs font-semibold text-[#A34E45]">
                <XCircle size={15} /> Reject
              </button>
            </div>
          </section>
        ) : (
          <p className="rounded-xl border border-[#F0D9A7] bg-[#FFF8E8] p-5 text-sm text-[#8B5E13]">
            Waiting for an Owner or Manager to approve this return.
          </p>
        )
      )}
    </div>
  );
}