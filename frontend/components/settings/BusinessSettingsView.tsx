"use client";

import {
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import {
  Save,
  ArrowLeft,
  Building2,
  Phone,
  ReceiptText,
  Boxes,
  ShieldAlert,
  Globe,
} from "lucide-react";

import {
  publicStockDisplayOptions,
  type BusinessSettings,
  type PublicStockDisplay,
} from "@/data/settings/businessSettings";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useBusinessSettings } from "@/hooks/useBusinessSettings";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import {
  useGetSettingsQuery,
  useUpdateSettingsMutation,
} from "@/redux/services/settingsApi";

const inputClass =
  "h-11 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 text-sm text-[#192B20] outline-none transition focus:border-[#1E5A3B] focus:ring-2 focus:ring-[#1E5A3B]/10";

const labelClass =
  "mb-2 block text-xs font-semibold text-[#657469]";

type SectionProps = {
  title: string;
  description: string;
  icon: React.ComponentType<{
    size?: number;
    className?: string;
  }>;
  children: React.ReactNode;
};

function SettingsSection({
  title,
  description,
  icon: Icon,
  children,
}: SectionProps) {
  return (
    <section className="rounded-xl border border-[#DCE4DC] bg-white p-5 sm:p-6">
      <div className="mb-6 flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#E8F3EA]">
          <Icon size={19} className="text-[#1E5A3B]" />
        </div>

        <div>
          <h2 className="text-base font-semibold text-[#192B20]">
            {title}
          </h2>

          <p className="mt-1 text-xs text-[#718075]">
            {description}
          </p>
        </div>
      </div>

      {children}
    </section>
  );
}

