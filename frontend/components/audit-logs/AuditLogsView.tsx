"use client";

import { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";

import { useAuditLogs } from "@/hooks/useAuditLogs";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import {
  auditLogResults,
  type AuditLog,
  type AuditLogResult,
} from "@/data/audit-logs/auditLogs";

const resultClasses: Record<AuditLogResult, string> = {
  Success: "bg-[#E7F3EA] text-[#205D38]",
  Blocked: "bg-[#E7F3EA] text-[#205D38]",
  Failed: "bg-[#FCE8E6] text-[#B42318]",
};

const columns: {
  key: keyof AuditLog;
  label: string;
}[] = [
  { key: "time", label: "Time" },
  { key: "user", label: "User" },
  { key: "event", label: "Event" },
  { key: "details", label: "Details" },
  { key: "result", label: "Result" },
];

const inputClass =
  "h-10 w-full min-w-0 rounded-lg border border-[#DFE5DD] bg-white px-3 text-[13px] text-[#1C2D22] outline-none focus:border-[#1E5A3B] focus:ring-2 focus:ring-[#1E5A3B]/10";

/** The search is sent this long after the last key press, not on every letter. */
const SEARCH_DELAY_MS = 300;

export default function AuditLogsView() {
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [user, setUser] = useState("All");
  const [event, setEvent] = useState("All");
  const [result, setResult] = useState("All");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setAppliedSearch(search.trim()), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [search]);

  const invalidRange = Boolean(fromDate && toDate && fromDate > toDate);

  // The API filters the whole log (GET /api/audit-logs).
  const { log, error } = useAuditLogs({
    search: appliedSearch || undefined,
    user: user === "All" ? undefined : user,
    event: event === "All" ? undefined : event,
    result: auditLogResults.find((item) => item === result),
    from: (!invalidRange && fromDate) || undefined,
    to: (!invalidRange && toDate) || undefined,
  });

  const filteredLogs = invalidRange || error ? [] : (log?.items ?? []);
  const allEntries = log?.allEntries ?? 0;

  const selectFilters = [
    { label: "User", value: user, set: setUser, options: log?.users ?? [] },
    { label: "Event", value: event, set: setEvent, options: log?.events ?? [] },
    { label: "Result", value: result, set: setResult, options: auditLogResults },
  ];

  const dateFilters = [
    { label: "From date", value: fromDate, set: setFromDate },
    { label: "To date", value: toDate, set: setToDate },
  ];

  const hasFilters = Boolean(search.trim() || fromDate || toDate) || [user, event, result].some((value) => value !== "All");

  function clearFilters() {
    setSearch("");
    setAppliedSearch("");
    setUser("All");
    setEvent("All");
    setResult("All");
    setFromDate("");
    setToDate("");
  }

  return (
    <div className="w-full">
      {/* Page heading */}
      <div className="mb-7">
        <h1 className="text-[26px] font-semibold tracking-tight text-[#192B20]">
          Audit log
        </h1>
        <p className="mt-1 text-[13px] text-[#718075]">
          Price changes, stock adjustments, refunds, logins and
          permission changes.
        </p>
      </div>

      {/* Filters */}
      <section aria-label="Audit log filters" className="mb-5 rounded-xl border border-[#DFE5DD] bg-white p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
          <label className="sm:col-span-2 lg:col-span-3 2xl:col-span-1">
            <span className="mb-2 block text-xs font-semibold text-[#67786C]">Search</span>
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="User, event or details…" className={inputClass} />
          </label>

          {selectFilters.map((filter) => (
            <label key={filter.label}>
              <span className="mb-2 block text-xs font-semibold text-[#67786C]">{filter.label}</span>
              <select value={filter.value} onChange={(e) => filter.set(e.target.value)} className={inputClass}>
                <option value="All">All</option>
                {filter.options.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
            </label>
          ))}

          {dateFilters.map((filter) => (
            <label key={filter.label}>
              <span className="mb-2 block text-xs font-semibold text-[#67786C]">{filter.label}</span>
              <input type="date" value={filter.value} onChange={(e) => filter.set(e.target.value)} className={inputClass} />
            </label>
          ))}
        </div>

        {invalidRange && (
          <p role="alert" className="mt-3 text-sm text-red-600">From date cannot be later than To date.</p>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#718075]">
            Showing {filteredLogs.length} of {allEntries} entries
          </p>
          <button
            type="button"
            onClick={clearFilters}
            disabled={!hasFilters}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#DFE5DD] px-4 text-xs font-semibold text-[#1E5A3B] disabled:opacity-40"
          >
            <RotateCcw size={14} /> Clear filters
          </button>
        </div>
      </section>

      {/* Audit log table */}
      <div className="overflow-hidden rounded-xl border border-[#DFE5DD] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead>
              <tr className="bg-[#F5F7F5]">
                {columns.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    className="px-4 py-4 text-[12px] font-semibold text-[#67786C]"
                  >
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {filteredLogs.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length}
                    className="px-5 py-16 text-center text-sm text-[#718075]"
                  >
                    {error
                      ? getApiErrorMessage(error)
                      : !log
                        ? "Loading audit log..."
                        : allEntries === 0
                          ? "No audit logs available."
                          : "No audit logs match the selected filters."}
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr
                    key={log.id}
                    className="border-t border-[#EEF0ED] first:border-t-0"
                  >
                    <td className="whitespace-nowrap px-4 py-9 text-[13px] text-[#1C2D22]">
                      {log.time}
                    </td>

                    <td className="whitespace-nowrap px-4 py-9 text-[13px] text-[#1C2D22]">
                      {log.user}
                    </td>

                    <td className="px-4 py-9 text-[13px] text-[#1C2D22]">
                      {log.event}
                    </td>

                    <td className="px-4 py-9 text-[13px] text-[#1C2D22]">
                      {log.details}
                    </td>

                    <td className="px-4 py-9">
                      <span
                        className={`inline-flex min-w-[76px] items-center justify-center rounded-full px-3 py-1 text-[11px] font-semibold ${resultClasses[log.result]}`}
                      >
                        {log.result}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}