"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import {
  getBrandManufacturer,
  getManufacturerBrands,
  countProductsBy,
  type Brand,
  type Manufacturer,
  type RecordStatus,
} from "@/data/brands/brands";
import { saveProducts } from "@/data/products/products";
import { useBrands } from "@/hooks/useBrands";
import { useProducts } from "@/hooks/useProducts";
import { useAuthSession } from "@/hooks/useAuthSession";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import {
  useCreateBrandMutation,
  useCreateManufacturerMutation,
  useSetBrandStatusMutation,
  useSetManufacturerStatusMutation,
  useUpdateBrandMutation,
  useUpdateManufacturerMutation,
} from "@/redux/services/brandsApi";

const inputClass =
  "h-10 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 text-[12px] outline-none focus:border-[#1E5A3B]";

const thClass = "px-[11px] py-[12px] text-[11px] font-semibold text-[#68776C]";
const tdClass = "px-[11px] py-4 text-[12px] text-[#1D2B22]";

type BrandForm = { id: string | null; name: string; manufacturerId: string };

type ManufacturerForm = {
  id: string | null;
  name: string;
  country: string;
  phone: string;
  email: string;
};

const statusClass = (status: RecordStatus) =>
  `inline-flex min-w-[70px] items-center justify-center rounded-full px-3 py-[6px] text-[10px] font-semibold ${
    status === "Active"
      ? "bg-[#E7F3EA] text-[#205D38]"
      : "bg-[#F0F1EF] text-[#647168]"
  }`;

