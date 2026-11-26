"use client";

import { useMemo, useState } from "react";
import {
  Search,
  SlidersHorizontal,
  RotateCcw,
} from "lucide-react";

import StorefrontProductCard from "./StorefrontProductCard";
import {
  isProductAvailable,
} from "@/data/storefront/storefront";
import { useStorefrontProducts } from "@/hooks/useProducts";
import {
  getCategoryTree,
  getCategoryLabel,
  getCategoryFamilyNames,
  isCategoryPublic,
  isCategoryNamePublic,
} from "@/data/categories/categories";
import { useCategories } from "@/hooks/useCategories";

type FilterKey =
  | "category"
  | "brand"
  | "manufacturer"
  | "crop"
  | "problem"
  | "activeIngredient"
  | "pack";

type Props = {
  /** Pre-selected values from the URL, e.g. /shop?category=Herbicides&q=glyphosate */
  initialCategory?: string;
  initialSearch?: string;
};

type Availability = "All" | "In stock" | "Out of stock";

const fields: {
  key: FilterKey;
  label: string;
}[] = [
  { key: "category", label: "Category" },
  { key: "brand", label: "Brand" },
  { key: "manufacturer", label: "Manufacturer" },
  { key: "crop", label: "Crop" },
  { key: "problem", label: "Problem / disease" },
  { key: "activeIngredient", label: "Active ingredient" },
  { key: "pack", label: "Pack size" },
];

const initialFilters: Record<FilterKey, string> = {
  category: "",
  brand: "",
  manufacturer: "",
  crop: "",
  problem: "",
  activeIngredient: "",
  pack: "",
};

