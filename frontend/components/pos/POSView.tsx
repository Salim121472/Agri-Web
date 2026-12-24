"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus, ScanBarcode, Search, ShoppingCart, Trash2 } from "lucide-react";

import {
  salePaymentMethods,
  formatSaleCurrency,
  type SalePaymentMethod,
} from "@/data/sales/sales";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { useProducts } from "@/hooks/useProducts";
import { useCustomerList } from "@/hooks/useCustomerList";
import { useCreateSaleMutation } from "@/redux/services/salesApi";

type CartLine = { productId: string; quantity: number };

const inputClass =
  "h-10 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 text-sm outline-none focus:border-[#1E5A3B] focus:ring-2 focus:ring-[#1E5A3B]/10";

export default function POSView() {
  const router = useRouter();
  const products = useProducts().filter((product) => product.isActive);
  const customers = useCustomerList().customers.filter((customer) => customer.status === "Active");
  const [createSale, { isLoading: isSaving }] = useCreateSaleMutation();

  const [search, setSearch] = useState("");
  const [scan, setScan] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [method, setMethod] = useState<SalePaymentMethod>("Cash");
  const [discount, setDiscount] = useState("0");
  const [paidNow, setPaidNow] = useState("0");
  const [dueDate, setDueDate] = useState("");
  const [error, setError] = useState("");

  const customer = customers.find((item) => item.id === customerId) ?? null;
  const results = products
    .filter((product) =>
      `${product.name} ${product.sku} ${product.barcode} ${product.activeIngredient}`
        .toLowerCase()
        .includes(search.trim().toLowerCase())
    )
    .slice(0, 12);

  const lines = cart
    .map((line) => ({ ...line, product: products.find((product) => product.id === line.productId) }))
    .filter((line): line is CartLine & { product: (typeof products)[number] } => Boolean(line.product));

  const subtotal = lines.reduce((total, line) => total + line.quantity * line.product.price, 0);
  const total = Math.max(0, subtotal - (Number(discount) || 0));
  // What the customer owes now, calculated by the API from the whole credit ledger.
  const balance = customer?.outstanding ?? 0;

  // Quantities can never go above available stock: non-expired, and not reserved for online orders.
  function addProduct(productId: string, amount = 1) {
    setError("");
    const product = products.find((item) => item.id === productId);
    if (!product) return;

    setCart((current) => {
      const existing = current.find((line) => line.productId === productId);
      const quantity = (existing?.quantity ?? 0) + amount;

      // Removing units is always allowed, also when the stock went down after they were added.
      if (amount > 0 && quantity > product.available) {
        setError(
          product.reserved > 0
            ? `Only ${product.available} units of ${product.name} ${product.pack} available (${product.reserved} reserved for online orders).`
            : `Only ${product.available} sellable units of ${product.name} ${product.pack}.`
        );
        return current;
      }
      if (quantity <= 0) return current.filter((line) => line.productId !== productId);

      return existing
        ? current.map((line) => (line.productId === productId ? { ...line, quantity } : line))
        : [...current, { productId, quantity }];
    });
  }

  // Barcode scanners type the code and press Enter.
  function handleScan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = scan.trim().toLowerCase();
    // Enter on an empty box: without this, a product that has no barcode would match.
    if (!code) return;

    const product = products.find((item) => item.barcode.toLowerCase() === code || item.sku.toLowerCase() === code);

    if (!product) {
      setError(`No active product with barcode or SKU "${scan.trim()}".`);
    } else {
      addProduct(product.id);
    }
    setScan("");
  }

  /** POST /api/sales: the API takes the stock (FEFO), checks credit and gives the invoice number. */
  async function handleComplete() {
    setError("");

    const isCredit = method === "Credit";
    try {
      const sale = await createSale({
        customerId: customer?.id,
        lines: lines.map((line) => ({ productId: line.productId, quantity: line.quantity })),
        discount: Number(discount) || 0,
        paymentMethod: method,
        ...(isCredit ? { paidNow: Number(paidNow) || 0, dueDate: dueDate || undefined } : {}),
      }).unwrap();

      router.push(`/dashboard/pos?view=complete&id=${encodeURIComponent(sale.id)}`);
    } catch (saleError) {
      setError(getApiErrorMessage(saleError));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-semibold tracking-tight text-[#192B20]">POS / Sales</h1>
          <p className="mt-1 text-xs text-[#718075]">Stock is taken from the earliest-expiring batch first. Expired stock cannot be sold.</p>
        </div>
        <Link href="/dashboard/pos?view=sales" className="inline-flex h-10 items-center rounded-lg border border-[#DCE4DC] bg-white px-4 text-xs font-semibold text-[#1E5A3B]">
          Sales history
        </Link>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        {/* Products */}
        <section className="space-y-4 rounded-xl border border-[#DCE4DC] bg-white p-5">
          <form onSubmit={handleScan} className="relative">
            <ScanBarcode size={17} className="absolute left-3 top-3 text-[#718075]" />
            <input value={scan} onChange={(e) => setScan(e.target.value)} placeholder="Scan barcode or type SKU and press Enter" aria-label="Scan barcode" className={`${inputClass} h-11 pl-10`} />
          </form>
          <div className="relative">
            <Search size={17} className="absolute left-3 top-3 text-[#718075]" />
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search product, SKU or active ingredient..." aria-label="Search products" className={`${inputClass} h-11 pl-10`} />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3">
            {results.map((product) => (
              <button
                key={product.id}
                type="button"
                disabled={product.available <= 0}
                onClick={() => addProduct(product.id)}
                className="rounded-lg border border-[#E1E6E0] p-3 text-left hover:border-[#A6C8AE] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <p className="text-sm font-semibold text-[#192B20]">{product.name} {product.pack}</p>
                <p className="mt-1 text-[11px] text-[#718075]">{product.sku}</p>
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className="font-bold text-[#1E5A3B]">{formatSaleCurrency(product.price)}</span>
                  <span className={product.available > 0 ? "text-[#58695D]" : "text-[#BB3934]"}>
                    {product.available > 0 ? `${product.available} available` : "Out of stock"}
                    {product.reserved > 0 && ` · ${product.reserved} reserved`}
                  </span>
                </div>
              </button>
            ))}
            {results.length === 0 && <p className="text-sm text-[#718075]">No matching products.</p>}
          </div>
        </section>

        {/* Cart and checkout */}
        <section className="space-y-4 rounded-xl border border-[#DCE4DC] bg-[#F7F9F7] p-5">
          <h2 className="flex items-center gap-2 font-semibold"><ShoppingCart size={18} /> Cart</h2>

          {lines.length === 0 && <p className="text-sm text-[#718075]">Add products by clicking or scanning.</p>}
          <ul className="space-y-2">
            {lines.map((line) => (
              <li key={line.productId} className="flex items-center gap-2 rounded-lg bg-white p-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{line.product.name} {line.product.pack}</p>
                  <p className="text-xs text-[#718075]">{formatSaleCurrency(line.product.price)} × {line.quantity} = {formatSaleCurrency(line.product.price * line.quantity)}</p>
                </div>
                <button type="button" aria-label="Decrease" onClick={() => addProduct(line.productId, -1)} className="rounded border border-[#DCE4DC] p-1"><Minus size={14} /></button>
                <input
                  type="number"
                  min={1}
                  value={line.quantity}
                  aria-label={`Quantity of ${line.product.name}`}
                  onChange={(e) => {
                    // Whole units only. An emptied box keeps the line; the bin button removes it.
                    const quantity = Math.floor(Number(e.target.value));
                    if (quantity >= 1) addProduct(line.productId, quantity - line.quantity);
                  }}
                  className="h-8 w-14 rounded border border-[#DCE4DC] text-center"
                />
                <button type="button" aria-label="Increase" onClick={() => addProduct(line.productId, 1)} className="rounded border border-[#DCE4DC] p-1"><Plus size={14} /></button>
                <button type="button" aria-label="Remove" onClick={() => setCart((c) => c.filter((x) => x.productId !== line.productId))} className="rounded p-1 text-red-600"><Trash2 size={15} /></button>
              </li>
            ))}
          </ul>

          <label className="block space-y-1 text-xs font-semibold text-[#667368]">
            <span>Customer</span>
            <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className={inputClass}>
              <option value="">Walk-in customer</option>
              {customers.map((item) => (
                <option key={item.id} value={item.id}>{item.name} · {item.phone}</option>
              ))}
            </select>
          </label>

          <div>
            <p className="mb-1 text-xs font-semibold text-[#667368]">Payment method</p>
            <div className="grid grid-cols-4 gap-2">
              {salePaymentMethods.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setMethod(item)}
                  className={`h-9 rounded-lg border text-xs font-semibold ${method === item ? "border-[#1E5A3B] bg-[#1E5A3B] text-white" : "border-[#DCE4DC] bg-white text-[#26392B]"}`}
                >
                  {item === "Bank" ? "Bank transfer" : item}
                </button>
              ))}
            </div>
          </div>

          {method === "Credit" && (
            <div className="space-y-3 rounded-lg border border-[#F0D9A7] bg-[#FFF8E8] p-3 text-xs">
              {customer ? (
                <p>
                  Balance {formatSaleCurrency(balance)} · limit {formatSaleCurrency(customer.creditLimit)} · available{" "}
                  <strong>{formatSaleCurrency(Math.max(0, customer.creditLimit - balance))}</strong>
                </p>
              ) : (
                <p className="font-semibold text-[#8B5E13]">Select a real customer — credit cannot be given to walk-in customers.</p>
              )}
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="block font-semibold">Paid now (cash)</span>
                  <input type="number" min={0} value={paidNow} onChange={(e) => setPaidNow(e.target.value)} className={inputClass} />
                </label>
                <label className="space-y-1">
                  <span className="block font-semibold">Due date</span>
                  <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={inputClass} />
                </label>
              </div>
            </div>
          )}

          <label className="block space-y-1 text-xs font-semibold text-[#667368]">
            <span>Discount (Rs.)</span>
            <input type="number" min={0} value={discount} onChange={(e) => setDiscount(e.target.value)} className={inputClass} />
          </label>

          <dl className="space-y-1 border-t border-[#DCE4DC] pt-3 text-sm">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatSaleCurrency(subtotal)}</dd></div>
            <div className="flex justify-between"><dt>Discount</dt><dd>- {formatSaleCurrency(Number(discount) || 0)}</dd></div>
            <div className="flex justify-between text-lg font-bold"><dt>Total</dt><dd>{formatSaleCurrency(total)}</dd></div>
            {method === "Credit" && (
              <div className="flex justify-between font-semibold text-[#A56811]"><dt>To credit ledger</dt><dd>{formatSaleCurrency(Math.max(0, total - (Number(paidNow) || 0)))}</dd></div>
            )}
          </dl>

          {error && <p role="alert" className="rounded-lg bg-[#FBE7E5] p-3 text-xs text-[#BB3934]">{error}</p>}

          <button type="button" disabled={lines.length === 0 || isSaving} onClick={handleComplete} className="h-12 w-full rounded-lg bg-[#1E5A3B] text-sm font-semibold text-white hover:bg-[#174A31] disabled:opacity-50">
            Complete sale
          </button>
        </section>
      </div>
    </div>
  );
}