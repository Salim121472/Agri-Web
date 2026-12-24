"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ImagePlus, Save, X } from "lucide-react";

import {
  getCategoryTree,
  getCategoryLabel,
  isCategoryPublic,
} from "@/data/categories/categories";
import { getBrandManufacturer } from "@/data/brands/brands";
import {
  productUnits,
  type Product,
} from "@/data/products/products";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useCategories } from "@/hooks/useCategories";
import { useBrands } from "@/hooks/useBrands";
import { useBusinessSettings } from "@/hooks/useBusinessSettings";
import { acceptedTypes, checkFile, getImageUrl, MAX_FILE_MB } from "@/data/files/files";
import { useProducts, useProductsLoading } from "@/hooks/useProducts";
import { logAudit } from "@/data/audit-logs/auditLogs";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { useUploadFileMutation } from "@/redux/services/filesApi";
import {
  useCreateProductMutation,
  useUpdateProductMutation,
} from "@/redux/services/productsApi";
import type { ApiProduct } from "@/types/products";

type ProductFormValues = {
  name: string;
  sku: string;
  barcode: string;
  brand: string;
  category: string;
  activeIngredient: string;
  manufacturer: string;
  crop: string;
  problem: string;
  packSize: string;
  purchasePrice: string;
  sellingPrice: string;
  lowStockLevel: string;
  unit: string;
  usageInformation: string;
};

type TextFieldKey = keyof Omit<ProductFormValues, "usageInformation">;

type Props = {
  /** When provided, the form opens in edit mode for this product. */
  productId?: string;
};

const emptyValues: ProductFormValues = {
  name: "",
  sku: "",
  barcode: "",
  brand: "",
  category: "",
  activeIngredient: "",
  manufacturer: "",
  crop: "",
  problem: "",
  packSize: "",
  purchasePrice: "",
  sellingPrice: "",
  lowStockLevel: "",
  unit: "",
  usageInformation: "",
};

/** Changing any of these means the label information must be checked again. */
const labelFields: (keyof ProductFormValues)[] = [
  "activeIngredient",
  "crop",
  "problem",
  "usageInformation",
];

const inputClass =
  "h-11 w-full min-w-0 rounded-lg border border-[#DCE2D9] bg-white px-3 text-sm text-[#25382A] outline-none transition placeholder:text-[#A0AAA1] focus:border-[#287B4B] focus:ring-2 focus:ring-[#287B4B]/10 disabled:bg-[#F5F7F5]";

const fields: {
  key: TextFieldKey;
  label: string;
  placeholder: string;
  required?: boolean;
  type?: "text" | "number";
  select?: boolean;
}[] = [
  { key: "name", label: "Product name", placeholder: "Crop Shield", required: true },
  { key: "sku", label: "SKU", placeholder: "AGR-1001", required: true },
  { key: "barcode", label: "Barcode", placeholder: "89640001234" },
  { key: "brand", label: "Brand", placeholder: "Select brand", select: true },
  { key: "category", label: "Category", placeholder: "Select category", required: true, select: true },
  { key: "activeIngredient", label: "Active ingredient", placeholder: "Imidacloprid" },
  { key: "manufacturer", label: "Manufacturer", placeholder: "Select manufacturer", select: true },
  { key: "packSize", label: "Pack size", placeholder: "500 ml", required: true },
  { key: "crop", label: "Target crop", placeholder: "Cotton, Wheat" },
  { key: "problem", label: "Target pest / disease", placeholder: "Whitefly" },
  { key: "unit", label: "Unit", placeholder: "Select unit", required: true, select: true },
  { key: "lowStockLevel", label: "Low stock level", placeholder: "10", required: true, type: "number" },
  { key: "purchasePrice", label: "Purchase price", placeholder: "1100", required: true, type: "number" },
  { key: "sellingPrice", label: "Selling price", placeholder: "1350", required: true, type: "number" },
];

const MAX_IMAGES = 4;

/** One picture in the form: already saved (`path`), or just chosen (`file`) and uploaded on save. */
type FormImage = { path?: string; file?: File; preview: string };

const toFormImages = (product: Product | undefined): FormImage[] =>
  (product?.images ?? []).map((path) => ({ path, preview: getImageUrl(path) }));

