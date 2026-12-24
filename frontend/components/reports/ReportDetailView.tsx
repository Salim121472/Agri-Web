"use client";

import { useEffect, useState } from "react";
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

import { reportDefinitions, type ReportType } from "@/data/reports/reports";
import { useReport } from "@/hooks/useReports";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { formatCurrency } from "@/lib/format";
import { useExportReportMutation } from "@/redux/services/reportsApi";
import type { ReportExportRequest, ReportRow } from "@/types/reports";

type Props = {
  reportType: ReportType;
};

const inputClass =
  "h-11 w-full min-w-0 rounded-lg border border-[#DCE2D9] bg-white px-3 text-sm text-[#25382A] outline-none focus:border-[#287B4B] focus:ring-2 focus:ring-[#287B4B]/10 disabled:bg-[#F5F7F5] disabled:text-[#9AA69C]";

/** The search is sent this long after the last key press, not on every letter. */
const SEARCH_DELAY_MS = 300;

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
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [exportError, setExportError] = useState("");
  const [exportReport, { isLoading: isExporting }] = useExportReportMutation();

  useEffect(() => {
    const timer = window.setTimeout(() => setAppliedSearch(search.trim()), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [search]);

  const invalidDateRange = Boolean(fromDate && toDate && fromDate > toDate);

  // The API filters the rows and calculates the summary cards (GET /api/reports/:type).
  const filters = {
    type: reportType,
    from: (!invalidDateRange && fromDate) || undefined,
    to: (!invalidDateRange && toDate) || undefined,
    category: category === "all" ? undefined : category,
    search: appliedSearch || undefined,
  };
  const { report, error } = useReport(filters);

  // Title and description before the report has arrived.
  const definition = reportDefinitions.find((item) => item.id === reportType);
  const title = report?.title ?? definition?.title ?? "Report";

  const dateDisabled = report?.dateMode === "none";
  const categories = report?.categories ?? [];
  const filteredRows = invalidDateRange || error ? [] : (report?.rows ?? []);
  const summary = error
    ? []
    : (report?.summary ?? []).map((item) => (invalidDateRange ? { ...item, value: "—" } : item));

  const columns: TableColumn<ReportRow>[] = (report?.columns ?? []).map(
    (column) => ({
      key: column.key,
      header: column.label,
      render: (row) => {
        const value = row[column.key];

        if (value === undefined) return "—";
        if (column.type === "date") return <span className="whitespace-nowrap">{formatDate(String(value))}</span>;

        if (column.type === "money") {
          return (
            <span className={`whitespace-nowrap font-semibold ${Number(value) < 0 ? "text-[#BB3934]" : ""}`}>
              {formatCurrency(Number(value))}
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
    setAppliedSearch("");
  }

  const fileName = `${reportType}-report${fromDate ? `-from-${fromDate}` : ""}${toDate ? `-to-${toDate}` : ""}`;

  /** GET /api/reports/:type/export: Excel is downloaded, the PDF opens in a new tab to print or save. */
  async function exportFile(format: ReportExportRequest["format"]) {
    setExportError("");
    // Opened before waiting for the API, otherwise the browser blocks it as a pop-up.
    const tab = format === "pdf" ? window.open("", "_blank") : null;

    try {
      const url = await exportReport({ ...filters, format }).unwrap();

      if (tab) {
        tab.location.href = url;
      } else {
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = `${fileName}.${format}`;
        anchor.click();
      }

      // Frees the memory once the browser has had time to open or save the file.
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (fileError) {
      tab?.close();
      setExportError(getApiErrorMessage(fileError));
    }
  }

  function exportCSV() {
    if (!report || filteredRows.length === 0) return;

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
    anchor.download = `${fileName}.csv`;

    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    URL.revokeObjectURL(url);
  }

  const dateFields = [
    { label: "From Date", value: fromDate, set: setFromDate },
    { label: "To Date", value: toDate, set: setToDate },
  ];

  const dateHelp = report
    ? {
        row: `Date filter uses: ${report.dateFieldLabel}.`,
        period: `Totals include only records whose ${report.dateFieldLabel.toLowerCase()} is in the selected period.`,
        none: "This report is a snapshot of today, so the date filter is not used.",
      }[report.dateMode]
    : "Loading report...";

  return (
    <div className="space-y-7">
      <PageHeader
        breadcrumbs={[
          { label: "Reports", href: "/dashboard/reports" },
          { label: title },
        ]}
        eyebrow="Business Reports"
        icon={ChartColumnIncreasing}
        title={title}
        description={report?.description ?? definition?.description ?? ""}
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
              {report?.categoryLabel ?? "Category"}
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

        {exportError && (
          <p role="alert" className="mt-3 text-sm text-red-600">
            {exportError}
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
              disabled={filteredRows.length === 0 || isExporting}
              onClick={() => exportFile("xlsx")}
              className="inline-flex items-center gap-2 rounded-lg border border-[#1E5A3B] bg-white px-4 py-2.5 text-sm font-semibold text-[#1E5A3B] hover:bg-[#EDF4EE] disabled:opacity-40"
            >
              <Download size={16} />
              Export Excel
            </button>

            <button
              type="button"
              disabled={filteredRows.length === 0 || isExporting}
              onClick={() => exportFile("pdf")}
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
            title={error ? "Report could not be loaded" : report ? "No report records found" : "Loading report..."}
            description={
              error
                ? getApiErrorMessage(error)
                : !report
                  ? "Calculating from your shop records."
                  : report.totalRows === 0 && !fromDate && !toDate
                    ? "There are no records for this report yet."
                    : "No records match the selected filters."
            }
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