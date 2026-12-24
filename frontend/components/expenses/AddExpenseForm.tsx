"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Receipt } from "lucide-react";

import PageHeader from "@/components/ui/PageHeader";
import {
  expenseCategories,
  type ExpenseCategory,
  type ExpensePaymentMethod,
} from "@/data/expenses/expenses";
import { acceptedTypes, checkFile, MAX_FILE_MB } from "@/data/files/files";
import { todayISO } from "@/data/inventory/ledger";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { useCreateExpenseMutation } from "@/redux/services/expensesApi";
import { useUploadFileMutation } from "@/redux/services/filesApi";

const inputClass =
  "h-11 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 text-sm outline-none focus:border-[#1E5A3B]";

export default function AddExpenseForm() {
  const router = useRouter();
  const [createExpense, { isLoading: isCreating }] = useCreateExpenseMutation();
  const [uploadFile, { isLoading: isUploading }] = useUploadFileMutation();
  const isSaving = isCreating || isUploading;

  const [date, setDate] = useState(todayISO());
  const [category, setCategory] = useState<ExpenseCategory>("Transport");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [paidVia, setPaidVia] = useState<ExpensePaymentMethod>("Cash");
  const [notes, setNotes] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  /** Path of the uploaded receipt, so trying again after an error does not upload it twice. */
  const [receiptUrl, setReceiptUrl] = useState("");
  const [error, setError] = useState("");

  /** POST /api/expenses: the API gives the reference and saves the signed-in user as "recorded by". */
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;
    setError("");

    const value = Number(amount);
    if (!date || date > todayISO()) return setError("Enter a date that is not in the future.");
    if (description.trim().length < 3) return setError("Please describe the expense.");
    if (!Number.isFinite(value) || value <= 0) return setError("Enter an amount greater than zero.");

    const fileError = receipt && checkFile(receipt, "expenses");
    if (fileError) return setError(fileError);

    try {
      // The receipt is uploaded first; the expense is then saved with its path.
      let uploadedUrl = receiptUrl;
      if (receipt && !uploadedUrl) {
        uploadedUrl = (await uploadFile({ area: "expenses", file: receipt }).unwrap()).url;
        setReceiptUrl(uploadedUrl);
      }

      await createExpense({
        date,
        category,
        description: description.trim(),
        amount: value,
        paidVia,
        notes: notes.trim() || undefined,
        receiptName: receipt?.name,
        receiptUrl: uploadedUrl || undefined,
      }).unwrap();
    } catch (saveError) {
      setError(getApiErrorMessage(saveError));
      return;
    }

    router.push("/dashboard/expenses");
  }

  return (
    <div className="w-full space-y-7">
      <PageHeader
        breadcrumbs={[
          { label: "Expenses", href: "/dashboard/expenses" },
          { label: "Add Expense" },
        ]}
        eyebrow="Expenses"
        icon={Receipt}
        title="Add expense"
        description="Cash expenses reduce the expected cash in the till for that day."
      />

      <form onSubmit={handleSubmit} className="space-y-5 rounded-xl border border-[#DCE4DC] bg-white p-5 sm:p-7">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <label className="space-y-2 text-xs font-semibold text-[#667368]">
            <span className="block">Date *</span>
            <input type="date" required max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
          </label>
          <label className="space-y-2 text-xs font-semibold text-[#667368]">
            <span className="block">Category *</span>
            <select value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)} className={inputClass}>
              {expenseCategories.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label className="space-y-2 text-xs font-semibold text-[#667368]">
            <span className="block">Description *</span>
            <input required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Delivery fuel" className={inputClass} />
          </label>
          <label className="space-y-2 text-xs font-semibold text-[#667368]">
            <span className="block">Amount (Rs.) *</span>
            <input type="number" required min={1} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} />
          </label>
          <label className="space-y-2 text-xs font-semibold text-[#667368]">
            <span className="block">Paid via *</span>
            <select value={paidVia} onChange={(e) => setPaidVia(e.target.value as ExpensePaymentMethod)} className={inputClass}>
              <option value="Cash">Cash</option>
              <option value="Bank">Bank transfer</option>
              <option value="Card">Card</option>
            </select>
          </label>
          <label className="space-y-2 text-xs font-semibold text-[#667368]">
            <span className="block">Receipt (optional)</span>
            <input
              type="file"
              accept={acceptedTypes.expenses.join(",")}
              onChange={(e) => {
                setReceipt(e.target.files?.[0] ?? null);
                setReceiptUrl("");
              }}
              className="block w-full text-xs"
            />
            <span className="block font-normal text-[#718075]">JPG, PNG, WEBP or PDF, up to {MAX_FILE_MB} MB.</span>
          </label>
          <label className="space-y-2 text-xs font-semibold text-[#667368] md:col-span-2">
            <span className="block">Notes</span>
            <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-lg border border-[#DCE4DC] p-3 text-sm outline-none focus:border-[#1E5A3B]" />
          </label>
        </div>

        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

        <div className="flex flex-wrap justify-end gap-3 border-t border-[#E7EAE5] pt-5">
          <Link href="/dashboard/expenses" className="inline-flex h-11 items-center rounded-lg border border-[#DCE2D9] px-6 text-sm font-semibold">Cancel</Link>
          <button type="submit" disabled={isSaving} className="h-11 rounded-lg bg-[#1E5A3B] px-6 text-sm font-semibold text-white">Save expense</button>
        </div>
      </form>
    </div>
  );
}