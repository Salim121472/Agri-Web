"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, ArrowLeft, PackageCheck } from "lucide-react";

import {
  orderStatuses,
  getOrderSubtotal,
  getOrderTotal,
  getNextStatuses,
  formatOrderCurrency,
  type OrderStatus,
} from "@/data/orders/orders";
import { todayISO } from "@/data/inventory/ledger";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { useOrders } from "@/hooks/useOrders";
import { useProducts } from "@/hooks/useProducts";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useBusinessSettings } from "@/hooks/useBusinessSettings";
import {
  useCancelOrderMutation,
  useRecordOrderPaymentMutation,
  useReturnOrderMutation,
  useSetOrderPackedMutation,
  useUpdateOrderStatusMutation,
} from "@/redux/services/ordersApi";

const inputClass =
  "h-10 rounded-lg border border-[#DCE4DC] bg-white px-3 text-sm outline-none focus:border-[#1E5A3B]";

function StatusBadge({
  status,
}: {
  status: OrderStatus;
}) {
  const color =
    status === "Delivered" ||
    status === "Ready for Pickup"
      ? "bg-[#E7F3EA] text-[#205D38]"
      : status === "Cancelled" ||
          status === "Returned"
        ? "bg-[#FBE8E6] text-[#B42318]"
        : status === "Pending"
          ? "bg-[#FFF1D7] text-[#A66A14]"
          : "bg-[#EAF1FA] text-[#285A87]";

  return (
    <span
      className={`inline-flex min-w-[95px] justify-center rounded-full px-3 py-1.5 text-[11px] font-semibold ${color}`}
    >
      {status}
    </span>
  );
}

