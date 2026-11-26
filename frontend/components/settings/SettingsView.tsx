"use client";

import Link from "next/link";

import { publicStockDisplayOptions } from "@/data/settings/businessSettings";
import { useBusinessSettings } from "@/hooks/useBusinessSettings";

/** Settings overview: shows the values the rest of the app is using right now. */
export default function SettingsView() {
  const settings = useBusinessSettings();

  const sections = [
    {
      id: "business-profile",
      title: "Business profile",
      items: [
        ["Shop name", settings.shopName],
        ["Phone / WhatsApp", [settings.phone, settings.whatsapp].filter(Boolean).join(" / ")],
        ["Address", settings.address],
        ["Business hours", settings.businessHours],
      ],
    },
    {
      id: "sales-settings",
      title: "Sales & invoices",
      items: [
        ["Next invoice", `${settings.invoicePrefix}-${settings.nextInvoiceNumber} or higher`],
        ["Default tax", `${settings.defaultTaxRate}%`],
        ["Receipt footer", settings.receiptFooter],
        ["Delivery fee (online orders)", `Rs. ${settings.defaultDeliveryFee.toLocaleString("en-PK")}`],
      ],
    },
    {
      id: "inventory-rules",
      title: "Inventory rules",
      items: [
        ["Low stock default", `${settings.defaultLowStock} units`],
        ["Expiry alert windows", `${settings.expiryAlertDays.join(", ")} days`],
        ["FEFO (earliest expiry sold first)", "Always on"],
        ["Negative stock / selling expired batches", "Not allowed"],
      ],
    },
    {
      id: "website",
      title: "Public website",
      items: [
        ["Stock display", publicStockDisplayOptions.find((option) => option.value === settings.publicStockDisplay)?.label ?? ""],
        ["Email", settings.email],
        ["Facebook", settings.facebookUrl],
        ["Website", settings.website],
      ],
    },
  ];

  return (
    <div className="w-full">
      {/* Page heading and action button */}
      <div className="mb-[28px] flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-semibold tracking-tight text-[#1C2920]">
            Settings
          </h1>

          <p className="mt-[3px] text-[12px] text-[#718075]">
            Central business configuration used across the application. Only the Owner can change it.
          </p>
        </div>

        <Link
          href="/dashboard/settings?view=business"
          className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg bg-[#1E5A3B] px-5 text-xs font-semibold text-white transition hover:bg-[#174A31]"
        >
          Edit business settings
        </Link>
      </div>

      {/* Settings grid */}
      <div className="grid grid-cols-1 gap-[15px] md:grid-cols-2">
        {sections.map((section) => (
          <section
            key={section.id}
            aria-labelledby={`${section.id}-title`}
            className="min-h-[190px] rounded-[11px] border border-[#DDE5DD] bg-white px-[20px] py-[20px]"
          >
            <h2 id={`${section.id}-title`} className="mb-[12px] text-[13px] font-semibold text-[#1D2921]">
              {section.title}
            </h2>

            <dl className="space-y-[8px]">
              {section.items.map(([label, value]) => (
                <div key={label} className="flex min-h-[17px] items-start justify-between gap-3">
                  <dt className="text-[11px] text-[#68776B]">{label}</dt>
                  <dd className="text-right text-[11px] font-semibold text-[#1D2921]">{value || "—"}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </div>
  );
}