/** Form values of a saved product (edit mode). */
const toFormValues = (product: Product): ProductFormValues => ({
  name: product.name,
  sku: product.sku,
  barcode: product.barcode,
  brand: product.brand,
  category: product.category,
  activeIngredient: product.activeIngredient,
  manufacturer: product.manufacturer,
  crop: product.crop,
  problem: product.problem,
  packSize: product.pack,
  purchasePrice: String(product.costPrice),
  sellingPrice: String(product.price),
  lowStockLevel: String(product.lowStockLevel),
  unit: product.unit,
  usageInformation: product.description ?? "",
});

export default function AddProductForm({ productId }: Props) {
  const router = useRouter();
  const { can, session } = useAuthSession();
  const categories = useCategories();
  const { brands, manufacturers } = useBrands();
  const products = useProducts();
  const productsLoading = useProductsLoading();
  const { defaultLowStock } = useBusinessSettings();

  // POST /api/products (new) and PATCH /api/products/:id (edit).
  const [createProduct, { isLoading: creating }] = useCreateProductMutation();
  const [updateProduct, { isLoading: updating }] = useUpdateProductMutation();
  const [uploadFile, { isLoading: uploading }] = useUploadFileMutation();
  const saving = creating || updating || uploading;

  const existing = productId
    ? products.find((product) => product.id === productId)
    : undefined;
  const isEdit = Boolean(existing);

  const [values, setValues] = useState<ProductFormValues>(() =>
    existing
      ? toFormValues(existing)
           : // New products start with the default low-stock level from Business Settings.
        { ...emptyValues, lowStockLevel: String(defaultLowStock) }
  );
  const [isActive, setIsActive] = useState(existing?.isActive ?? true);
  const [isPublished, setIsPublished] = useState(existing?.isPublished ?? false);
    const [isFeatured, setIsFeatured] = useState(existing?.isFeatured ?? false);
  const [labelVerified, setLabelVerified] = useState(existing?.labelVerified ?? false);
  const [images, setImages] = useState<FormImage[]>(() => toFormImages(existing));
  const [error, setError] = useState("");

  // After a page reload the products arrive a moment later: fill the form once they do.
  const [filledFor, setFilledFor] = useState(existing?.id ?? "");
  if (existing && filledFor !== existing.id) {
    setFilledFor(existing.id);
    setValues(toFormValues(existing));
    setIsActive(existing.isActive);
    setIsPublished(existing.isPublished);
    setIsFeatured(existing.isFeatured ?? false);
    setLabelVerified(existing.labelVerified);
    setImages(toFormImages(existing));
  }

  // The default low-stock level can also arrive a moment later. A level the user typed is kept.
  const [filledLowStock, setFilledLowStock] = useState(defaultLowStock);
  if (filledLowStock !== defaultLowStock) {
    setFilledLowStock(defaultLowStock);
    if (!productId && values.lowStockLevel === String(filledLowStock)) {
      setValues({ ...values, lowStockLevel: String(defaultLowStock) });
    }
  }

  // Purchase cost is hidden from roles without cost access (e.g. Inventory Staff).
  const canSeeCost = can("products.cost");
  const visibleFields = fields.filter(
    (field) => canSeeCost || field.key !== "purchasePrice"
  );

  // The selected brand's owner decides the manufacturer.
  const selectedBrand = brands.find((brand) => brand.name === values.brand);
  const brandOwner = selectedBrand
    ? getBrandManufacturer(selectedBrand, manufacturers)
    : undefined;

  // Dropdown options: only active records, but the product's current value is always kept.
  const selectOptions: Record<string, { value: string; label: string }[]> = {
    category: getCategoryTree(categories)
      .filter((item) => isCategoryPublic(item, categories) || item.name === values.category)
      .map((item) => ({ value: item.name, label: getCategoryLabel(item, categories) })),
    brand: brands
      .filter((item) => item.status === "Active" || item.name === values.brand)
      .map((item) => ({ value: item.name, label: item.name })),
    manufacturer: manufacturers
      .filter((item) => item.status === "Active" || item.name === values.manufacturer)
      .map((item) => ({ value: item.name, label: item.name })),
    unit: productUnits.map((item) => ({ value: item, label: item })),
  };

  function updateField(key: keyof ProductFormValues, value: string) {
    setValues((current) => {
      const next = { ...current, [key]: value };

      if (key === "brand") {
        const brand = brands.find((item) => item.name === value);
        const owner = brand ? getBrandManufacturer(brand, manufacturers) : undefined;
        if (owner) next.manufacturer = owner.name;
      }

      return next;
    });

    // Edited label information must be verified again before it can be public.
    if (labelFields.includes(key) && labelVerified) {
      setLabelVerified(false);
      setIsPublished(false);
    }

    if (error) setError("");
  }

  function addImages(files: FileList | null) {
    if (!files) return;

    const selected = Array.from(files);
    const problem = selected.map((file) => checkFile(file, "products")).find(Boolean);
    if (problem) {
      setError(problem);
      return;
    }

    const added = selected.map((file) => ({ file, preview: URL.createObjectURL(file) }));
    setImages((current) => [...current, ...added].slice(0, MAX_IMAGES));
    setError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError("");

    const purchasePrice = Number(values.purchasePrice);
    const sellingPrice = Number(values.sellingPrice);
    const lowStockLevel = Number(values.lowStockLevel);
    const sku = values.sku.trim().toUpperCase();
    const barcode = values.barcode.trim();

    if (visibleFields.some((field) => field.required && !values[field.key].trim())) {
      setError("Please fill in all required fields.");
      return;
    }

    if (
      (canSeeCost && (!Number.isFinite(purchasePrice) || purchasePrice < 0)) ||
      !Number.isFinite(sellingPrice) ||
      sellingPrice <= 0 ||
      !Number.isSafeInteger(lowStockLevel) ||
      lowStockLevel < 0
    ) {
      setError("Please enter valid prices and a valid low-stock level.");
      return;
    }

    if (canSeeCost && sellingPrice < purchasePrice) {
      setError("Selling price is lower than purchase price. Please check the prices.");
      return;
    }

    const others = products.filter((product) => product.id !== existing?.id);

    if (others.some((product) => product.sku.toUpperCase() === sku)) {
      setError("Another product already uses this SKU.");
      return;
    }

    if (barcode && others.some((product) => product.barcode === barcode)) {
      setError("Another product already uses this barcode.");
      return;
    }

    if (brandOwner && values.manufacturer !== brandOwner.name) {
      setError(`${values.brand} is made by ${brandOwner.name}. Please keep that manufacturer.`);
      return;
    }

    // The API works with ids; the dropdowns show names (names are unique).
    const categoryId = categories.find((item) => item.name === values.category)?.id ?? "";
    const brandId = brands.find((item) => item.name === values.brand)?.id ?? null;
    const manufacturerId = manufacturers.find((item) => item.name === values.manufacturer)?.id ?? null;
    const published = isActive && labelVerified && isPublished;

    // New pictures are uploaded first. Each path is kept in the form, so if saving
    // fails and staff try again, the same picture is not uploaded twice.
    const imagePaths: string[] = [];
    try {
      for (const image of images) {
        const path = image.path ?? (await uploadFile({ area: "products", file: image.file as File }).unwrap()).url;
        imagePaths.push(path);
        setImages((current) => current.map((item) => (item.preview === image.preview ? { ...item, path } : item)));
      }
    } catch (uploadError) {
      setError(getApiErrorMessage(uploadError));
      return;
    }

    // Stock is not sent: it comes from purchases and batches.
    const input = {
      name: values.name.trim(),
      sku,
      barcode,
      categoryId,
      brandId,
      manufacturerId,
      activeIngredient: values.activeIngredient.trim(),
      crop: values.crop.trim(),
      problem: values.problem.trim(),
      pack: values.packSize.trim(),
      unit: values.unit,
      // Roles without cost access do not send it (the API keeps the saved cost).
      ...(canSeeCost ? { costPrice: purchasePrice } : {}),
      price: sellingPrice,
      lowStockLevel,
      description: values.usageInformation.trim(),
      isActive,
      isPublished: published,
      labelVerified,
      isFeatured: published && isFeatured,
      images: imagePaths,
    };

    let saved: ApiProduct;
    try {
      saved = existing
        ? await updateProduct({ id: existing.id, ...input }).unwrap()
        : await createProduct(input).unwrap();
    } catch (apiError) {
      setError(getApiErrorMessage(apiError));
      return;
    }

    // Price changes are sensitive and go to the audit log.
    if (
      existing &&
      (existing.price !== sellingPrice || (canSeeCost && existing.costPrice !== purchasePrice))
    ) {
      const savedCost = canSeeCost ? purchasePrice : existing.costPrice;
      logAudit(
        session?.name ?? "Unknown",
        "Product price changed",
        `${saved.name}: selling ${existing.price} → ${saved.price}, cost ${existing.costPrice} → ${savedCost}`
      );
    }

    router.push(`/dashboard/products?view=details&id=${encodeURIComponent(saved.id)}`);
  }

  // Wait for the product list before deciding the product does not exist.
  if (productId && !existing && productsLoading) return null;

  if (productId && !existing) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold">Product not found</h1>
        <button
          type="button"
          onClick={() => router.push("/dashboard/products")}
          className="text-sm font-semibold text-[#1E5A3B]"
        >
          ← Back to products
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-145px)] w-full max-w-7xl flex-col">
      <div className="mb-4">
        <button
          type="button"
          onClick={() => router.push(existing ? `/dashboard/products?view=details&id=${existing.id}` : "/dashboard/products")}
          className="mb-4 inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#627466] hover:text-[#1E5A3B]"
        >
          <ArrowLeft size={15} />
          {existing ? "Back to Product" : "Back to Products"}
        </button>

        <h1 className="text-2xl font-bold tracking-tight text-[#192B20] sm:text-3xl">
          {isEdit ? `Edit ${existing?.name}` : "Add Product"}
        </h1>

        <p className="mt-2 text-sm leading-6 text-[#718075]">
          Fields are grouped so staff can enter complex medicine data without confusion.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-1 flex-col">
        <div className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2 xl:grid-cols-4">
          {visibleFields.map((field) => (

            <label key={field.key} className="block min-w-0">
              <span className="mb-2 block text-xs font-semibold text-[#5F7063]">
                {field.label}
                {field.required && <span className="ml-1 text-[#287B4B]">*</span>}
              </span>

              {field.select ? (
                <select
                  value={values[field.key]}
                  onChange={(event) => updateField(field.key, event.target.value)}
                  required={field.required}
                  disabled={field.key === "manufacturer" && Boolean(brandOwner)}
                  className={inputClass}
                >
                  <option value="">{field.placeholder}</option>
                  {selectOptions[field.key].map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type={field.type ?? "text"}
                  value={values[field.key]}
                  onChange={(event) => updateField(field.key, event.target.value)}
                  required={field.required}
                  min={field.type === "number" ? 0 : undefined}
                  step={field.type === "number" ? (field.key === "lowStockLevel" ? "1" : "0.01") : undefined}
                  placeholder={field.placeholder}
                  className={inputClass}
                />
              )}

              {field.key === "manufacturer" && brandOwner && (
                <span className="mt-1 block text-[11px] text-[#718075]">
                  Set from the brand owner.
                </span>
              )}
            </label>

            
          ))}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_280px]">
          {/* Product images */}
          <div className="rounded-xl border border-dashed border-[#CBD5C8] bg-white p-4">
            <p className="text-xs font-semibold text-[#5F7063]">
              Product images <span className="font-normal text-[#849086]">(up to {MAX_IMAGES})</span>
            </p>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              {images.map((image, index) => (
                <span
                  key={image.preview}
                  className="inline-flex max-w-full items-center gap-2 rounded-lg bg-[#EEF4EE] px-3 py-2 text-xs text-[#2A4A33]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- also shows pictures that are not uploaded yet */}
                  <img src={image.preview} alt={`Product image ${index + 1}`} className="h-12 w-12 rounded object-cover" />
                  <span className="truncate">{image.file?.name ?? `Image ${index + 1}`}</span>
                  <button
                    type="button"
                    aria-label={`Remove image ${index + 1}`}
                    disabled={saving}
                    onClick={() => setImages((current) => current.filter((_, i) => i !== index))}
                  >
                    <X size={14} />
                  </button>
                </span>
              ))}

              {images.length < MAX_IMAGES && (
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#DCE2D9] px-3 py-2 text-xs font-semibold text-[#1E5A3B] hover:bg-[#F2F5F0]">
                  <ImagePlus size={16} />
                  Add image
                  <input
                    type="file"
                    accept={acceptedTypes.products.join(",")}
                    multiple
                    className="sr-only"
                    onChange={(event) => {
                      addImages(event.target.files);
                      event.target.value = "";
                    }}
                  />
                </label>
              )}
            </div>

            <p className="mt-2 text-[11px] text-[#849086]">
              JPG, PNG or WEBP, up to {MAX_FILE_MB} MB each. The first image is shown on the website.
            </p>
          </div>

          <div className="flex flex-col gap-4">
            {/* Record status */}
            <label className="flex items-center justify-between gap-4 rounded-xl border border-[#DCE2D9] bg-white p-4">
              <span>
                <span className="block text-xs font-semibold text-[#5F7063]">Product status</span>
                <span className="mt-1 block text-xs text-[#849086]">
                  {isActive ? "Active — sellable in POS and website" : "Inactive — hidden, history kept"}
                </span>
              </span>
              <input
                type="checkbox"
                checked={isActive}
                onChange={(event) => setIsActive(event.target.checked)}
                className="h-5 w-5 accent-[#1E5A3B]"
              />
            </label>

            {/* Website visibility */}
            <label className="flex items-center justify-between gap-4 rounded-xl border border-[#DCE2D9] bg-white p-4">
              <span>
                <span className="block text-xs font-semibold text-[#5F7063]">Show on website</span>
                <span className="mt-1 block text-xs text-[#849086]">
                  {!isActive
                    ? "Hidden — inactive products are never shown"
                    : !labelVerified
                      ? "Hidden — verify the label information first"
                      : isPublished
                        ? "Published — visible in the online catalog"
                        : "Hidden — POS only"}
                </span>
              </span>
              <input
                type="checkbox"
                checked={isActive && labelVerified && isPublished}
                disabled={!isActive || !labelVerified}
                onChange={(event) => setIsPublished(event.target.checked)}
                className="h-5 w-5 accent-[#1E5A3B] disabled:opacity-50"
              />
            </label>
          </div>
        </div>

        <div className="mt-4 flex flex-1 flex-col justify-end">
          <label className="block">
            <span className="mb-2 block text-xs font-semibold text-[#5F7063]">
              Usage / label information
            </span>

            <textarea
              rows={4}
              value={values.usageInformation}
              onChange={(event) => updateField("usageInformation", event.target.value)}
              placeholder="Manufacturer-approved description, crop use and safety information..."
              className="min-h-32 w-full resize-y rounded-xl border border-[#DCE2D9] bg-white p-4 text-sm leading-6 text-[#25382A] outline-none transition placeholder:text-[#96A299] focus:border-[#287B4B] focus:ring-2 focus:ring-[#287B4B]/10"
            />
          </label>

          {/* Approved agricultural attributes */}
          <label className="mt-3 flex items-start gap-3 rounded-xl border border-[#DCE2D9] bg-[#F7F9F7] p-4">
            <input
              type="checkbox"
              checked={labelVerified}
              onChange={(event) => {
                setLabelVerified(event.target.checked);
                if (!event.target.checked) setIsPublished(false);
              }}
              className="mt-0.5 h-5 w-5 shrink-0 accent-[#1E5A3B]"
            />
            <span>
              <span className="block text-xs font-semibold text-[#26392B]">
                Label information verified
              </span>
              <span className="mt-1 block text-xs leading-5 text-[#718075]">
                I checked the active ingredient, target crop, target pest / disease and usage
                text against the approved manufacturer label. Do not enter unverified dosage
                or safety instructions. Editing any of these fields removes this check.
              </span>
            </span>
          </label>

          
            {/* Homepage merchandising */}
            <label className="flex items-center justify-between gap-4 rounded-xl border border-[#DCE2D9] bg-white p-4">
              <span>
                <span className="block text-xs font-semibold text-[#5F7063]">Featured on homepage</span>
                <span className="mt-1 block text-xs text-[#849086]">
                  {isActive && labelVerified && isPublished
                    ? "Shown in the Featured products section"
                    : "Publish the product on the website first"}
                </span>
              </span>
              <input
                type="checkbox"
                checked={isActive && labelVerified && isPublished && isFeatured}
                disabled={!isActive || !labelVerified || !isPublished}
                onChange={(event) => setIsFeatured(event.target.checked)}
                className="h-5 w-5 accent-[#1E5A3B] disabled:opacity-50"
              />
            </label>

          {error && (
            <p role="alert" className="mt-4 rounded-lg bg-[#FFF1E5] px-4 py-3 text-sm text-[#97571B]">
              {error}
            </p>
          )}

          <div className="mt-4 flex flex-col-reverse justify-end gap-3 border-t border-[#E6E9E3] pt-4 sm:flex-row">
            <button
              type="button"
              onClick={() => router.push("/dashboard/products")}
              className="inline-flex h-11 items-center justify-center rounded-lg border border-[#DCE2D9] bg-white px-7 text-sm font-semibold text-[#415346] transition hover:bg-[#F2F5F0]"
            >
              Cancel
            </button>

            <button
              type="submit"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#1E5A3B] px-7 text-sm font-semibold text-white transition hover:bg-[#16482F]"
            >
              <Save size={17} />
              {isEdit ? "Save Changes" : "Save Product"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}