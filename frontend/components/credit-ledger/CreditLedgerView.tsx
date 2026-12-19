"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { BookOpen, Printer } from "lucide-react";

import PageHeader from "@/components/ui/PageHeader";
import {
  getCustomerStatement,
  recordCustomerPayment,
  formatLedgerCurrency,
  formatLedgerAmount,
  type MoneyMethod,
} from "@/data/credit-ledger/creditLedger";
import { logAudit } from "@/data/audit-logs/auditLogs";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { useBusinessSettings } from "@/hooks/useBusinessSettings";
import { formatDate } from "@/lib/format";
import { useCustomers } from "@/hooks/useBusinessData";
import { useSaleList } from "@/hooks/useSaleList";
import { useCreditEntries } from "@/hooks/useCreditEntries";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useCustomerList } from "@/hooks/useCustomerList";
import {
  useAddOpeningBalanceMutation,
  useGetCreditStatementQuery,
  useRecordCustomerPaymentMutation,
  useReverseCreditEntryMutation,
} from "@/redux/services/creditLedgerApi";

const inputClass =
  "h-10 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 text-sm outline-none focus:border-[#1E5A3B]";

export default function CreditLedgerView({ customerId }: { customerId?: string }) {
  const customers = useCustomers();
  // Ledger from the API (Module 12) + browser ledger of demo customers, and every sale for the receipt links.
  const entries = useCreditEntries();
  const { apiIds } = useCustomerList();
  const [recordOnApi, { isLoading: isSaving }] = useRecordCustomerPaymentMutation();
  const [addOpeningOnApi, { isLoading: isAddingOpening }] = useAddOpeningBalanceMutation();
  const [reverseOnApi, { isLoading: isReversing }] = useReverseCreditEntryMutation();
  const { sales } = useSaleList();
  // Invoice number → sale, so each credit sale opens its own receipt.
  const saleIds = new Map(sales.map((sale) => [sale.invoiceNumber, sale.id]));
  const settings = useBusinessSettings();
  const { session, can } = useAuthSession();

  const [selectedId, setSelectedId] = useState(customerId ?? "");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<MoneyMethod>("Cash");
  const [invoice, setInvoice] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Opening balance (old register) and reversing a wrong entry — database customers only.
  const [openingAmount, setOpeningAmount] = useState("");
  const [openingDate, setOpeningDate] = useState("");
  const [openingNote, setOpeningNote] = useState("");
  const [openingError, setOpeningError] = useState("");
  const [reverseId, setReverseId] = useState("");
  const [reverseReason, setReverseReason] = useState("");
  const [reverseError, setReverseError] = useState("");

  const withCredit = customers
    .filter((customer) => customer.outstanding !== 0 || entries.some((entry) => entry.customerId === customer.id))
    .sort((a, b) => b.outstanding - a.outstanding);
  const totalReceivable = customers.reduce((total, customer) => total + Math.max(0, customer.outstanding), 0);

  const customer = customers.find((item) => item.id === selectedId);
  const isApiCustomer = Boolean(customer && apiIds.has(customer.id));
  const statement = customer ? getCustomerStatement(customer.id, entries) : [];

  // Database customers: only credit sales that still have an unpaid part (from the API).
  const { data: apiStatement } = useGetCreditStatementQuery(selectedId, {
    skip: !isApiCustomer || !can("credit.view"),
  });
  const creditInvoices = isApiCustomer
    ? (apiStatement?.openInvoices ?? []).map((invoice) => invoice.invoiceNumber)
    : statement.filter((row) => row.type === "Credit sale").map((row) => row.reference);

  // Opening balances and reversals need "payments.view" (Owner, Manager, Accountant).
  const canManage = isApiCustomer && can("payments.view");
  const hasOpeningBalance = statement.some((row) => row.type === "Opening balance" && !row.reversed);
  const reverseRow = statement.find((row) => row.entryId && row.entryId === reverseId);

  function selectCustomer(id: string) {
    setSelectedId(id);
    setError("");
    setMessage("");
    setOpeningError("");
    setReverseId("");
    setReverseReason("");
    setReverseError("");
  }

  /** POST /api/credit-ledger/opening-balances — what the customer owed before this system. */
  async function handleOpeningBalance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOpeningError("");
    setMessage("");

    try {
      const saved = await addOpeningOnApi({
        customerId: selectedId,
        amount: Number(openingAmount),
        date: openingDate || undefined,
        note: openingNote.trim() || undefined,
      }).unwrap();

      logAudit(session?.name ?? "Unknown", "Opening balance added", `${saved.reference}: Rs. ${Number(openingAmount).toLocaleString("en-PK")} for ${customer?.name ?? "customer"}`);
      // The form hides once the customer has an opening balance, so the message shows under the payment form.
      setMessage(`Opening balance ${saved.reference} added.`);
      setOpeningAmount("");
      setOpeningDate("");
      setOpeningNote("");
    } catch (openingFailure) {
      setOpeningError(getApiErrorMessage(openingFailure));
    }
  }

  /** POST /api/credit-ledger/entries/:id/reverse — undo a wrong payment or opening balance. Nothing is deleted. */
  async function handleReverse() {
    setReverseError("");
    if (reverseReason.trim().length < 5) return setReverseError("Please enter a clear reason.");

    try {
      const reversed = await reverseOnApi({ id: reverseId, reason: reverseReason.trim() }).unwrap();
      logAudit(session?.name ?? "Unknown", `${reversed.type} reversed`, `${reversed.reference}: ${reverseReason.trim()}`);
      setReverseId("");
      setReverseReason("");
      setMessage(`${reversed.reference} was reversed.`);
    } catch (reverseFailure) {
      setReverseError(getApiErrorMessage(reverseFailure));
    }
  }

  async function handlePayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    // Database customer: POST /api/credit-ledger/payments (the API checks the balance and gives the PAY- number).
    if (isApiCustomer) {
      try {
        const saved = await recordOnApi({
          customerId: selectedId,
          amount: Number(amount),
          method,
          invoiceNumber: invoice || undefined,
          note: note.trim() || undefined,
        }).unwrap();

        logAudit(session?.name ?? "Unknown", "Customer payment received", `${saved.reference}: Rs. ${Number(amount).toLocaleString("en-PK")} (${method})`);
        setMessage(`Payment ${saved.reference} recorded.`);
        setAmount("");
        setInvoice("");
        setNote("");
      } catch (paymentError) {
        setError(getApiErrorMessage(paymentError));
      }
      return;
    }

    // Demo customer: saved in the browser as before.
    const result = recordCustomerPayment({
      customerId: selectedId,
      amount: Number(amount),
      method,
      invoiceNumber: invoice,
      note,
      recordedBy: session?.name ?? "Unknown",
    }, entries);

    if ("error" in result) return setError(result.error);

    setMessage(`Payment ${result.reference} recorded.`);
    setAmount("");
    setInvoice("");
    setNote("");
  }

  return (
    <div className="space-y-7">
      <div className="no-print">
        <PageHeader
          breadcrumbs={[
            { label: "Customers", href: "/dashboard/customers" },
            { label: "Credit Ledger" },
          ]}
          eyebrow="Customer Credit / Udhaar"
          icon={BookOpen}
          title="Credit ledger"
          description="Balances are the sum of credit sales and payments — never edited by hand."
        />
      </div>

      <div className="no-print grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: "Total receivable", value: formatLedgerCurrency(totalReceivable) },
          { label: "Customers owing", value: String(customers.filter((item) => item.outstanding > 0).length) },
          { label: "Over credit limit", value: String(customers.filter((item) => item.outstanding > item.creditLimit).length) },
        ].map((card) => (
          <section key={card.label} className="rounded-xl border border-[#DCE4DC] bg-white p-5">
            <p className="text-xs font-semibold text-[#718075]">{card.label}</p>
            <p className="mt-2 text-2xl font-bold text-[#192B20]">{card.value}</p>
          </section>
        ))}
      </div>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
        {/* Customers with balances */}
        <section className="no-print overflow-hidden rounded-xl border border-[#DCE4DC] bg-white">
          <h2 className="border-b border-[#EDF0EC] p-4 text-sm font-semibold">Customers</h2>
          <ul>
            {withCredit.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => selectCustomer(item.id)}
                  className={`flex w-full items-center justify-between gap-3 border-b border-[#F0F2EF] px-4 py-3 text-left text-sm ${selectedId === item.id ? "bg-[#E8F3EA]" : "hover:bg-[#F7F9F7]"}`}
                >
                  <span>
                    <span className="block font-semibold">{item.name}</span>
                    <span className="text-xs text-[#718075]">
                      Limit {formatLedgerCurrency(item.creditLimit)}
                      {item.nextDueDate && ` · due ${formatDate(item.nextDueDate)}`}
                    </span>
                  </span>
                  <span className={`font-bold ${item.outstanding > 0 ? "text-[#A56811]" : "text-[#287B4B]"}`}>
                    {formatLedgerCurrency(item.outstanding)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* Statement */}
        {customer ? (
          <div className="space-y-5">
            <section className="print-area rounded-xl border border-[#DCE4DC] bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-[#718075]">{settings.shopName} · Customer statement</p>
                  <h2 className="text-lg font-bold">{customer.name}</h2>
                  <p className="text-xs text-[#718075]">{customer.phone} · {customer.area} · printed {formatDate(new Date().toISOString())}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-[#718075]">Outstanding</p>
                  <p className="text-2xl font-bold text-[#A56811]">{formatLedgerCurrency(customer.outstanding)}</p>
                  <button type="button" onClick={() => window.print()} className="no-print mt-2 inline-flex h-9 items-center gap-2 rounded-lg border border-[#1E5A3B] px-3 text-xs font-semibold text-[#1E5A3B]">
                    <Printer size={14} /> Print statement
                  </button>
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[620px] text-left text-sm">
                  <thead className="bg-[#F5F7F5]">
                    <tr>
                      {["Date", "Reference", "Type", "Details", "Amount", "Balance"].map((heading) => (
                        <th key={heading} className="px-3 py-2 text-xs font-semibold text-[#68776C]">{heading}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {statement.map((row) => (
                      <tr key={row.id} className="border-t border-[#EEF1ED]">
                        <td className="px-3 py-2 whitespace-nowrap">{formatDate(row.date)}</td>
                        <td className="px-3 py-2">
                          {saleIds.has(row.reference) ? (
                            <Link href={`/dashboard/pos?view=sales&id=${encodeURIComponent(saleIds.get(row.reference) ?? "")}`} className="font-semibold text-[#1E5A3B] hover:underline">
                              {row.reference}
                            </Link>
                          ) : (
                            row.reference
                          )}
                        </td>
                        <td className="px-3 py-2">{row.type}</td>
                        <td className="px-3 py-2 text-xs text-[#58695D]">
                          {[row.method, row.invoiceNumber && row.type === "Payment" ? `for ${row.invoiceNumber}` : "", row.dueDate ? `due ${formatDate(row.dueDate)}` : "", row.note].filter(Boolean).join(" · ")}
                          {canManage && row.entryId && !row.reversed && (
                            <button
                              type="button"
                              onClick={() => {
                                setReverseId(row.entryId ?? "");
                                setReverseReason("");
                                setReverseError("");
                              }}
                              className="no-print ml-2 font-semibold text-[#A34E45] hover:underline"
                            >
                              Reverse
                            </button>
                          )}
                        </td>
                        <td className={`px-3 py-2 font-semibold ${row.amount < 0 ? "text-[#287B4B]" : ""}`}>{formatLedgerAmount(row.amount)}</td>
                        <td className="px-3 py-2 font-bold">{formatLedgerCurrency(row.balance)}</td>
                      </tr>
                    ))}
                    {statement.length === 0 && (
                      <tr><td colSpan={6} className="py-8 text-center text-[#718075]">No credit history.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {reverseRow && (
              <section className="no-print space-y-3 rounded-xl border border-[#E7C2BD] bg-white p-4">
                <p className="text-sm font-semibold text-[#A34E45]">
                  Reverse {reverseRow.type.toLowerCase()} {reverseRow.reference} ({formatLedgerCurrency(reverseRow.amount)})
                </p>
                <p className="text-xs text-[#718075]">
                  The entry is kept for records and a reversal line is added, so the balance goes back. Use this only for a mistake.
                </p>
                <textarea rows={2} value={reverseReason} onChange={(e) => setReverseReason(e.target.value)} placeholder="Reason (required)" className="w-full rounded-lg border border-[#DCE4DC] p-2 text-sm" />
                {reverseError && <p role="alert" className="text-xs text-red-600">{reverseError}</p>}
                <div className="flex gap-2">
                  <button type="button" disabled={isReversing} onClick={handleReverse} className="h-10 rounded-lg bg-[#A34E45] px-4 text-xs font-semibold text-white">
                    Reverse entry
                  </button>
                  <button type="button" onClick={() => setReverseId("")} className="h-10 rounded-lg border border-[#DCE4DC] bg-white px-4 text-xs font-semibold text-[#26392B]">
                    Keep it
                  </button>
                </div>
              </section>
            )}

            <form onSubmit={handlePayment} className="no-print space-y-3 rounded-xl border border-[#DCE4DC] bg-white p-5">
              <h3 className="text-sm font-semibold">Record payment from {customer.name}</h3>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                <label className="space-y-1 text-xs font-semibold">
                  <span className="block">Amount (Rs.) *</span>
                  <input type="number" min={1} step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} />
                </label>
                <label className="space-y-1 text-xs font-semibold">
                  <span className="block">Method *</span>
                  <select value={method} onChange={(e) => setMethod(e.target.value as MoneyMethod)} className={inputClass}>
                    <option value="Cash">Cash</option>
                    <option value="Bank">Bank transfer</option>
                    <option value="Card">Card</option>
                  </select>
                </label>
                <label className="space-y-1 text-xs font-semibold">
                  <span className="block">For invoice (optional)</span>
                  <select value={invoice} onChange={(e) => setInvoice(e.target.value)} className={inputClass}>
                    <option value="">General payment</option>
                    {creditInvoices.map((ref) => <option key={ref} value={ref}>{ref}</option>)}
                  </select>
                </label>
                <label className="space-y-1 text-xs font-semibold">
                  <span className="block">Note</span>
                  <input value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} />
                </label>
              </div>
              {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
              {message && <p role="status" className="text-sm text-[#1E5A3B]">{message}</p>}
              <button type="submit" disabled={isSaving} className="h-10 rounded-lg bg-[#1E5A3B] px-5 text-xs font-semibold text-white">Save payment</button>
            </form>

            {canManage && !hasOpeningBalance && (
              <form onSubmit={handleOpeningBalance} className="no-print space-y-3 rounded-xl border border-[#DCE4DC] bg-white p-5">
                <h3 className="text-sm font-semibold">Opening balance for {customer.name}</h3>
                <p className="text-xs text-[#718075]">What this customer already owed before using this system (old register). Only one per customer.</p>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <label className="space-y-1 text-xs font-semibold">
                    <span className="block">Amount (Rs.) *</span>
                    <input type="number" min={1} step="0.01" required value={openingAmount} onChange={(e) => setOpeningAmount(e.target.value)} className={inputClass} />
                  </label>
                  <label className="space-y-1 text-xs font-semibold">
                    <span className="block">Date (optional)</span>
                    <input type="date" value={openingDate} onChange={(e) => setOpeningDate(e.target.value)} className={inputClass} />
                  </label>
                  <label className="space-y-1 text-xs font-semibold">
                    <span className="block">Note</span>
                    <input value={openingNote} onChange={(e) => setOpeningNote(e.target.value)} placeholder="Balance carried from old register" className={inputClass} />
                  </label>
                </div>
                {openingError && <p role="alert" className="text-sm text-red-600">{openingError}</p>}
                <button type="submit" disabled={isAddingOpening} className="h-10 rounded-lg bg-[#1E5A3B] px-5 text-xs font-semibold text-white">Save opening balance</button>
              </form>
            )}
          </div>
        ) : (
          <section className="rounded-xl border border-dashed border-[#CBD5C8] bg-white p-10 text-center text-sm text-[#718075]">
            Select a customer to see their statement and record a payment.
          </section>
        )}
      </div>
    </div>
  );
}