export default function OrdersView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedId = searchParams.get("id");

  // Orders placed on the website: GET /api/orders and GET /api/orders/:id.
  const { orders, selectedOrder, isLoading, error: loadError } = useOrders(selectedId);
  // POST /api/orders/:id/cancel, /return, /status, /packed and /payment
  const [cancelOrder, { isLoading: cancelling }] = useCancelOrderMutation();
  const [returnOrder, { isLoading: returning }] = useReturnOrderMutation();
  const [updateOrderStatus, { isLoading: updating }] = useUpdateOrderStatusMutation();
  const [setOrderPacked, { isLoading: packing }] = useSetOrderPackedMutation();
  const [recordOrderPayment, { isLoading: paying }] = useRecordOrderPaymentMutation();
  const saving = cancelling || returning || updating || packing || paying;
  const products = useProducts();
  const settings = useBusinessSettings();
  const { can } = useAuthSession();

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [deliveryFee, setDeliveryFee] = useState<string | null>(null);
  const [courier, setCourier] = useState("");
  const [tracking, setTracking] = useState("");
  const [reason, setReason] = useState("");
  const [paymentReference, setPaymentReference] = useState("");

  // Another order was opened: what was typed for the last one must not be saved on this one.
  const [openedId, setOpenedId] = useState(selectedId);
  if (openedId !== selectedId) {
    setOpenedId(selectedId);
    setMessage("");
    setError("");
    setDeliveryFee(null);
    setCourier("");
    setTracking("");
    setReason("");
    setPaymentReference("");
  }

  const filteredOrders = useMemo(() => {
    const search = query.trim().toLowerCase();

    return orders.filter((order) => {
      const matchesSearch =
        order.orderNumber.toLowerCase().includes(search) ||
        order.customerName.toLowerCase().includes(search) ||
        order.phone.replace(/\D/g, "").includes(search.replace(/\D/g, "") || "~");

      return matchesSearch && (statusFilter === "All" || order.status === statusFilter);
    });
  }, [orders, query, statusFilter]);

  const today = todayISO();
  const cards = [
    { label: "New (to verify)", value: orders.filter((order) => order.status === "Pending").length },
    { label: "Confirmed / preparing", value: orders.filter((order) => order.status === "Confirmed" || order.status === "Preparing").length },
    { label: "Ready / shipped", value: orders.filter((order) => order.status === "Ready for Pickup" || order.status === "Shipped").length },
    {
      label: "Delivered today",
      value: orders.filter((order) => order.status === "Delivered" && order.history.some((entry) => entry.event === "Delivered" && entry.at.startsWith(today))).length,
    },
  ];

  function resetFeedback() {
    setMessage("");
    setError("");
  }

  async function updateStatus(nextStatus: OrderStatus) {
    if (!selectedOrder || saving || nextStatus === "Pending") return;
    resetFeedback();

    const { id, fulfillment } = selectedOrder;
    const fee = deliveryFee ?? String(settings.defaultDeliveryFee);

    try {
      if (nextStatus === "Cancelled" || nextStatus === "Returned") {
        if (reason.trim().length < 5) return setError("Please enter a clear reason.");
        const reverse = nextStatus === "Cancelled" ? cancelOrder : returnOrder;
        await reverse({ id, reason: reason.trim() }).unwrap();
      } else {
        await updateOrderStatus({
          id,
          status: nextStatus,
          // Only what this step needs. An empty delivery fee is refused by the API, not saved as 0.
          ...(nextStatus === "Confirmed" && fulfillment === "Delivery" && fee.trim() ? { deliveryFee: Number(fee) } : {}),
          ...(nextStatus === "Shipped" ? { courier: courier.trim(), trackingReference: tracking.trim() } : {}),
        }).unwrap();
      }
    } catch (statusError) {
      return setError(getApiErrorMessage(statusError));
    }

    setReason("");
    setMessage(
      nextStatus === "Delivered"
        ? "Order delivered. A sale was recorded: stock left the batches and the payment is in Payments & Cash."
        : nextStatus === "Cancelled"
          ? "Order cancelled. Its reserved stock is available again."
          : nextStatus === "Returned"
            ? "Order returned. Stock went back to its batches and the payment is shown as a refund."
            : `Order marked ${nextStatus}.`
    );
  }

  async function handlePacked(packed: boolean) {
    if (!selectedOrder || saving) return;
    resetFeedback();
    try {
      await setOrderPacked({ id: selectedOrder.id, packed }).unwrap();
    } catch (packError) {
      setError(getApiErrorMessage(packError));
    }
  }

  async function handlePayment() {
    if (!selectedOrder || saving) return;
    resetFeedback();
    try {
      await recordOrderPayment({ id: selectedOrder.id, reference: paymentReference.trim() }).unwrap();
    } catch (paymentError) {
      return setError(getApiErrorMessage(paymentError));
    }
    setPaymentReference("");
    setMessage("Payment recorded.");
  }

  if (selectedId) {
    if (isLoading) return <p className="text-sm text-[#718075]">Loading order...</p>;

    if (!selectedOrder) {
      return (
        <div className="space-y-4">
          <h1 className="text-xl font-semibold">
            {loadError && "status" in loadError && loadError.status !== 404 && loadError.status !== 400
              ? getApiErrorMessage(loadError)
              : "Order not found"}
          </h1>
          <button type="button" onClick={() => router.push("/dashboard/orders")} className="text-sm text-[#1E5A3B]">
            Back to orders
          </button>
        </div>
      );
    }

    const nextStatuses = getNextStatuses(selectedOrder).filter(
      // Returning a delivered order reverses its sale, so it needs the same right as cancelling a sale.
      (status) => status !== "Returned" || can("sales.cancel")
    );
    const needsReason = nextStatuses.some((status) => status === "Cancelled" || status === "Returned");
    const isOpen = ["Pending", "Confirmed", "Preparing", "Ready for Pickup", "Shipped"].includes(selectedOrder.status);

    return (
      <div className="w-full space-y-6">
        <button
          type="button"
          onClick={() => router.push("/dashboard/orders")}
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E5A3B]"
        >
          <ArrowLeft size={16} />
          Back to orders
        </button>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-[26px] font-semibold text-[#192B20]">Order {selectedOrder.orderNumber}</h1>
            <p className="mt-1 text-xs text-[#718075]">
              Placed {selectedOrder.date}. Verify, pick and pack, then hand over or ship.
            </p>
          </div>

          <StatusBadge status={selectedOrder.status} />
        </div>

        {/* Customer and fulfillment */}
        <div className="grid gap-4 md:grid-cols-2">
          <section className="rounded-xl border border-[#DCE4DC] bg-white p-5">
            <h2 className="mb-4 text-base font-semibold">Customer information</h2>

            <div className="space-y-3 text-sm">
              <p><strong>Name: </strong>{selectedOrder.customerName}</p>
              <p><strong>Phone: </strong>{selectedOrder.phone}</p>
              {selectedOrder.email && <p><strong>Email: </strong>{selectedOrder.email}</p>}
              <p><strong>Address: </strong>{selectedOrder.address ?? "Store pickup"}</p>
              <p><strong>Notes: </strong>{selectedOrder.notes || "None"}</p>
            </div>
          </section>

          <section className="rounded-xl border border-[#DCE4DC] bg-white p-5">
            <h2 className="mb-4 text-base font-semibold">Fulfillment & payment</h2>

            <div className="space-y-3 text-sm">
              <p><strong>Method: </strong>{selectedOrder.fulfillment}</p>
              <p><strong>Payment method: </strong>{selectedOrder.paymentMethod}</p>
              <p>
                <strong>Payment status: </strong>
                {selectedOrder.paymentStatus}
                {selectedOrder.paymentReference && ` (${selectedOrder.paymentReference})`}
              </p>
              <p><strong>Courier: </strong>{selectedOrder.courier ?? "Not assigned"}</p>
              <p><strong>Tracking: </strong>{selectedOrder.trackingReference ?? "Not available"}</p>
              {selectedOrder.invoiceNumber && selectedOrder.saleId && (
                <p>
                  <strong>Invoice: </strong>
                  <Link
                    href={`/dashboard/pos?view=sales&id=${encodeURIComponent(selectedOrder.saleId)}`}
                    className="font-semibold text-[#1E5A3B] hover:underline"
                  >
                    {selectedOrder.invoiceNumber}
                  </Link>
                </p>
              )}
            </div>

            {/* Bank transfer / online payments are confirmed by staff before delivery. */}
            {selectedOrder.paymentMethod !== "COD" && selectedOrder.paymentStatus === "Unpaid" && isOpen && (
              <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-[#EDF0EC] pt-4">
                <label className="flex-1 space-y-1 text-xs">
                  <span className="block font-semibold">Payment reference</span>
                  <input
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder="Bank / transaction reference"
                    className={`${inputClass} w-full`}
                  />
                </label>
                <button type="button" onClick={handlePayment} className="h-10 rounded-lg border border-[#1E5A3B] px-4 text-xs font-semibold text-[#1E5A3B]">
                  Record payment received
                </button>
              </div>
            )}
          </section>
        </div>

        {/* Products */}
        <section className="overflow-hidden rounded-xl border border-[#DCE4DC] bg-white">
          <div className="border-b border-[#EDF0EC] p-5">
            <h2 className="font-semibold">Order items</h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="bg-[#F5F7F5]">
                <tr>
                  {["Product", "Qty", "Price", "Total", isOpen ? "Stock check" : ""].map((title) => (
                    <th key={title} className="px-4 py-3 text-xs text-[#68776C]">{title}</th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {selectedOrder.items.map((item) => {
                  // Stock not held by other open orders (this order's own reservation is counted as its own).
                  const product = products.find((entry) => entry.id === item.productId);
                  const available = product ? Math.max(0, product.stock - Math.max(0, product.reserved - item.quantity)) : 0;
                  return (
                    <tr key={item.productId} className="border-t border-[#EDF0EC]">
                      <td className="px-4 py-4">{item.productName}</td>
                      <td className="px-4 py-4">{item.quantity}</td>
                      <td className="px-4 py-4">{formatOrderCurrency(item.unitPrice)}</td>
                      <td className="px-4 py-4">{formatOrderCurrency(item.quantity * item.unitPrice)}</td>
                      <td className={`px-4 py-4 text-xs font-semibold ${available >= item.quantity ? "text-[#287B4B]" : "text-[#B42318]"}`}>
                        {isOpen && product ? (available >= item.quantity ? `OK · ${available} available` : `Short · only ${available} available`) : ""}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="space-y-2 border-t border-[#EDF0EC] p-5 text-right text-sm">
            <p>Items: {formatOrderCurrency(getOrderSubtotal(selectedOrder))}</p>
            <p>Delivery: {formatOrderCurrency(selectedOrder.deliveryFee)}</p>
            <p className="text-lg font-bold">Total: {formatOrderCurrency(getOrderTotal(selectedOrder))}</p>
          </div>
        </section>

        {/* Workflow */}
        <section className="rounded-xl border border-[#DCE4DC] bg-white p-5">
          <h2 className="text-base font-semibold">Fulfillment workflow</h2>

          <p className="mt-2 text-xs text-[#718075]">
            Open orders hold (reserve) their stock. Delivering creates the sale and takes stock from the
            earliest-expiring batches. Cancelling releases the stock.
          </p>

          {/* Verification: delivery fee is set when confirming. */}
          {selectedOrder.status === "Pending" && selectedOrder.fulfillment === "Delivery" && (
            <label className="mt-4 block max-w-xs space-y-2 text-xs">
              <span className="block font-semibold">Delivery fee (Rs.)</span>
              <input
                type="number"
                min={0}
                value={deliveryFee ?? String(settings.defaultDeliveryFee)}
                onChange={(e) => setDeliveryFee(e.target.value)}
                className={`${inputClass} w-full`}
              />
            </label>
          )}

          {/* Picking & packing */}
          {selectedOrder.status === "Preparing" && (
            <label className="mt-4 flex items-center gap-3 rounded-lg bg-[#F7F9F7] p-4 text-sm">
              <input
                type="checkbox"
                checked={Boolean(selectedOrder.packed)}
                onChange={(e) => handlePacked(e.target.checked)}
                className="h-5 w-5 accent-[#1E5A3B]"
              />
              <PackageCheck size={18} className="text-[#1E5A3B]" />
              All items picked from the oldest-expiry batches, checked and packed
            </label>
          )}

          {selectedOrder.fulfillment === "Delivery" && selectedOrder.status === "Preparing" && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="space-y-2 text-xs">
                <span className="block">Courier *</span>
                <input value={courier} onChange={(e) => setCourier(e.target.value)} className={`${inputClass} w-full`} placeholder="Courier name" />
              </label>

              <label className="space-y-2 text-xs">
                <span className="block">Tracking reference *</span>
                <input value={tracking} onChange={(e) => setTracking(e.target.value)} className={`${inputClass} w-full`} placeholder="Tracking number" />
              </label>
            </div>
          )}

          {needsReason && (
            <label className="mt-4 block space-y-2 text-xs">
              <span className="block">Reason (required to cancel or return)</span>
              <input value={reason} onChange={(e) => setReason(e.target.value)} className={`${inputClass} w-full`} placeholder="e.g. Customer not reachable" />
            </label>
          )}

          <div className="mt-5 flex flex-wrap gap-3">
            {nextStatuses.map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => updateStatus(status)}
                className={`rounded-lg px-5 py-3 text-xs font-semibold text-white ${
                  status === "Cancelled" || status === "Returned" ? "bg-[#A34E45]" : "bg-[#1E5A3B]"
                }`}
              >
                Mark {status}
              </button>
            ))}

            {nextStatuses.length === 0 && (
              <p className="text-sm text-[#718075]">No further status actions available.</p>
            )}
          </div>

          {error && <p role="alert" className="mt-4 text-xs text-red-600">{error}</p>}
          {message && <p role="status" className="mt-4 text-xs text-[#1E5A3B]">{message}</p>}
        </section>

        {/* Status history */}
        <section className="rounded-xl border border-[#DCE4DC] bg-white p-5">
          <h2 className="mb-4 text-base font-semibold">Status history</h2>
          <ul className="space-y-3">
            {[...selectedOrder.history].reverse().map((entry) => (
              <li key={`${entry.at}-${entry.event}`} className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                <span className="w-32 shrink-0 text-[#718075]">{entry.at.replace("T", " ").slice(0, 16)}</span>
                <span className="font-semibold">{entry.event}</span>
                <span className="text-[#58695D]">by {entry.by}</span>
                {entry.note && <span className="text-[#58695D]">· {entry.note}</span>}
              </li>
            ))}
          </ul>
        </section>
      </div>
    );
  }

  return (
    <div className="w-full space-y-7">
      {/* Heading */}
      <div>
        <h1 className="text-[26px] font-semibold text-[#192B20]">Online orders</h1>
        <p className="mt-1 text-xs text-[#718075]">
          Verify, confirm, prepare, dispatch or complete online customer orders.
        </p>
      </div>

      {/* Order summary */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <section key={card.label} className="rounded-xl border border-[#DCE4DC] bg-white p-5">
            <p className="text-xs font-semibold text-[#718075]">{card.label}</p>
            <p className="mt-2 text-[24px] font-bold text-[#192B20]">{card.value}</p>
          </section>
        ))}
      </div>

      {/* Search and filter */}
      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search size={17} className="absolute left-3 top-3 text-[#718075]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search order, customer or phone..."
            aria-label="Search orders"
            className={`${inputClass} w-full pl-10`}
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className={inputClass}
          aria-label="Filter orders by status"
        >
          <option value="All">All statuses</option>
          {orderStatuses.map((status) => (
            <option key={status} value={status}>{status}</option>
          ))}
        </select>
      </div>

      {/* Orders table */}
      <section className="overflow-hidden rounded-xl border border-[#DCE4DC] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead className="bg-[#F5F7F5]">
              <tr>
                {["Order", "Customer", "Fulfillment", "Payment", "Total", "Status"].map((heading) => (
                  <th key={heading} scope="col" className="px-4 py-4 text-xs font-semibold text-[#68776C]">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {filteredOrders.map((order) => (
                <tr key={order.id} className="border-t border-[#EEF1ED]">
                  <td className="px-4 py-7">
                    <Link
                      href={`/dashboard/orders?id=${encodeURIComponent(order.id)}`}
                      className="text-xs font-semibold text-[#1E5A3B] hover:underline"
                    >
                      {order.orderNumber}
                    </Link>
                    <span className="block text-[10px] text-[#87948A]">{order.date}</span>
                  </td>
                  <td className="px-4 py-7 text-xs">{order.customerName}</td>
                  <td className="px-4 py-7 text-xs">{order.fulfillment}</td>
                  <td className="px-4 py-7 text-xs">
                    {order.paymentMethod} · {order.paymentStatus}
                  </td>
                  <td className="px-4 py-7 text-xs">{formatOrderCurrency(getOrderTotal(order))}</td>
                  <td className="px-4 py-7"><StatusBadge status={order.status} /></td>
                </tr>
              ))}

              {filteredOrders.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-sm text-[#718075]">
                    {isLoading ? "Loading orders..." : loadError ? getApiErrorMessage(loadError) : "No matching orders found."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <p className="text-xs text-[#87948A]">
        Open orders reserve stock so the POS and website cannot sell the same units twice.
      </p>
    </div>
  );
}