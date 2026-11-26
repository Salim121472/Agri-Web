"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Download,
  Printer,
  RotateCcw,
  ChartColumnIncreasing,
} from "lucide-react";

import PageHeader from "@/components/ui/PageHeader";
import DashboardCard from "@/components/dashboard/DashboardCard";
import DataTable, {
  type TableColumn,
} from "@/components/ui/DataTable";
import EmptyState from "@/components/ui/EmptyState";

import {
  buildDetailedReport,
  formatReportAmount,
  type ReportRow,
} from "@/data/reports/reportDetails";
import type { ReportType } from "@/data/reports/reports";
import { useReportSources } from "@/hooks/useReports";

type Props = {
  reportType: ReportType;
};

const inputClass =
  "h-11 w-full min-w-0 rounded-lg border border-[#DCE2D9] bg-white px-3 text-sm text-[#25382A] outline-none focus:border-[#287B4B] focus:ring-2 focus:ring-[#287B4B]/10 disabled:bg-[#F5F7F5] disabled:text-[#9AA69C]";

const moneyColumns: (keyof ReportRow)[] = ["amount", "cost", "expenses"];

function formatDate(date: string) {
  if (!date) return "—";
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}

function escapeCSV(value: string | number) {
  const text = String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export default function ReportDetailView({ reportType }: Props) {
  const sources = useReportSources();

  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");

  const invalidDateRange = Boolean(fromDate && toDate && fromDate > toDate);

  // Built from live records. Date filtering happens while building (see dateMode).
  const report = useMemo(
    () =>
      buildDetailedReport(reportType, sources, invalidDateRange ? { from: "", to: "" } : { from: fromDate, to: toDate }),
    [reportType, sources, fromDate, toDate, invalidDateRange]
  );

  const dateDisabled = report.dateMode === "none";

  const categories = useMemo(
    () => Array.from(new Set(report.rows.map((row) => row.category))).sort((a, b) => a.localeCompare(b)),
    [report]
  );

  const filteredRows = useMemo(() => {
    if (invalidDateRange) return [];

    const query = search.trim().toLowerCase();

    return report.rows.filter((row) => {
      const matchesCategory = category === "all" || row.category === category;

      const matchesSearch =
        !query ||
        [row.subject, row.reference, row.category, row.status ?? ""]
          .join(" ")
          .toLowerCase()
          .includes(query);

      return matchesCategory && matchesSearch;
    });
  }, [report, category, search, invalidDateRange]);

  const summary = report.summarize(filteredRows);

  const columns: TableColumn<ReportRow>[] = report.columns.map(
    (column) => ({
      key: column.key,
      header: column.label,
      render: (row) => {
        const value = row[column.key];

        if (value === undefined) return "—";
        if (column.key === "date") return <span className="whitespace-nowrap">{formatDate(String(value))}</span>;

        if (moneyColumns.includes(column.key)) {
          return (
            <span className={`whitespace-nowrap font-semibold ${Number(value) < 0 ? "text-[#BB3934]" : ""}`}>
              {formatReportAmount(Number(value))}
            </span>
          );
        }

        return (
          <span className="text-[#34483A]">
            {String(value)}
          </span>
        );
      },
    })
  );

  function resetFilters() {
    setFromDate("");
    setToDate("");
    setCategory("all");
    setSearch("");
  }

  function exportCSV() {
    if (filteredRows.length === 0) return;

    const headings = report.columns.map((column) => column.label);

    const records = filteredRows.map((row) =>
      report.columns.map((column) => {
        const value = row[column.key];

        // Spreadsheet-safe text and values.
        const stringValue = String(
          column.key === "date"
            ? formatDate(String(value))
            : value ?? ""
        );

        // Numbers (including negatives) stay numbers; text that could start a formula is escaped.
        const safeValue = typeof value !== "number" && /^[\s]*[=+\-@\t\r]/.test(stringValue)
          ? `'${stringValue}`
          : stringValue;

        return escapeCSV(safeValue);
      }).join(",")
    );

    const csv = [
      headings.map(escapeCSV).join(","),
      ...records,
    ].join("\r\n");

    const blob = new Blob(["﻿", csv], {
      type: "text/csv;charset=utf-8",
    });

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");

    anchor.href = url;
    anchor.download = `${reportType}-report${fromDate ? `-from-${fromDate}` : ""}${toDate ? `-to-${toDate}` : ""}.csv`;

    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    URL.revokeObjectURL(url);
  }

  const dateFields = [
    { label: "From Date", value: fromDate, set: setFromDate },
    { label: "To Date", value: toDate, set: setToDate },
  ];

  const dateHelp = {
    row: `Date filter uses: ${report.dateFieldLabel}.`,
    period: `Totals include only records whose ${report.dateFieldLabel.toLowerCase()} is in the selected period.`,
    none: "This report is a snapshot of today, so the date filter is not used.",
  }[report.dateMode];

  return (
    <div className="space-y-7">
      <PageHeader
        breadcrumbs={[
          { label: "Reports", href: "/dashboard/reports" },
          { label: report.title },
        ]}
        eyebrow="Business Reports"
        icon={ChartColumnIncreasing}
        title={report.title}
        description={report.description}
        actions={
          <Link
            href="/dashboard/reports"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-[#DCE2D9] bg-white px-5 text-sm font-semibold text-[#1E5A3B] hover:bg-[#EDF4EE]"
          >
            <ArrowLeft size={17} />
            Back to Reports
          </Link>
        }
      />

      {/* Filters */}
      <DashboardCard title="Report Filters">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {dateFields.map((field) => (
            <label key={field.label} className="space-y-2">
              <span className="block text-xs font-semibold text-[#657568]">
                {field.label}
              </span>
              <input
                type="date"
                value={field.value}
                disabled={dateDisabled}
                onChange={(e) => field.set(e.target.value)}
                className={inputClass}
              />
            </label>
          ))}

          <label className="space-y-2">
            <span className="block text-xs font-semibold text-[#657568]">
              {report.categoryLabel}
            </span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={inputClass}
            >
              <option value="all">All</option>
              {categories.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-2">
            <span className="block text-xs font-semibold text-[#657568]">
              Search
            </span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Customer, product, reference..."
              className={inputClass}
            />
          </label>
        </div>

        <p className="mt-3 text-xs text-[#78857B]">{dateHelp}</p>

        {invalidDateRange && (
          <p role="alert" className="mt-3 text-sm text-red-600">
            From Date cannot be later than To Date.
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-2 rounded-lg border border-[#DCE2D9] bg-white px-4 py-2.5 text-sm font-semibold text-[#1E5A3B] hover:bg-[#EDF4EE]"
          >
            <RotateCcw size={16} />
            Clear Filters
          </button>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={filteredRows.length === 0}
              onClick={exportCSV}
              className="inline-flex items-center gap-2 rounded-lg border border-[#1E5A3B] bg-white px-4 py-2.5 text-sm font-semibold text-[#1E5A3B] hover:bg-[#EDF4EE] disabled:opacity-40"
            >
              <Download size={16} />
              Export CSV
            </button>

            <button
              type="button"
              disabled={filteredRows.length === 0}
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1E5A3B] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#16482F] disabled:opacity-40"
            >
              <Printer size={16} />
              Print / PDF
            </button>
          </div>
        </div>
      </DashboardCard>

      {/* Report summary */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {summary.map((item) => (
          <DashboardCard key={item.label}>
            <p className="text-xs font-semibold text-[#718075]">
              {item.label}
            </p>
            <p className="mt-3 break-words text-xl font-bold text-[#192B20] sm:text-2xl">
              {item.value}
            </p>
          </DashboardCard>
        ))}
      </section>

      {/* Report table */}
      <section>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-[#1C2D22]">
            Report Details
          </h2>
          <p className="text-xs text-[#78857B]">
            {filteredRows.length} records
          </p>
        </div>

        {filteredRows.length === 0 ? (
          <EmptyState
            title="No report records found"
            description={report.rows.length === 0 && !fromDate && !toDate ? "There are no records for this report yet." : "No records match the selected filters."}
            primaryAction={
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-lg bg-[#1E5A3B] px-5 py-3 text-sm font-semibold text-white"
              >
                Clear Filters
              </button>
            }
          />
        ) : (
          <DataTable<ReportRow>
            rows={filteredRows}
            columns={columns}
            getRowKey={(row) => row.id}
          />
        )}
      </section>

      <p className="text-center text-xs text-[#919D92]">
        Agribusiness Reporting · Built from sales, returns, stock, purchases, credit and expense records
      </p>
    </div>
  );
}