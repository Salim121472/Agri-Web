"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { CheckCircle2, Circle, PackageSearch } from "lucide-react";

import {
  orderStore,
  findOrderForCustomer,
  getOrderSubtotal,
  getOrderTotal,
  formatOrderCurrency,
  type OnlineOrder,
} from "@/data/orders/orders";
import { useLocalStore } from "@/hooks/useLocalStore";

const inputClass =
  "h-11 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 text-sm outline-none focus:border-[#1E5A3B] focus:ring-2 focus:ring-[#1E5A3B]/10";

/** Steps the customer sees, depending on pickup or delivery. */
const steps = {
  Pickup: ["Order placed", "Confirmed", "Preparing", "Ready for Pickup", "Delivered"],
  Delivery: ["Order placed", "Confirmed", "Preparing", "Shipped", "Delivered"],
};

export default function OrderTrackingView({ initialOrder = "" }: { initialOrder?: string }) {
  const orders = useLocalStore(orderStore);
  const [orderNumber, setOrderNumber] = useState(initialOrder);
  const [phone, setPhone] = useState("");
  const [foundId, setFoundId] = useState<string | null>(null);
  const [error, setError] = useState("");

  // Read the order live, so status changes made by the shop show up straight away.
  const order: OnlineOrder | undefined = orders.find((item) => item.id === foundId);

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const match = findOrderForCustomer(orders, orderNumber, phone);
    if (!match) {
      setFoundId(null);
      setError("No order found with this order number and phone number.");
      return;
    }
    setFoundId(match.id);
  }

  const done = new Set(order?.history.map((entry) => entry.event));
  const stopped = order && (order.status === "Cancelled" || order.status === "Returned");

  return (
    <main className="mx-auto w-full max-w-[900px] px-4 pb-20 pt-9 sm:px-7">
      <h1 className="text-[28px] font-bold tracking-tight text-[#192B20]">Track your order</h1>
      <p className="mt-2 text-sm text-[#718075]">
        Enter your order number and the phone number you used when ordering.
      </p>

      <form onSubmit={handleSearch} className="mt-6 grid gap-3 rounded-xl border border-[#DCE4DC] bg-[#F7F9F7] p-5 sm:grid-cols-[1fr_1fr_auto]">
        <label className="block">
          <span className="mb-2 block text-xs font-semibold text-[#68776C]">Order number *</span>
          <input required value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} placeholder="ORD-00219" className={inputClass} />
        </label>
        <label className="block">
          <span className="mb-2 block text-xs font-semibold text-[#68776C]">Phone *</span>
          <input required type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0300 1234567" className={inputClass} />
        </label>
        <button type="submit" className="h-11 self-end rounded-lg bg-[#1E5A3B] px-6 text-sm font-semibold text-white hover:bg-[#174A31]">
          Track
        </button>
      </form>

      {error && <p role="alert" className="mt-4 text-sm text-red-600">{error}</p>}

      {order && (
        <section className="mt-6 space-y-6 rounded-xl border border-[#DCE4DC] bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#192B20]">Order {order.orderNumber}</h2>
              <p className="mt-1 text-xs text-[#718075]">
                {order.fulfillment === "Pickup" ? "Store pickup" : `Delivery to ${order.address}`} ·{" "}
                {order.paymentMethod === "COD" ? "Cash on delivery" : order.paymentMethod} · Payment {order.paymentStatus.toLowerCase()}
              </p>
            </div>
            <span className="rounded-full bg-[#E8F3EA] px-3 py-1.5 text-xs font-semibold text-[#1E5A3B]">{order.status}</span>
          </div>

          {/* Progress */}
          {stopped ? (
            <p className="rounded-lg bg-[#FBE8E6] p-4 text-sm text-[#B42318]">
              This order was {order.status.toLowerCase()}. {order.cancelReason}
            </p>
          ) : (
            <ol className="grid gap-3 sm:grid-cols-5">
              {steps[order.fulfillment].map((step) => {
                const reached = done.has(step);
                return (
                  <li key={step} className="flex items-center gap-2 text-xs sm:flex-col sm:text-center">
                    {reached ? (
                      <CheckCircle2 size={20} className="text-[#1E5A3B]" />
                    ) : (
                      <Circle size={20} className="text-[#C4CEC5]" />
                    )}
                    <span className={reached ? "font-semibold text-[#192B20]" : "text-[#8A958B]"}>{step}</span>
                  </li>
                );
              })}
            </ol>
          )}

          {order.courier && (
            <p className="text-sm">
              Courier: <strong>{order.courier}</strong> · Tracking: <strong>{order.trackingReference}</strong>
            </p>
          )}

          {/* Items */}
          <table className="w-full text-left text-sm">
            <tbody>
              {order.items.map((item) => (
                <tr key={item.productId} className="border-t border-[#EDF0EC]">
                  <td className="py-3">{item.productName}</td>
                  <td className="py-3 text-right">× {item.quantity}</td>
                  <td className="py-3 text-right">{formatOrderCurrency(item.quantity * item.unitPrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="space-y-1 text-right text-sm">
            <div>Items: {formatOrderCurrency(getOrderSubtotal(order))}</div>
            {order.fulfillment === "Delivery" && (
              <div>Delivery: {order.status === "Pending" ? "to be confirmed" : formatOrderCurrency(order.deliveryFee)}</div>
            )}
            <div className="text-lg font-bold">Total: {formatOrderCurrency(getOrderTotal(order))}</div>
          </dl>

          {/* Status history */}
          <div>
            <h3 className="mb-3 text-sm font-semibold">Status history</h3>
            <ul className="space-y-2">
              {[...order.history].reverse().map((entry) => (
                <li key={`${entry.at}-${entry.event}`} className="flex gap-3 text-xs">
                  <span className="w-32 shrink-0 text-[#718075]">{entry.at.replace("T", " ").slice(0, 16)}</span>
                  <span>
                    <strong>{entry.event}</strong>
                    {entry.note && entry.event !== "Payment received" && <span className="text-[#58695D]"> — {entry.note}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {!order && !error && (
        <div className="mt-10 flex flex-col items-center text-center text-sm text-[#718075]">
          <PackageSearch size={40} className="text-[#83A68D]" />
          <p className="mt-3">Your order number was shown after you placed the order.</p>
          <Link href="/shop" className="mt-3 font-semibold text-[#1E5A3B] hover:underline">
            Continue shopping
          </Link>
        </div>
      )}
    </main>
  );
}