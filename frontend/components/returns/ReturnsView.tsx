"use client";

import { useState } from "react";
import Link from "next/link";
import { RotateCcw, Plus } from "lucide-react";

import PageHeader from "@/components/ui/PageHeader";
import DataTable, { type TableColumn } from "@/components/ui/DataTable";
import StatusBadge from "@/components/ui/StatusBadge";
import {
  returnKinds,
  returnStatuses,
  returnStatusTones,
  formatReturnCurrency,
  type ReturnRecord,
} from "@/data/returns/returns";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { formatDate } from "@/lib/format";
import { useReturnList } from "@/hooks/useReturnList";

const inputClass =
  "h-10 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 text-sm outline-none focus:border-[#1E5A3B]";

const detailsHref = (record: ReturnRecord) =>
  `/dashboard/returns?view=details&id=${encodeURIComponent(record.id)}`;

const columns: TableColumn<ReturnRecord>[] = [
  { key: "return", header: "Return", render: (row) => <Link href={detailsHref(row)} className="whitespace-nowrap font-semibold text-[#1E5A3B] hover:underline">{row.returnNumber}</Link> },
  { key: "date", header: "Date", render: (row) => <span className="whitespace-nowrap text-[#58695D]">{formatDate(row.createdAt)}</span> },
  { key: "type", header: "Type", render: (row) => <span className="text-[#58695D]">{row.type}</span> },
  { key: "reference", header: "Reference", render: (row) => <span className="whitespace-nowrap text-[#58695D]">{row.reference}</span> },
  { key: "party", header: "Customer / Supplier", render: (row) => <span className="text-[#233528]">{row.partyName}</span> },
  { key: "product", header: "Product", render: (row) => <span className="font-semibold text-[#233528]">{row.productName}</span> },
  { key: "quantity", header: "Qty", render: (row) => row.quantity },
  { key: "value", header: "Value", render: (row) => <span className="whitespace-nowrap font-semibold">{formatReturnCurrency(row.value)}</span> },
  { key: "status", header: "Status", render: (row) => <StatusBadge tone={returnStatusTones[row.status]}>{row.status}</StatusBadge> },
];

export default function ReturnsView() {
  // Returns from the API (Module 14).
  const { returns, isFetching, error } = useReturnList();
  const [search, setSearch] = useState("");
  const [type, setType] = useState("All");
  const [status, setStatus] = useState("All");

  const query = search.trim().toLowerCase();
  const records = returns.filter(
    (record) =>
      (type === "All" || record.type === type) &&
      (status === "All" || record.status === status) &&
      (!query ||
        [record.returnNumber, record.reference, record.partyName, record.productName, record.batchNumber]
          .join(" ")
          .toLowerCase()
          .includes(query))
  );

  // A return with several products has several rows ("<id>#2"…) but counts once.
  const pendingCount = returns.filter((record) => record.status === "Pending" && !record.id.includes("#")).length;

  const emptyMessage = error ? getApiErrorMessage(error) : isFetching ? "Loading returns..." : "No returns found.";

  const filters = [
    { label: "Type", value: type, set: setType, options: returnKinds },
    { label: "Status", value: status, set: setStatus, options: returnStatuses },
  ];

  return (
    <div className="space-y-7">
      <PageHeader
        breadcrumbs={[
          { label: "Shop Management", href: "/dashboard" },
          { label: "Returns" },
        ]}
        eyebrow="Returns Management"
        icon={RotateCcw}
        title="Returns"
        description="Customer and supplier returns. Original sales and purchases are never deleted — approved returns create linked reverse entries."
        actions={
          <Link href="/dashboard/returns?view=new" className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#1E5A3B] px-5 text-sm font-semibold text-white transition hover:bg-[#174A31]">
            <Plus size={17} />
            New Return
          </Link>
        }
      />

      {pendingCount > 0 && (
        <div className="rounded-lg border border-[#F1D8A8] bg-[#FFF5E2] p-4 text-xs text-[#8B5E13]">
          {pendingCount} return(s) waiting for approval. Stock and money change only after an Owner or Manager approves them.
        </div>
      )}

      <section aria-label="Return filters" className="grid gap-4 rounded-xl border border-[#DCE4DC] bg-white p-5 sm:grid-cols-2 xl:grid-cols-4">
        <label className="sm:col-span-2">
          <span className="mb-2 block text-xs font-semibold text-[#657469]">Search</span>
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Return no., invoice, customer, product…" className={inputClass} />
        </label>

        {filters.map((filter) => (
          <label key={filter.label}>
            <span className="mb-2 block text-xs font-semibold text-[#657469]">{filter.label}</span>
            <select value={filter.value} onChange={(event) => filter.set(event.target.value)} className={inputClass}>
              <option value="All">All</option>
              {filter.options.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </label>
        ))}
      </section>

      <section aria-label="Returns list">
        <p className="mb-4 text-xs text-[#879288]">
          {records.length} of {returns.length} return records
        </p>

        {/* Mobile and tablet cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:hidden">
          {records.length === 0 && (
            <p className="rounded-xl border border-[#E0E4DD] bg-white p-8 text-center text-sm text-[#79877C] sm:col-span-2">{emptyMessage}</p>
          )}
          {records.map((record) => (
            <Link key={record.id} href={detailsHref(record)} className="rounded-2xl border border-[#E0E4DD] bg-white p-5 shadow-sm hover:border-[#BFD3C2]">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#287B4B]">{record.returnNumber} · {record.type}</p>
                  <h3 className="mt-2 text-sm font-bold text-[#233528]">{record.productName}</h3>
                  <p className="mt-1 text-xs text-[#879288]">{record.reference} · {record.partyName}</p>
                </div>
                <StatusBadge tone={returnStatusTones[record.status]}>{record.status}</StatusBadge>
              </div>
              <div className="mt-4 flex items-end justify-between border-t border-[#EDF0EB] pt-4">
                <p className="text-xs text-[#899589]">{record.quantity} unit(s) · {formatDate(record.createdAt)}</p>
                <p className="text-base font-bold text-[#1E5A3B]">{formatReturnCurrency(record.value)}</p>
              </div>
            </Link>
          ))}
        </div>

        <div className="hidden lg:block">
          <DataTable<ReturnRecord> rows={records} columns={columns} getRowKey={(record) => record.id} emptyMessage={emptyMessage} />
        </div>
      </section>
    </div>
  );
}