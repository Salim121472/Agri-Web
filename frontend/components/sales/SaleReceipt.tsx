"use client";

import {
  getSaleSubtotal,
  getSaleTotal,
  getSaleCreditAmount,
  formatSaleCurrency,
  type Sale,
} from "@/data/sales/sales";
import { useBusinessSettings } from "@/hooks/useBusinessSettings";
import { formatDate } from "@/lib/format";

/** Printable receipt / invoice. Only this area is printed (see .print-area in globals.css). */
export default function SaleReceipt({ sale }: { sale: Sale }) {
  const credit = getSaleCreditAmount(sale);
  const settings = useBusinessSettings();

  return (
    <article className="print-area mx-auto w-full max-w-[420px] rounded-xl border border-[#DCE4DC] bg-white p-6 font-mono text-[12px] text-[#1D2B22]">
      <header className="border-b border-dashed border-[#B9C3BB] pb-3 text-center">
        <p className="text-base font-bold">{settings.shopName}</p>
        {settings.address && <p>{settings.address}</p>}
        {settings.phone && <p>Phone: {settings.phone}</p>}
      </header>

      <div className="space-y-0.5 border-b border-dashed border-[#B9C3BB] py-3">
        <p>Invoice: <strong>{sale.invoiceNumber}</strong></p>
        <p>Date: {formatDate(sale.date)} {sale.time}</p>
        <p>Customer: {sale.customerName}</p>
        <p>Cashier: {sale.cashier}</p>
        {sale.orderNumber && <p>Online order: {sale.orderNumber}</p>}
        {sale.status === "Cancelled" && (
          <p className="font-bold text-[#BB3934]">CANCELLED {sale.cancelledAt && formatDate(sale.cancelledAt)}</p>
        )}
      </div>

      <table className="w-full border-b border-dashed border-[#B9C3BB]">
        <thead>
          <tr className="text-left">
            <th className="py-2">Item</th>
            <th className="py-2 text-right">Qty</th>
            <th className="py-2 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {sale.items.map((item) => (
            <tr key={item.productId} className="align-top">
              <td className="py-1">
                {item.name}
                <span className="block text-[10px] text-[#718075]">
                  @ {formatSaleCurrency(item.unitPrice)} · batch {item.allocations.map((part) => part.batchNumber).join(", ")}
                </span>
              </td>
              <td className="py-1 text-right">{item.quantity}</td>
              <td className="py-1 text-right">{formatSaleCurrency(item.quantity * item.unitPrice)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="space-y-0.5 py-3">
        <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatSaleCurrency(getSaleSubtotal(sale))}</dd></div>
        {sale.discount > 0 && <div className="flex justify-between"><dt>Discount</dt><dd>- {formatSaleCurrency(sale.discount)}</dd></div>}
        {(sale.deliveryFee ?? 0) > 0 && <div className="flex justify-between"><dt>Delivery</dt><dd>{formatSaleCurrency(sale.deliveryFee ?? 0)}</dd></div>}
        <div className="flex justify-between text-sm font-bold"><dt>Total</dt><dd>{formatSaleCurrency(getSaleTotal(sale))}</dd></div>
        <div className="flex justify-between"><dt>Payment</dt><dd>{sale.paymentMethod}</dd></div>
        {sale.paymentMethod === "Credit" && (
          <>
            <div className="flex justify-between"><dt>Paid now</dt><dd>{formatSaleCurrency(sale.paidAmount)}</dd></div>
            <div className="flex justify-between font-bold"><dt>On credit (udhaar)</dt><dd>{formatSaleCurrency(credit)}</dd></div>
            {sale.dueDate && <div className="flex justify-between"><dt>Due date</dt><dd>{formatDate(sale.dueDate)}</dd></div>}
          </>
        )}
      </dl>

      <footer className="border-t border-dashed border-[#B9C3BB] pt-3 text-center">
        <p>{settings.receiptFooter || "Thank you for your purchase."}</p>
        <p className="text-[10px]">Use agricultural products only as directed on the manufacturer label.</p>
      </footer>
    </article>
  );
}