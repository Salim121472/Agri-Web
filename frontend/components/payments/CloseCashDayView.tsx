"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import {
  calculateCashSummary,
  cashClosureStore,
  formatCashCurrency,
  getOpeningCash,
} from "@/data/payments/cashManagement";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { useCashClosures } from "@/hooks/useCashClosures";
import { useCloseCashDayMutation } from "@/redux/services/paymentsApi";
import { todayISO } from "@/data/inventory/ledger";
import { logAudit } from "@/data/audit-logs/auditLogs";
import { formatDate } from "@/lib/format";
import { useCashTransactions } from "@/hooks/useBusinessData";
import { useAuthSession } from "@/hooks/useAuthSession";

const inputClass =
  "h-10 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 text-sm outline-none focus:border-[#1E5A3B]";

export default function CloseCashDayView({ initialDate }: { initialDate?: string }) {
  const transactions = useCashTransactions();
  // Closed days from the API (Module 13); closing a day saves it in the database for every device.
  const { closures, fromApi } = useCashClosures();
  const [closeOnApi, { isLoading: isClosing }] = useCloseCashDayMutation();
  const { session } = useAuthSession();

  const [date, setDate] = useState(initialDate ?? todayISO());
  const [counted, setCounted] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");

  const opening = getOpeningCash(closures, date);
  const summary = calculateCashSummary(transactions, date, opening);
  const closed = closures.find((closure) => closure.date === date);
  const variance = (Number(counted) || 0) - summary.expectedTill;

  async function handleClose(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const countedCash = Number(counted);
    if (closed) return setError("This day is already closed.");
    if (date > todayISO()) return setError("You cannot close a future day.");
    if (counted.trim() === "" || !Number.isFinite(countedCash) || countedCash < 0) {
      return setError("Enter the cash counted in the till.");
    }
    if (variance !== 0 && notes.trim().length < 5) {
      return setError("There is a difference. Please explain it in the notes.");
    }

    // POST /api/cash/closures: the API calculates the expected cash again and saves the count.
    if (fromApi) {
      try {
        const { closure } = await closeOnApi({ date, countedCash, notes: notes.trim() || undefined }).unwrap();
        // The figures the API saved (expected cash calculated again from the database).
        logAudit(session?.name ?? "Unknown", "Cash day closed", `${date}: expected ${closure?.expectedCash ?? summary.expectedTill}, counted ${countedCash}, difference ${closure?.variance ?? variance}`);
      } catch (closeError) {
        return setError(getApiErrorMessage(closeError));
      }
      setCounted("");
      setNotes("");
      return;
    }

    cashClosureStore.save([
      ...closures,
      {
        date,
        openingCash: opening,
        expectedCash: summary.expectedTill,
        countedCash,
        variance,
        closedAt: new Date().toISOString(),
        closedBy: session?.name ?? "Unknown",
        notes: notes.trim() || undefined,
      },
    ]);

    logAudit(session?.name ?? "Unknown", "Cash day closed", `${date}: expected ${summary.expectedTill}, counted ${countedCash}, difference ${variance}`);
    setCounted("");
    setNotes("");
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href="/dashboard/payments" className="text-xs font-semibold text-[#1E5A3B] hover:underline">← Back to payments</Link>
        <h1 className="mt-3 text-[26px] font-semibold tracking-tight text-[#192B20]">Close cash day</h1>
        <p className="mt-1 text-xs text-[#718075]">
          Count the till and compare it with what the records expect. Opening cash comes from the last closed day.
        </p>
      </div>

      <form onSubmit={handleClose} className="space-y-5 rounded-xl border border-[#DCE4DC] bg-white p-5">
        <label className="block max-w-xs space-y-1 text-xs font-semibold">
          <span className="block">Day</span>
          <input type="date" max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
        </label>

        <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
          {[
            ["Opening cash", opening],
            ["Cash in", summary.cashIn],
            ["Cash out", summary.cashOut],
            ["Expected in till", summary.expectedTill],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg bg-[#F7F9F7] p-3">
              <dt className="text-xs text-[#718075]">{label}</dt>
              <dd className="mt-1 font-bold">{formatCashCurrency(Number(value))}</dd>
            </div>
          ))}
        </dl>

        {closed ? (
          <p className="rounded-lg bg-[#E8F3EA] p-4 text-sm text-[#1E5A3B]">
            Closed by {closed.closedBy}: counted {formatCashCurrency(closed.countedCash)}, difference{" "}
            {formatCashCurrency(closed.variance)}. Closed days cannot be changed.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className="space-y-1 text-xs font-semibold">
                <span className="block">Cash counted in till (Rs.) *</span>
                <input type="number" min={0} step="0.01" value={counted} onChange={(e) => setCounted(e.target.value)} className={inputClass} />
              </label>
              <label className="space-y-1 text-xs font-semibold">
                <span className="block">Notes {variance !== 0 && counted ? "(required — explain the difference)" : ""}</span>
                <input value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} />
              </label>
            </div>
            {counted && (
              <p className={`text-sm font-semibold ${variance === 0 ? "text-[#287B4B]" : "text-[#BB3934]"}`}>
                Difference: {variance > 0 ? "+" : ""}{formatCashCurrency(variance)} {variance === 0 ? "(balanced)" : variance > 0 ? "(extra cash)" : "(cash short)"}
              </p>
            )}
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <button type="submit" disabled={isClosing} className="h-10 rounded-lg bg-[#1E5A3B] px-5 text-xs font-semibold text-white">Close day</button>
          </>
        )}
      </form>

      <section className="overflow-x-auto rounded-xl border border-[#DCE4DC] bg-white">
        <h2 className="border-b border-[#EDF0EC] p-4 text-sm font-semibold">Closed days</h2>
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-[#F5F7F5]">
            <tr>
              {["Day", "Opening", "Expected", "Counted", "Difference", "Closed by", "Notes"].map((heading) => (
                <th key={heading} className="px-4 py-3 text-xs font-semibold text-[#68776C]">{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...closures].sort((a, b) => b.date.localeCompare(a.date)).map((closure) => (
              <tr key={closure.date} className="border-t border-[#EEF1ED]">
                <td className="px-4 py-3">{formatDate(closure.date)}</td>
                <td className="px-4 py-3">{formatCashCurrency(closure.openingCash)}</td>
                <td className="px-4 py-3">{formatCashCurrency(closure.expectedCash)}</td>
                <td className="px-4 py-3">{formatCashCurrency(closure.countedCash)}</td>
                <td className={`px-4 py-3 font-semibold ${closure.variance === 0 ? "text-[#287B4B]" : "text-[#BB3934]"}`}>{formatCashCurrency(closure.variance)}</td>
                <td className="px-4 py-3">{closure.closedBy}</td>
                <td className="px-4 py-3 text-xs text-[#58695D]">{closure.notes ?? "—"}</td>
              </tr>
            ))}
            {closures.length === 0 && (
              <tr><td colSpan={7} className="py-8 text-center text-[#718075]">No days closed yet.</td></tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}