/** Owner-only form (the page needs the settings.manage permission). Rendered in the browser only. */
export default function BusinessSettingsView() {
  const { can } = useAuthSession();
  const placeholder = useBusinessSettings();

  // GET /api/settings and PATCH /api/settings.
  const { data: savedSettings, error: loadError } = useGetSettingsQuery();
  const [updateSettings] = useUpdateSettingsMutation();

  // What the database had when the form was filled. Undefined until it arrives.
  const [loaded, setLoaded] = useState(savedSettings);

  const [settings, setSettings] =
    useState<BusinessSettings>(savedSettings ?? placeholder);

  const [expiryDaysText, setExpiryDaysText] =
    useState(settings.expiryAlertDays.join(", "));

  // After a page reload the settings arrive a moment later: fill the form once they do.
  if (savedSettings && !loaded) {
    setLoaded(savedSettings);
    setSettings(savedSettings);
    setExpiryDaysText(savedSettings.expiryAlertDays.join(", "));
  }

  // Nothing can be saved before the saved settings are in the form.
  const ready = can("settings.manage") && loaded !== undefined;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  function updateSetting<K extends keyof BusinessSettings>(
    key: K,
    value: BusinessSettings[K]
  ) {
    setSettings((previous) => ({
      ...previous,
      [key]: value,
    }));

    setError("");
    setSuccess("");
  }

  function parseExpiryDays(
    value: string
  ): number[] | null {
    const parts = value
      .split(",")
      .map((part) => part.trim());

    if (
      parts.length === 0 ||
      parts.some((part) => !/^\d+$/.test(part))
    ) {
      return null;
    }

    const numbers = parts.map(Number);

    if (
      numbers.some(
        (number) =>
          !Number.isSafeInteger(number) ||
          number < 1 ||
          number > 365
      )
    ) {
      return null;
    }

    if (new Set(numbers).size !== numbers.length) {
      return null;
    }

    return [...numbers].sort((a, b) => a - b);
  }

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    if (!ready || !loaded || saving) return;

    setError("");
    setSuccess("");

    if (settings.shopName.trim().length < 2) {
      setError("Enter a valid shop name.");
      return;
    }

    if (
      !/^[A-Z0-9-]{1,12}$/.test(
        settings.invoicePrefix.trim()
      )
    ) {
      setError(
        "Invoice prefix must contain 1–12 uppercase letters, numbers or hyphens."
      );
      return;
    }

    if (
      !Number.isSafeInteger(settings.nextInvoiceNumber) ||
      settings.nextInvoiceNumber < 1
    ) {
      setError(
        "Next invoice number must be a positive whole number."
      );
      return;
    }

    const phonePattern = /^\+?[0-9\s()-]{7,20}$/;

    if (
      settings.phone.trim() &&
      !phonePattern.test(settings.phone.trim())
    ) {
      setError("Enter a valid business phone number.");
      return;
    }

    if (
      settings.whatsapp.trim() &&
      !phonePattern.test(settings.whatsapp.trim())
    ) {
      setError("Enter a valid WhatsApp number.");
      return;
    }

    if (
      !Number.isSafeInteger(settings.defaultLowStock) ||
      settings.defaultLowStock < 0
    ) {
      setError(
        "Default low stock must be a non-negative whole number."
      );
      return;
    }

    const alertDays = parseExpiryDays(expiryDaysText);

    if (!alertDays) {
      setError(
        "Enter unique expiry alert days between 1 and 365, separated by commas."
      );
      return;
    }

    if (
      !Number.isFinite(settings.defaultDeliveryFee) ||
      settings.defaultDeliveryFee < 0
    ) {
      setError("Delivery fee cannot be negative.");
      return;
    }

    if (
      settings.email.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(settings.email.trim())
    ) {
      setError("Enter a valid email address.");
      return;
    }

    if (
      !Number.isFinite(settings.defaultTaxRate) ||
      settings.defaultTaxRate < 0 ||
      settings.defaultTaxRate > 100
    ) {
      setError(
        "Default tax rate must be between 0% and 100%."
      );
      return;
    }

    if (
      settings.website.trim() &&
      !/^https?:\/\/\S+\.\S+/i.test(
        settings.website.trim()
      )
    ) {
      setError(
        "Enter a full website URL beginning with http:// or https://."
      );
      return;
    }

    if (
      settings.logoUrl.trim() &&
      !settings.logoUrl.trim().startsWith("/") &&
      !/^https?:\/\/\S+$/i.test(
        settings.logoUrl.trim()
      )
    ) {
      setError(
        "Logo must be an internal path or a full HTTPS URL."
      );
      return;
    }

    if (
      settings.heroImageUrl.trim() &&
      !settings.heroImageUrl.trim().startsWith("/") &&
      !/^https?:\/\/\S+$/i.test(
        settings.heroImageUrl.trim()
      )
    ) {
      setError(
        "Homepage picture must be an internal path or a full HTTPS URL."
      );
      return;
    }

    if (
      settings.facebookUrl.trim() &&
      !/^https?:\/\/\S+\.\S+/i.test(settings.facebookUrl.trim())
    ) {
      setError("Enter a full Facebook URL beginning with http:// or https://.");
      return;
    }

    const updated: BusinessSettings = {
      ...settings,
      shopName: settings.shopName.trim(),
      tagline: settings.tagline.trim(),
      email: settings.email.trim(),
      invoicePrefix: settings.invoicePrefix.trim(),
      address: settings.address.trim(),
      phone: settings.phone.trim(),
      whatsapp: settings.whatsapp.trim(),
      receiptFooter: settings.receiptFooter.trim(),
      website: settings.website.trim(),
      businessHours: settings.businessHours.trim(),
      logoUrl: settings.logoUrl.trim(),
      heroImageUrl: settings.heroImageUrl.trim(),
      expiryAlertDays: alertDays,
      facebookUrl: settings.facebookUrl.trim(),
    };

    setSaving(true);

    try {
      // Only the changed settings are sent. The backend writes them to the audit log.
      const changed = (Object.keys(updated) as (keyof BusinessSettings)[]).filter(
        (key) => JSON.stringify(loaded[key]) !== JSON.stringify(updated[key])
      );

      if (changed.length > 0) {
        const saved = await updateSettings(
          Object.fromEntries(changed.map((key) => [key, updated[key]]))
        ).unwrap();
        setLoaded(saved);
        setSettings(saved);
        setExpiryDaysText(saved.expiryAlertDays.join(", "));
      }

      setSuccess(
        changed.length > 0
          ? "Settings saved. The website, receipts and new invoices now use them."
          : "No changes to save."
      );
    } catch (saveError) {
      setError(getApiErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="w-full space-y-7">
      {/* Page heading */}
      <div>
        <Link
          href="/dashboard/settings"
          className="mb-4 inline-flex items-center gap-2 text-xs font-semibold text-[#1E5A3B] hover:underline"
        >
          <ArrowLeft size={15} />
          Back to settings
        </Link>

        <h1 className="text-[26px] font-semibold tracking-tight text-[#192B20]">
          Business settings
        </h1>

        <p className="mt-1 text-xs text-[#718075]">
          Configure the shop profile, invoice preferences,
          inventory alerts and business defaults.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Business profile */}
        <SettingsSection
          title="Business profile"
          description="Information used on receipts, contact pages and business records."
          icon={Building2}
        >
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            <label className="block">
              <span className={labelClass}>
                Shop name *
              </span>

              <input
                required
                maxLength={150}
                value={settings.shopName}
                onChange={(event) =>
                  updateSetting(
                    "shopName",
                    event.target.value
                  )
                }
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className={labelClass}>
                Website tagline
              </span>

              <input
                maxLength={200}
                value={settings.tagline}
                onChange={(event) =>
                  updateSetting(
                    "tagline",
                    event.target.value
                  )
                }
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className={labelClass}>
                Currency
              </span>

              <input
                value="PKR"
                disabled
                className={`${inputClass} bg-[#F5F7F5]`}
              />
            </label>

            <label className="block">
              <span className={labelClass}>
                Business hours
              </span>

              <input
                maxLength={150}
                value={settings.businessHours}
                onChange={(event) =>
                  updateSetting(
                    "businessHours",
                    event.target.value
                  )
                }
                placeholder="Mon–Sat 08:00–20:00"
                className={inputClass}
              />
            </label>

            <label className="block md:col-span-2">
              <span className={labelClass}>
                Business address
              </span>

              <input
                maxLength={300}
                value={settings.address}
                onChange={(event) =>
                  updateSetting(
                    "address",
                    event.target.value
                  )
                }
                placeholder="Main Market, Rawalpindi"
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className={labelClass}>
                Logo URL / path
              </span>

              <input
                maxLength={500}
                value={settings.logoUrl}
                onChange={(event) =>
                  updateSetting(
                    "logoUrl",
                    event.target.value
                  )
                }
                placeholder="/images/logo.png"
                className={inputClass}
              />
            </label>
          </div>
        </SettingsSection>

        {/* Contact settings */}
        <SettingsSection
          title="Contact information"
          description="Business contact details for customers and the public website."
          icon={Phone}
        >
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            <label className="block">
              <span className={labelClass}>
                Phone
              </span>

              <input
                type="tel"
                value={settings.phone}
                onChange={(event) =>
                  updateSetting(
                    "phone",
                    event.target.value
                  )
                }
                placeholder="0300 0000000"
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className={labelClass}>
                WhatsApp
              </span>

              <input
                type="tel"
                value={settings.whatsapp}
                onChange={(event) =>
                  updateSetting(
                    "whatsapp",
                    event.target.value
                  )
                }
                placeholder="0300 0000000"
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className={labelClass}>
                Email
              </span>

              <input
                type="email"
                value={settings.email}
                onChange={(event) =>
                  updateSetting(
                    "email",
                    event.target.value
                  )
                }
                placeholder="info@example.com"
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className={labelClass}>
                Website URL
              </span>

              <input
                type="url"
                value={settings.website}
                onChange={(event) =>
                  updateSetting(
                    "website",
                    event.target.value
                  )
                }
                placeholder="https://example.com"
                className={inputClass}
              />
            </label>
          </div>
        </SettingsSection>

        {/* Public website settings */}
        <SettingsSection
          title="Public website"
          description="Social links and how stock availability is shown to customers."
          icon={Globe}
        >
          <div className="grid gap-5 md:grid-cols-2">
            <label className="block">
              <span className={labelClass}>Public stock display</span>
              <select
                value={settings.publicStockDisplay}
                onChange={(event) =>
                  updateSetting("publicStockDisplay", event.target.value as PublicStockDisplay)
                }
                className={inputClass}
              >
                {publicStockDisplayOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className={labelClass}>Default delivery fee (Rs.)</span>
              <input
                type="number"
                min="0"
                step="1"
                value={settings.defaultDeliveryFee}
                onChange={(event) => updateSetting("defaultDeliveryFee", Number(event.target.value))}
                className={inputClass}
              />
              <span className="mt-2 block text-xs text-[#718075]">
                Suggested when confirming a delivery order. Staff can change it per order.
              </span>
            </label>

            <label className="block">
              <span className={labelClass}>Facebook page URL</span>
              <input
                type="url"
                value={settings.facebookUrl}
                onChange={(event) => updateSetting("facebookUrl", event.target.value)}
                placeholder="https://facebook.com/yourshop"
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className={labelClass}>Homepage picture URL / path</span>
              <input
                maxLength={500}
                value={settings.heroImageUrl}
                onChange={(event) => updateSetting("heroImageUrl", event.target.value)}
                placeholder="/images/banner.jpg"
                className={inputClass}
              />
              <span className="mt-2 block text-xs text-[#718075]">
                Large picture at the top of the homepage. Empty = the leaf picture.
              </span>
            </label>
          </div>
        </SettingsSection>

        {/* Invoice and receipt settings */}
        <SettingsSection
          title="Invoice & receipt settings"
          description="Default identifiers and information printed on receipts."
          icon={ReceiptText}
        >
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            <label className="block">
              <span className={labelClass}>
                Invoice prefix *
              </span>

              <input
                required
                maxLength={12}
                value={settings.invoicePrefix}
                onChange={(event) =>
                  updateSetting(
                    "invoicePrefix",
                    event.target.value.toUpperCase()
                  )
                }
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className={labelClass}>
                Next invoice number *
              </span>

              <input
                required
                type="number"
                min="1"
                step="1"
                value={settings.nextInvoiceNumber}
                onChange={(event) =>
                  updateSetting(
                    "nextInvoiceNumber",
                    Number(event.target.value)
                  )
                }
                className={inputClass}
              />
            </label>

            <div>
              <span className={labelClass}>
                Invoice preview
              </span>

              <div className="flex h-11 items-center rounded-lg bg-[#F5F8F5] px-3 text-sm font-semibold text-[#1E5A3B]">
                {settings.invoicePrefix || "INV"}-
                {settings.nextInvoiceNumber}
              </div>
            </div>

            <label className="block md:col-span-2 xl:col-span-3">
              <span className={labelClass}>
                Receipt footer
              </span>

              <textarea
                rows={3}
                maxLength={500}
                value={settings.receiptFooter}
                onChange={(event) =>
                  updateSetting(
                    "receiptFooter",
                    event.target.value
                  )
                }
                className="w-full rounded-lg border border-[#DCE4DC] bg-white p-3 text-sm outline-none focus:border-[#1E5A3B]"
                placeholder="Thank you for shopping"
              />
            </label>
          </div>

          <p className="mt-4 text-xs text-[#718075]">
            New sales use this prefix. Invoice numbers never
            go backwards: if a higher number was already used,
            numbering continues after it. Old invoices keep
            their numbers.
          </p>
        </SettingsSection>

        {/* Inventory */}
        <SettingsSection
          title="Inventory defaults"
          description="Low-stock and expiry alert defaults applied to eligible products and batches."
          icon={Boxes}
        >
          <div className="grid gap-5 md:grid-cols-2">
            <label className="block">
              <span className={labelClass}>
                Default low-stock threshold
              </span>

              <input
                type="number"
                min="0"
                step="1"
                required
                value={settings.defaultLowStock}
                onChange={(event) =>
                  updateSetting(
                    "defaultLowStock",
                    Number(event.target.value)
                  )
                }
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className={labelClass}>
                Expiry alert windows (days)
              </span>

              <input
                required
                value={expiryDaysText}
                onChange={(event) => {
                  setExpiryDaysText(event.target.value);
                  setError("");
                  setSuccess("");
                }}
                placeholder="30, 60, 90"
                className={inputClass}
              />

              <span className="mt-2 block text-xs text-[#718075]">
                Separate each alert threshold with a comma. The
                longest window decides which batches show as Expiring
                in Inventory. Each person sets the window for their own alerts in
                Notification preferences.
                The default low-stock level is suggested for new products.
              </span>
            </label>
          </div>
        </SettingsSection>

        {/* Tax */}
        <SettingsSection
          title="Tax configuration"
          description="Default settings for future sales calculations."
          icon={ShieldAlert}
        >
          <div className="max-w-[340px]">
            <label className="block">
              <span className={labelClass}>
                Default tax rate (%)
              </span>

              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={settings.defaultTaxRate}
                onChange={(event) =>
                  updateSetting(
                    "defaultTaxRate",
                    Number(event.target.value)
                  )
                }
                className={inputClass}
              />
            </label>
          </div>

          <p className="mt-4 text-xs leading-6 text-[#718075]">
            This rate is only saved for now. Sales, receipts and
            reports do not use it yet: the tax rule must be agreed
            before the POS applies it.
          </p>
        </SettingsSection>

        {/* Feedback */}
        {(error || (loadError && !loaded)) && (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {error || getApiErrorMessage(loadError)}
          </p>
        )}

        {success && (
          <p
            role="status"
            className="rounded-lg border border-[#CFE4D2] bg-[#E8F3EA] p-4 text-sm text-[#1E5A3B]"
          >
            {success}
          </p>
        )}

        {/* Actions */}
        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={!ready || saving}
            className="inline-flex h-11 min-w-[170px] items-center justify-center gap-2 rounded-lg bg-[#1E5A3B] px-5 text-sm font-semibold text-white transition hover:bg-[#174A31] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Save size={17} />
            {saving
              ? "Saving..."
              : "Save settings"}
          </button>

          <Link
            href="/dashboard/settings"
            className="inline-flex h-11 min-w-[110px] items-center justify-center rounded-lg border border-[#DCE4DC] bg-white px-5 text-sm font-semibold hover:bg-[#F5F8F5]"
          >
            Cancel
          </Link>
        </div>
      </form>

      <p className="pb-3 text-xs leading-6 text-[#87948A]">
        Only the Owner can open this page. Every saved change
        is written to the audit log.
      </p>
    </div>
  );
}