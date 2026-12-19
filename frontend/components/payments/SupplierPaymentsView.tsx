"use client";

import {
  useMemo,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { Plus, X } from "lucide-react";

import { useSuppliers } from "@/hooks/useSuppliers";
import { useSupplierList } from "@/hooks/useSupplierList";
import { useSupplierPaymentList } from "@/hooks/useSupplierPaymentList";
import { useLocalStore } from "@/hooks/useLocalStore";
import { logAudit } from "@/data/audit-logs/auditLogs";
import { useAuthSession } from "@/hooks/useAuthSession";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { useCreateSupplierPaymentMutation } from "@/redux/services/paymentsApi";

import {
  supplierPaymentStore,
  formatPaymentCurrency,
  formatPaymentDate,
  type SupplierPayment,
  type SupplierPaymentMethod,
} from "@/data/payments/supplierPayments";

const inputClass =
  "h-10 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 text-sm outline-none focus:border-[#1E5A3B] focus:ring-2 focus:ring-[#1E5A3B]/10";

export default function SupplierPaymentsView() {
  // Payments recorded here lower the supplier payable everywhere (Suppliers, Purchases).
  // Database suppliers: saved with POST /api/supplier-payments (Module 13). Demo suppliers: browser, as before.
  const newPayments = useLocalStore(supplierPaymentStore);
  const { payments: allPayments } = useSupplierPaymentList();
  const { apiIds: supplierApiIds } = useSupplierList();
  const [createOnApi, { isLoading: isSaving }] = useCreateSupplierPaymentMutation();
  const { session } = useAuthSession();
  const suppliers = useSuppliers();
  const ready = true;
  const [showForm, setShowForm] = useState(false);

  const [supplierId, setSupplierId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] =
    useState<SupplierPaymentMethod>("Bank Transfer");

  const [date, setDate] = useState("");
  const [reference, setReference] = useState("");
  const [invoiceReference, setInvoiceReference] =
    useState("");
  const [notes, setNotes] = useState("");

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");


  // Live payable: opening balance + unpaid received purchases − payments recorded here.
  const supplierBalances = useMemo(
    () =>
      suppliers.map((supplier) => ({
        ...supplier,
        currentBalance: supplier.payable,
      })),
    [suppliers]
  );

  const totalPayables = supplierBalances.reduce(
    (sum, supplier) => sum + supplier.currentBalance,
    0
  );

  const selectedSupplier = supplierBalances.find(
    (supplier) => supplier.id === supplierId
  );

  const payments = useMemo(() => {
    return [...allPayments].sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        b.reference.localeCompare(a.reference)
    );
  }, [allPayments]);

  async function handlePayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!selectedSupplier) {
      setError("Please select a valid supplier.");
      return;
    }

    const paymentAmount = Number(amount);

    if (
      !Number.isFinite(paymentAmount) ||
      paymentAmount <= 0
    ) {
      setError("Please enter a valid payment amount.");
      return;
    }

    if (
      Math.round(paymentAmount * 100) >
      Math.round(selectedSupplier.currentBalance * 100)
    ) {
      setError(
        "Payment cannot exceed the supplier's outstanding balance."
      );
      return;
    }

    const cleanReference = reference.trim();

    if (!cleanReference || !date) {
      setError("Payment date and reference are required.");
      return;
    }

    if (
      payments.some(
        (payment) =>
          payment.reference.toLowerCase() ===
          cleanReference.toLowerCase()
      )
    ) {
      setError("This payment reference already exists.");
      return;
    }

    // Database supplier: the API checks the balance, the invoice and the reference again.
    if (supplierApiIds.has(selectedSupplier.id)) {
      try {
        const saved = await createOnApi({
          supplierId: selectedSupplier.id,
          amount: paymentAmount,
          method,
          date,
          reference: cleanReference,
          invoiceReference: invoiceReference.trim() || undefined,
          notes: notes.trim() || undefined,
        }).unwrap();

        logAudit(session?.name ?? "Unknown", "Supplier payment recorded", `${saved.reference}: ${formatPaymentCurrency(saved.amount)} to ${selectedSupplier.name} (${saved.method})`);
        setShowForm(false);
        setSupplierId("");
        setAmount("");
        setReference("");
        setInvoiceReference("");
        setDate("");
        setNotes("");
        setMethod("Bank Transfer");
        setMessage(`Payment ${saved.reference} recorded. ${selectedSupplier.name} now owes ${formatPaymentCurrency(saved.balanceAfter)}.`);
      } catch (paymentError) {
        setError(getApiErrorMessage(paymentError));
      }
      return;
    }

    const payment: SupplierPayment = {
      id: crypto.randomUUID(),
      supplierId: selectedSupplier.id,
      date,
      reference: cleanReference,
      invoiceReference:
        invoiceReference.trim() || undefined,
      method,
      amount: paymentAmount,
      balanceAfter: Number(
        (
          selectedSupplier.currentBalance - paymentAmount
        ).toFixed(2)
      ),
      notes: notes.trim() || undefined,
    };

    const updated = [...newPayments, payment];

    try {
      supplierPaymentStore.save(updated);
      setShowForm(false);
      setSupplierId("");
      setAmount("");
      setReference("");
      setInvoiceReference("");
      setDate("");
      setNotes("");
      setMethod("Bank Transfer");

      setMessage(
        "Demo payment recorded. No bank transfer or database update was made."
      );
    } catch {
      setError("Unable to save payment in this browser session.");
    }
  }

  return (
    <div className="w-full space-y-7">
      {/* Heading */}
      <div>
        <h1 className="text-[26px] font-semibold tracking-tight text-[#192B20]">
          Supplier payments
        </h1>

        <p className="mt-1 text-[12px] text-[#718075]">
          Record supplier payments without changing historical
          purchase invoices.
        </p>
      </div>

      {/* Payables summary */}
      <section className="flex flex-col gap-5 rounded-xl bg-[#E8F3EA] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-x-12 gap-y-2">
          <span className="text-[13px] font-semibold text-[#1E5A3B]">
            Total supplier payables
          </span>

          <span className="text-[25px] font-bold text-[#192B20]">
            {formatPaymentCurrency(totalPayables)}
          </span>
        </div>

        <button
          type="button"
          disabled={!ready}
          onClick={() => {
            setShowForm((previous) => !previous);
            setError("");
            setMessage("");
          }}
          className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#1E5A3B] bg-white px-4 text-sm font-semibold text-[#1E5A3B] hover:bg-[#1E5A3B] hover:text-white cursor-pointer"
        >
          <Plus size={15} />
          Record payment
        </button>
      </section>

      {message && (
        <p
          role="status"
          className="rounded-lg bg-[#E8F3EA] p-3 text-sm text-[#1E5A3B]"
        >
          {message}
        </p>
      )}

      {/* Record payment form */}
      {showForm && (
        <section className="rounded-xl border border-[#DCE4DC] bg-white p-5">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-[#192B20]">
                Record supplier payment
              </h2>

              <p className="mt-1 text-xs text-[#718075]">
                Enter payment details and select the supplier.
              </p>
            </div>

            <button
              type="button"
              aria-label="Close payment form"
              onClick={() => setShowForm(false)}
              className="rounded-lg p-2 hover:bg-[#F4F7F4]"
            >
              <X size={19} />
            </button>
          </div>

          <form onSubmit={handlePayment}>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-2 text-xs font-medium">
                <span>Supplier *</span>

                <select
                  required
                  value={supplierId}
                  onChange={(event) =>
                    setSupplierId(event.target.value)
                  }
                  className={inputClass}
                >
                  <option value="">Select supplier</option>

                  {supplierBalances.map((supplier) => (
                    <option
                      key={supplier.id}
                      value={supplier.id}
                      disabled={supplier.currentBalance <= 0}
                    >
                      {supplier.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-2 text-xs font-medium">
                <span>Payment amount (Rs.) *</span>

                <input
                  required
                  type="number"
                  min="0.01"
                  max={
                    selectedSupplier?.currentBalance ??
                    undefined
                  }
                  step="0.01"
                  value={amount}
                  onChange={(event) =>
                    setAmount(event.target.value)
                  }
                  className={inputClass}
                  placeholder="Enter amount"
                />
              </label>

              <label className="space-y-2 text-xs font-medium">
                <span>Payment date *</span>

                <input
                  required
                  type="date"
                  value={date}
                  onChange={(event) =>
                    setDate(event.target.value)
                  }
                  className={inputClass}
                />
              </label>

              <label className="space-y-2 text-xs font-medium">
                <span>Payment method *</span>

                <select
                  value={method}
                  onChange={(event) =>
                    setMethod(
                      event.target.value as SupplierPaymentMethod
                    )
                  }
                  className={inputClass}
                >
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                </select>
              </label>

              <label className="space-y-2 text-xs font-medium">
                <span>Payment reference *</span>

                <input
                  required
                  value={reference}
                  onChange={(event) =>
                    setReference(event.target.value)
                  }
                  className={inputClass}
                  placeholder="e.g. PAY-S-0092"
                />
              </label>

              <label className="space-y-2 text-xs font-medium">
                <span>Purchase invoice reference (optional)</span>

                <input
                  value={invoiceReference}
                  onChange={(event) =>
                    setInvoiceReference(event.target.value)
                  }
                  className={inputClass}
                  placeholder="e.g. PUR-000241"
                />
              </label>
            </div>

            <label className="mt-4 block space-y-2 text-xs font-medium">
              <span>Notes (optional)</span>

              <textarea
                value={notes}
                onChange={(event) =>
                  setNotes(event.target.value)
                }
                rows={3}
                className="w-full rounded-lg border border-[#DCE4DC] p-3 text-sm outline-none focus:border-[#1E5A3B]"
                placeholder="Additional payment information"
              />
            </label>

            {selectedSupplier && (
              <div className="mt-5 rounded-lg bg-[#F5F8F5] p-4 text-sm">
                <div className="flex justify-between gap-3">
                  <span className="text-[#718075]">
                    Outstanding balance
                  </span>
                  <strong>
                    {formatPaymentCurrency(
                      selectedSupplier.currentBalance
                    )}
                  </strong>
                </div>
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="mt-4 text-sm text-red-600"
              >
                {error}
              </p>
            )}

            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={isSaving}
                className="rounded-lg bg-[#1E5A3B] px-6 py-3 text-xs font-semibold text-white hover:bg-[#17482F]"
              >
                Save payment
              </button>

              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-lg border border-[#DCE4DC] px-6 py-3 text-xs font-semibold"
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Payment history */}
      <section className="overflow-hidden rounded-xl border border-[#DCE4DC] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] border-collapse text-left">
            <thead className="bg-[#F5F7F5]">
              <tr>
                {[
                  "Date",
                  "Supplier",
                  "Reference",
                  "Method",
                  "Paid",
                  "Balance",
                ].map((heading) => (
                  <th
                    key={heading}
                    scope="col"
                    className="px-4 py-4 text-[12px] font-semibold text-[#68776C]"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {payments.map((payment) => {
                const supplier = suppliers.find(
                  (item) =>
                    item.id === payment.supplierId
                );

                return (
                  <tr
                    key={payment.id}
                    className="h-[115px] border-t border-[#EEF1ED]"
                  >
                    <td className="whitespace-nowrap px-4 py-5 text-xs text-[#243429]">
                      {formatPaymentDate(payment.date)}
                    </td>

                    <td className="px-4 py-5 text-xs text-[#243429]">
                      {supplier?.name ?? "Unknown supplier"}
                    </td>

                    <td className="px-4 py-5 text-xs text-[#243429]">
                      <div>{payment.reference}</div>

                      {payment.invoiceReference && (
                        <div className="mt-1 text-[11px] text-[#718075]">
                          {payment.invoiceReference}
                        </div>
                      )}

                      {payment.reversed && (
                        <div className="mt-1 text-[11px] font-semibold text-[#A34E45]">
                          Reversed — not counted
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-5 text-xs text-[#243429]">
                      {payment.method}
                    </td>

                    <td className="whitespace-nowrap px-4 py-5 text-xs font-medium text-[#243429]">
                      {formatPaymentCurrency(payment.amount)}
                    </td>

                    <td className="whitespace-nowrap px-4 py-5 text-xs text-[#243429]">
                      {formatPaymentCurrency(
                        payment.balanceAfter
                      )}
                    </td>
                  </tr>
                );
              })}

              {payments.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="py-12 text-center text-sm text-[#718075]"
                  >
                    No supplier payments found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#718075]">
          Balances are calculated from purchases and payments.
          Payments to database suppliers are saved to the backend.
        </p>

        <Link
          href="/dashboard/suppliers"
          className="text-xs font-semibold text-[#1E5A3B] hover:underline"
        >
          View suppliers →
        </Link>
      </div>
    </div>
  );
}