export default function BrandsManufacturersView() {
  const { brands, manufacturers } = useBrands();
  const products = useProducts();
  const { can } = useAuthSession();
  const canManage = can("products.manage");

  // POST / PATCH /api/brands and /api/manufacturers.
  const [createBrand, { isLoading: creatingBrand }] = useCreateBrandMutation();
  const [updateBrand, { isLoading: updatingBrand }] = useUpdateBrandMutation();
  const [setBrandStatus] = useSetBrandStatusMutation();
  const [createManufacturer, { isLoading: creatingManufacturer }] = useCreateManufacturerMutation();
  const [updateManufacturer, { isLoading: updatingManufacturer }] = useUpdateManufacturerMutation();
  const [setManufacturerStatus] = useSetManufacturerStatusMutation();
  const savingBrand = creatingBrand || updatingBrand;
  const savingManufacturer = creatingManufacturer || updatingManufacturer;

  // null = form closed. id null = adding, id set = editing.
  const [brandForm, setBrandForm] = useState<BrandForm | null>(null);
  const [manufacturerForm, setManufacturerForm] =
    useState<ManufacturerForm | null>(null);
  const [brandError, setBrandError] = useState("");
  const [manufacturerError, setManufacturerError] = useState("");

  async function handleSaveBrand(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!brandForm || savingBrand) return;

    const name = brandForm.name.trim();
    const previous = brands.find((item) => item.id === brandForm.id);
    const owner = manufacturers.find((item) => item.id === brandForm.manufacturerId);

    if (!name) {
      setBrandError("Please enter a brand name.");
      return;
    }

    if (
      brands.some(
        (item) =>
          item.id !== brandForm.id &&
          item.name.toLowerCase() === name.toLowerCase()
      )
    ) {
      setBrandError("This brand already exists.");
      return;
    }

    // POST /api/brands (new) or PATCH /api/brands/:id (edit).
    const input = { name, manufacturerId: owner?.id ?? null };
    try {
      if (previous) await updateBrand({ id: previous.id, ...input }).unwrap();
      else await createBrand(input).unwrap();
    } catch (apiError) {
      setBrandError(getApiErrorMessage(apiError));
      return;
    }

    // Keep linked products consistent: new brand name and the brand owner's name.
    if (previous) {
      saveProducts(
        products.map((product) =>
          product.brand === previous.name
            ? {
                ...product,
                brand: name,
                manufacturer: owner?.name ?? product.manufacturer,
              }
            : product
        )
      );
    }

    setBrandForm(null);
    setBrandError("");
  }

  async function handleSaveManufacturer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!manufacturerForm || savingManufacturer) return;

    const name = manufacturerForm.name.trim();
    const country = manufacturerForm.country.trim();
    const email = manufacturerForm.email.trim();
    const previous = manufacturers.find((item) => item.id === manufacturerForm.id);

    if (!name || !country) {
      setManufacturerError("Manufacturer name and country are required.");
      return;
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setManufacturerError("Please enter a valid email address.");
      return;
    }

    if (
      manufacturers.some(
        (item) =>
          item.id !== manufacturerForm.id &&
          item.name.toLowerCase() === name.toLowerCase()
      )
    ) {
      setManufacturerError("This manufacturer already exists.");
      return;
    }

    // POST /api/manufacturers (new) or PATCH /api/manufacturers/:id (edit).
    const input = { name, country, phone: manufacturerForm.phone.trim(), email };
    try {
      if (previous) await updateManufacturer({ id: previous.id, ...input }).unwrap();
      else await createManufacturer(input).unwrap();
    } catch (apiError) {
      setManufacturerError(getApiErrorMessage(apiError));
      return;
    }

    // A renamed manufacturer is renamed on its products too.
    if (previous && previous.name !== name) {
      saveProducts(
        products.map((product) =>
          product.manufacturer === previous.name
            ? { ...product, manufacturer: name }
            : product
        )
      );
    }

    setManufacturerForm(null);
    setManufacturerError("");
  }

  /** Activate / Deactivate → PATCH /api/brands/:id/status. */
  async function toggleBrand(brand: Brand) {
    setBrandError("");
    try {
      await setBrandStatus({
        id: brand.id,
        status: brand.status === "Active" ? "Inactive" : "Active",
      }).unwrap();
    } catch (apiError) {
      setBrandError(getApiErrorMessage(apiError));
    }
  }

  /** Activate / Deactivate → PATCH /api/manufacturers/:id/status. */
  async function toggleManufacturer(manufacturer: Manufacturer) {
    setManufacturerError("");
    try {
      await setManufacturerStatus({
        id: manufacturer.id,
        status: manufacturer.status === "Active" ? "Inactive" : "Active",
      }).unwrap();
    } catch (apiError) {
      setManufacturerError(getApiErrorMessage(apiError));
    }
  }

  return (
    <div className="w-full">
      {/* Page heading */}
      <div className="mb-[10px]">
        <h1 className="text-[25px] font-semibold tracking-tight text-[#1C2920]">
          Brands &amp; manufacturers
        </h1>

        <p className="mt-1 text-[12px] text-[#718075]">
          Maintain consistent brand and manufacturer data
          for products and reports. One manufacturer can own several brands.
        </p>
      </div>

      {/* Two-column layout */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        {/* Brands */}
        <section className="min-w-0 rounded-[12px] border border-[#DDE5DD] bg-white p-[13px]">
          <div className="mb-[18px] flex items-center justify-between gap-3 px-[5px]">
            <h2 className="text-[15px] font-semibold text-[#1D2B22]">
              Brands
            </h2>

            {canManage && (
              <button
                type="button"
                onClick={() => {
                  setBrandForm(brandForm ? null : { id: null, name: "", manufacturerId: "" });
                  setBrandError("");
                }}
                className="h-[34px] min-w-[97px] rounded-[7px] bg-[#1E5A3B] px-4 text-[11px] font-semibold text-white hover:bg-[#174A31]"
              >
                {brandForm ? "Close" : "+ Brand"}
              </button>
            )}
          </div>

          {brandForm && (
            <form
              onSubmit={handleSaveBrand}
              className="mb-4 rounded-lg border border-[#E1E8E1] bg-[#F8FAF8] p-4"
            >
              <p className="mb-3 text-xs font-semibold text-[#1E5A3B]">
                {brandForm.id ? "Edit brand" : "Add brand"}
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-2 block text-xs font-medium text-[#657469]">
                    Brand name *
                  </span>
                  <input
                    required
                    value={brandForm.name}
                    onChange={(event) =>
                      setBrandForm({ ...brandForm, name: event.target.value })
                    }
                    placeholder="Enter brand name"
                    className={inputClass}
                  />
                </label>

                <label className="block">
                  <span className="mb-2 block text-xs font-medium text-[#657469]">
                    Manufacturer (owner)
                  </span>
                  <select
                    value={brandForm.manufacturerId}
                    onChange={(event) =>
                      setBrandForm({ ...brandForm, manufacturerId: event.target.value })
                    }
                    className={inputClass}
                  >
                    <option value="">Not specified</option>
                    {manufacturers
                      .filter(
                        (item) =>
                          item.status === "Active" || item.id === brandForm.manufacturerId
                      )
                      .map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                  </select>
                </label>
              </div>

              {brandForm.id && (
                <p className="mt-2 text-[11px] text-[#718075]">
                  Products of this brand are updated to the new name and manufacturer.
                </p>
              )}

              {brandError && (
                <p role="alert" className="mt-2 text-xs text-red-600">
                  {brandError}
                </p>
              )}

              <div className="mt-4 flex gap-2">
                <button
                  type="submit"
                  disabled={savingBrand}
                  className="rounded-lg bg-[#1E5A3B] px-4 py-2 text-xs font-semibold text-white"
                >
                  Save brand
                </button>

                <button
                  type="button"
                  onClick={() => setBrandForm(null)}
                  className="rounded-lg border border-[#DCE4DC] px-4 py-2 text-xs"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto rounded-[9px] border border-[#DDE5DD]">
            <table className="w-full min-w-[520px] border-collapse text-left">
              <thead className="bg-[#F5F7F5]">
                <tr>
                  <th className={thClass}>Brand</th>
                  <th className={thClass}>Manufacturer</th>
                  <th className={thClass}>Products</th>
                  <th className={thClass}>Status</th>
                  {canManage && <th className={thClass}>Actions</th>}
                </tr>
              </thead>

              <tbody>
                {brands.map((brand) => (
                  <tr key={brand.id} className="border-t border-[#EEF1ED]">
                    <td className={`${tdClass} font-semibold`}>{brand.name}</td>

                    <td className={tdClass}>
                      {getBrandManufacturer(brand, manufacturers)?.name ?? "—"}
                    </td>

                    <td className={tdClass}>
                      <Link
                        href={`/dashboard/products?brand=${encodeURIComponent(brand.name)}`}
                        className="font-semibold text-[#1E5A3B] hover:underline"
                      >
                        {countProductsBy("brand", brand.name, products)}
                      </Link>
                    </td>

                    <td className="px-[11px] py-4">
                      <span className={statusClass(brand.status)}>{brand.status}</span>
                    </td>

                    {canManage && (
                      <td className={`${tdClass} space-x-3 whitespace-nowrap text-[11px]`}>
                        <button
                          type="button"
                          onClick={() => {
                            setBrandForm({
                              id: brand.id,
                              name: brand.name,
                              manufacturerId: brand.manufacturerId ?? "",
                            });
                            setBrandError("");
                          }}
                          className="font-semibold text-[#1E5A3B] hover:underline"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleBrand(brand)}
                          className="font-semibold text-[#A56811] hover:underline"
                        >
                          {brand.status === "Active" ? "Deactivate" : "Activate"}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}

                {brands.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-sm text-[#718075]">
                      No brands found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Manufacturers */}
        <section className="min-w-0 rounded-[12px] border border-[#DDE5DD] bg-white p-[13px]">
          <div className="mb-[18px] flex items-center justify-between gap-3 px-[5px]">
            <h2 className="text-[15px] font-semibold text-[#1D2B22]">
              Manufacturers
            </h2>

            {canManage && (
              <button
                type="button"
                onClick={() => {
                  setManufacturerForm(
                    manufacturerForm
                      ? null
                      : { id: null, name: "", country: "Pakistan", phone: "", email: "" }
                  );
                  setManufacturerError("");
                }}
                className="h-[34px] min-w-[110px] rounded-[7px] bg-[#1E5A3B] px-4 text-[11px] font-semibold text-white hover:bg-[#174A31]"
              >
                {manufacturerForm ? "Close" : "+ Manufacturer"}
              </button>
            )}
          </div>

          {manufacturerForm && (
            <form
              onSubmit={handleSaveManufacturer}
              className="mb-4 rounded-lg border border-[#E1E8E1] bg-[#F8FAF8] p-4"
            >
              <p className="mb-3 text-xs font-semibold text-[#1E5A3B]">
                {manufacturerForm.id ? "Edit manufacturer" : "Add manufacturer"}
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[
                  { key: "name", label: "Manufacturer name *", placeholder: "Enter manufacturer name", type: "text" },
                  { key: "country", label: "Country *", placeholder: "Enter country", type: "text" },
                  { key: "phone", label: "Phone", placeholder: "042 1234 5678", type: "tel" },
                  { key: "email", label: "Email", placeholder: "sales@company.pk", type: "email" },
                ].map((field) => (
                  <label key={field.key} className="block">
                    <span className="mb-2 block text-xs font-medium text-[#657469]">
                      {field.label}
                    </span>
                    <input
                      type={field.type}
                      required={field.label.endsWith("*")}
                      value={manufacturerForm[field.key as keyof Omit<ManufacturerForm, "id">]}
                      onChange={(event) =>
                        setManufacturerForm({
                          ...manufacturerForm,
                          [field.key]: event.target.value,
                        })
                      }
                      placeholder={field.placeholder}
                      className={inputClass}
                    />
                  </label>
                ))}
              </div>

              {manufacturerError && (
                <p role="alert" className="mt-2 text-xs text-red-600">
                  {manufacturerError}
                </p>
              )}

              <div className="mt-4 flex gap-2">
                <button
                  type="submit"
                  disabled={savingManufacturer}
                  className="rounded-lg bg-[#1E5A3B] px-4 py-2 text-xs font-semibold text-white"
                >
                  Save manufacturer
                </button>

                <button
                  type="button"
                  onClick={() => setManufacturerForm(null)}
                  className="rounded-lg border border-[#DCE4DC] px-4 py-2 text-xs"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto rounded-[9px] border border-[#DDE5DD]">
            <table className="w-full min-w-[560px] border-collapse text-left">
              <thead className="bg-[#F5F7F5]">
                <tr>
                  <th className={thClass}>Manufacturer</th>
                  <th className={thClass}>Country</th>
                  <th className={thClass}>Brands</th>
                  <th className={thClass}>Products</th>
                  <th className={thClass}>Status</th>
                  {canManage && <th className={thClass}>Actions</th>}
                </tr>
              </thead>

              <tbody>
                {manufacturers.map((manufacturer) => (
                  <tr key={manufacturer.id} className="border-t border-[#EEF1ED]">
                    <td className={tdClass}>
                      <p className="font-semibold">{manufacturer.name}</p>
                      {(manufacturer.phone || manufacturer.email) && (
                        <p className="mt-1 text-[11px] text-[#718075]">
                          {[manufacturer.phone, manufacturer.email].filter(Boolean).join(" · ")}
                        </p>
                      )}
                    </td>

                    <td className={tdClass}>{manufacturer.country}</td>

                    <td className={`${tdClass} text-[11px]`}>
                      {getManufacturerBrands(manufacturer.id, brands)
                        .map((brand) => brand.name)
                        .join(", ") || "—"}
                    </td>

                    <td className={tdClass}>
                      <Link
                        href={`/dashboard/products?manufacturer=${encodeURIComponent(manufacturer.name)}`}
                        className="font-semibold text-[#1E5A3B] hover:underline"
                      >
                        {countProductsBy("manufacturer", manufacturer.name, products)}
                      </Link>
                    </td>

                    <td className="px-[11px] py-4">
                      <span className={statusClass(manufacturer.status)}>
                        {manufacturer.status}
                      </span>
                    </td>

                    {canManage && (
                      <td className={`${tdClass} space-x-3 whitespace-nowrap text-[11px]`}>
                        <button
                          type="button"
                          onClick={() => {
                            setManufacturerForm({
                              id: manufacturer.id,
                              name: manufacturer.name,
                              country: manufacturer.country,
                              phone: manufacturer.phone ?? "",
                              email: manufacturer.email ?? "",
                            });
                            setManufacturerError("");
                          }}
                          className="font-semibold text-[#1E5A3B] hover:underline"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleManufacturer(manufacturer)}
                          className="font-semibold text-[#A56811] hover:underline"
                        >
                          {manufacturer.status === "Active" ? "Deactivate" : "Activate"}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}

                {manufacturers.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-sm text-[#718075]">
                      No manufacturers found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div className="mt-[14px] rounded-[10px] bg-[#E8F3EA] px-[17px] py-[20px]">
        <p className="text-[11px] font-semibold text-[#1E5A3B]">
          Records are never deleted. Inactive brands and manufacturers stay on
          existing products but cannot be chosen for new or edited products.
          Click a product count to see those products.
        </p>
      </div>
    </div>
  );
}