export default function ProductCatalogView({
  initialCategory = "",
  initialSearch = "",
}: Props) {
  const categories = useCategories();
  const storefrontProducts = useStorefrontProducts();

  // Hidden products and products in inactive categories are not shown.
  const products = useMemo(
    () =>
      storefrontProducts.filter((product) =>
        isCategoryNamePublic(product.category, categories)
      ),
    [storefrontProducts, categories]
  );

  const [search, setSearch] = useState(initialSearch);

  const [filters, setFilters] = useState<
    Record<FilterKey, string>
  >({ ...initialFilters, category: initialCategory });

  const [availability, setAvailability] =
    useState<Availability>("All");

  const [mobileFilters, setMobileFilters] =
    useState(false);

  function updateFilter(key: FilterKey, value: string) {
    setFilters((previous) => ({
      ...previous,
      [key]: value,
    }));
  }

  function clearFilters() {
    setSearch("");
    setFilters({ ...initialFilters });
    setAvailability("All");
  }

  // Generate options from actual product data.
  // Missing agricultural attributes are never invented.
  const options = useMemo(() => {
    const result = {} as Record<FilterKey, string[]>;

    for (const field of fields) {
      result[field.key] = Array.from(
        new Set(
          products
            .map((product) => product[field.key])
            .filter(
              (value): value is string =>
                typeof value === "string" &&
                value.trim().length > 0
            )
        )
      ).sort((a, b) => a.localeCompare(b));
    }

    // Category options come from the category tree (parents followed by their subcategories).
    result.category = getCategoryTree(categories)
      .filter((category) => isCategoryPublic(category, categories))
      .map((category) => category.name);

    return result;
  }, [products, categories]);

  // Apply text search, category filters and availability.
  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();

    return products.filter((product) => {
      const searchable = [
        product.name,
        product.pack,
        product.sku,
        product.barcode,
        product.brand,
        product.manufacturer,
        product.category,
        product.crop,
        product.problem,
        product.activeIngredient,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      // Search by product, SKU, barcode, brand or attributes.
      if (query && !searchable.includes(query)) {
        return false;
      }

      // A parent category also matches products in its subcategories.
      if (
        filters.category &&
        !getCategoryFamilyNames(filters.category, categories).includes(product.category)
      ) {
        return false;
      }

      // Apply the other selected filters.
      for (const field of fields) {
        const selected = filters[field.key];

        if (
          field.key !== "category" &&
          selected &&
          product[field.key] !== selected
        ) {
          return false;
        }
      }

      // Availability filter (stock not held for other orders).
      if (
        availability === "In stock" &&
        !isProductAvailable(product)
      ) {
        return false;
      }

      if (
        availability === "Out of stock" &&
        isProductAvailable(product)
      ) {
        return false;
      }

      return true;
    });
  }, [products, search, filters, availability, categories]);

  const activeFilters =
    Object.values(filters).filter(Boolean).length +
    (availability === "All" ? 0 : 1);

  function renderFilters() {
    return (
      <div className="space-y-5">
        {fields.map((field) => (
          <label key={field.key} className="block">
            <span className="mb-2 block text-xs font-semibold text-[#58695D]">
              {field.label}
            </span>

            <select
              value={filters[field.key]}
              disabled={options[field.key].length === 0}
              onChange={(event) =>
                updateFilter(
                  field.key,
                  event.target.value
                )
              }
              className="h-10 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 text-xs text-[#25382A] outline-none focus:border-[#1E5A3B] disabled:cursor-not-allowed disabled:bg-[#F5F7F5] disabled:text-[#9AA69C]"
            >
              <option value="">
                {options[field.key].length === 0
                  ? "Data not available"
                  : `All ${field.label.toLowerCase()}`}
              </option>

              {options[field.key].map((value) => {
                const category =
                  field.key === "category"
                    ? categories.find((item) => item.name === value)
                    : undefined;

                return (
                  <option key={value} value={value}>
                    {category ? getCategoryLabel(category, categories) : value}
                  </option>
                );
              })}
            </select>
          </label>
        ))}

        <label className="block">
          <span className="mb-2 block text-xs font-semibold text-[#58695D]">
            Availability
          </span>

          <select
            value={availability}
            onChange={(event) =>
              setAvailability(
                event.target.value as Availability
              )
            }
            className="h-10 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 text-xs outline-none focus:border-[#1E5A3B]"
          >
            <option value="All">All</option>
            <option value="In stock">In stock</option>
            <option value="Out of stock">Out of stock</option>
          </select>
        </label>

        <button
          type="button"
          onClick={clearFilters}
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E5A3B] hover:underline"
        >
          <RotateCcw size={14} />
          Clear filters
        </button>
      </div>
    );
  }

  return (
    <main className="mx-auto w-full max-w-[1300px] px-4 pb-16 pt-9 sm:px-7 lg:px-9">
      {/* Page heading */}
      <div className="mb-7">
        <h1 className="text-[27px] font-bold tracking-tight text-[#192B20]">
          Products
        </h1>

        <p className="mt-2 text-sm text-[#718075]">
          Search agricultural products by category,
          brand, pack size and available product information.
        </p>
      </div>

      {/* Search and mobile filter button */}
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search
            size={18}
            className="absolute left-3 top-3 text-[#718075]"
          />

          <input
            type="search"
            value={search}
            onChange={(event) =>
              setSearch(event.target.value)
            }
            placeholder="Search by product, active ingredient, crop, pest, brand, SKU or barcode..."
            aria-label="Search products"
            className="h-11 w-full rounded-lg border border-[#DCE4DC] bg-white pl-10 pr-4 text-sm outline-none focus:border-[#1E5A3B]"
          />
        </div>

        <button
          type="button"
          onClick={() =>
            setMobileFilters((previous) => !previous)
          }
          aria-expanded={mobileFilters}
          aria-controls="mobile-product-filters"
          className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#DCE4DC] px-4 text-sm font-semibold text-[#1E5A3B] lg:hidden"
        >
          <SlidersHorizontal size={17} />
          Filters
          {activeFilters > 0 && ` (${activeFilters})`}
        </button>
      </div>

      {/* Catalog layout */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        {/* Desktop filters */}
        <aside className="hidden rounded-xl border border-[#DCE4DC] bg-white p-5 lg:block">
          <h2 className="mb-6 text-base font-semibold">
            Filters
          </h2>

          {renderFilters()}
        </aside>

        {/* Mobile filters */}
        {mobileFilters && (
          <aside
            id="mobile-product-filters"
            className="rounded-xl border border-[#DCE4DC] bg-white p-5 lg:hidden"
          >
            <h2 className="mb-5 text-base font-semibold">
              Filters
            </h2>

            {renderFilters()}
          </aside>
        )}

        {/* Products */}
        <section
          aria-label="Product results"
          className="min-w-0"
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <p className="text-xs text-[#718075]">
              {filteredProducts.length} products found
            </p>
          </div>

          {filteredProducts.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filteredProducts.map((product) => (
                <StorefrontProductCard
                  key={product.id}
                  product={product}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-[#DCE4DC] bg-[#F7F9F7] px-5 py-14 text-center">
              <Search
                size={30}
                className="mx-auto mb-4 text-[#718075]"
              />

              <h2 className="text-base font-semibold">
                No matching products
              </h2>

              <p className="mt-2 text-sm text-[#718075]">
                Try another search or clear the selected filters.
              </p>

              <button
                type="button"
                onClick={clearFilters}
                className="mt-5 text-sm font-semibold text-[#1E5A3B] hover:underline"
              >
                Clear all filters
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Information notice */}
      <div className="mt-8 rounded-xl border border-[#DCE4DC] bg-[#F7F9F7] p-4 text-xs leading-6 text-[#718075]">
        Availability shows stock in unexpired batches that is
        not already held for other customers&apos; orders. Product
        information is entered and approved by the shop from
        manufacturer labels. Agricultural chemical application
        guidance must come from the manufacturer label.
      </div>
    </main>
  );
}