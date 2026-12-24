"use client";

import Link from "next/link";

import { useState } from "react";
import {
    Package,
    Plus,
    Search,
    LayoutGrid,
    List,
    SlidersHorizontal,
    ArrowUpRight,
    Factory
} from "lucide-react";

import PageHeader from "@/components/ui/PageHeader";
import StatusBadge from "@/components/ui/StatusBadge";
import DataTable, { type TableColumn, } from "@/components/ui/DataTable";

import {
    formatPrice,
    stockStates,
    getProductListStatus,
    getProductStatusTone,
    getWebsiteStatus,
    type Product,
    type StockState,
} from "@/data/products/products";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useStaffProductSearch } from "@/hooks/useProductSearch";
import { useAuthSession } from "@/hooks/useAuthSession";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { useSetProductStatusMutation } from "@/redux/services/productsApi";
import { useGetStaffSearchFiltersQuery } from "@/redux/services/searchApi";

import EmptyState from "@/components/ui/EmptyState";

type ViewMode = "table" | "cards";

type Props = {
    /** Pre-selected filters, e.g. from a brand or manufacturer product count link. */
    initialBrand?: string;
    initialManufacturer?: string;
};

const websiteTones = {
    Published: "success",
    Hidden: "neutral",
    "Needs label check": "warning",
} as const;

const fieldClass =
    "h-11 w-full rounded-lg border border-[#D9DED6] bg-white px-3 text-sm text-[#26392B] outline-none focus:border-[#287B4B] focus:ring-2 focus:ring-[#287B4B]/10";

const columns: TableColumn<Product>[] = [
    {
        key: "sku",
        header: "SKU",
        render: (row) => (
            <span className="font-medium text-[#526154]">{row.sku}</span>
        ),
    },

    {
        key: "product",
        header: "Product",
        render: (row) => (
            <div>
                <Link
                    href={`/dashboard/products?view=details&id=${encodeURIComponent(row.id)}`}
                    className="font-bold text-[#1E5A3B] hover:underline"
                >
                    {row.name}
                </Link>

                <p className="mt-1 text-xs text-[#879288]">
                    {row.brand || "—"}
                </p>
            </div>
        ),
    },

    {
        key: "category",
        header: "Category",
        render: (row) => row.category,
    },
    {
        key: "pack",
        header: "Pack",
        render: (row) => row.pack,
    },
    {
        key: "price",
        header: "Price",
        render: (row) => (
            <span className="font-semibold">{formatPrice(row.price)}</span>
        ),
    },
    {
        key: "stock",
        header: "Stock",
        render: (row) => (
            <span className="font-semibold">{row.stock}</span>
        ),
    },
    {
        key: "status",
        header: "Status",
        render: (row) => (
            <StatusBadge tone={getProductStatusTone(getProductListStatus(row))}>
                {getProductListStatus(row)}
            </StatusBadge>
        ),
    },
    {
        key: "website",
        header: "Website",
        render: (row) => (
            <StatusBadge tone={websiteTones[getWebsiteStatus(row)]}>
                {getWebsiteStatus(row)}
            </StatusBadge>
        ),
    },
];

export default function ProductsView({
    initialBrand = "All",
    initialManufacturer = "All",
}: Props) {
    const { can } = useAuthSession();
    const canManage = can("products.manage");
    const [search, setSearch] = useState("");
    const [category, setCategory] = useState("All");
    const [status, setStatus] = useState("All");
    const [brand, setBrand] = useState(initialBrand);
    const [manufacturer, setManufacturer] = useState(initialManufacturer);
    const [view, setView] = useState<ViewMode>("table");

    // PATCH /api/products/:id/status
    const [setProductStatus] = useSetProductStatusMutation();

    const clearFilters = () => {
        setSearch("");
        setCategory("All");
        setStatus("All");
        setBrand("All");
        setManufacturer("All");
    };

    // Records are never deleted: products are activated or deactivated instead.
    // The list reloads by itself after the change (RTK Query "Product" tag).
    function toggleActive(product: Product) {
        void setProductStatus({ id: product.id, isActive: !product.isActive });
    }

    const tableColumns: TableColumn<Product>[] = canManage
        ? [
            ...columns,
            {
                key: "actions",
                header: "Actions",
                render: (row) => (
                    <div className="flex items-center gap-3 whitespace-nowrap text-xs">
                        <Link
                            href={`/dashboard/products?view=edit&id=${encodeURIComponent(row.id)}`}
                            className="font-semibold text-[#1E5A3B] hover:underline"
                        >
                            Edit
                        </Link>
                        <button
                            type="button"
                            onClick={() => toggleActive(row)}
                            className="font-semibold text-[#A56811] hover:underline"
                        >
                            {row.isActive ? "Deactivate" : "Activate"}
                        </button>
                    </div>
                ),
            },
        ]
        : columns;

    // GET /api/search/filters: the choices of the filter lists.
    const { data: choices } = useGetStaffSearchFiltersQuery();
    const categories = ["All", ...(choices?.categories ?? []).map((item) => item.name)];
    const brands = ["All", ...(choices?.brands ?? [])];
    const manufacturers = ["All", ...(choices?.manufacturers ?? [])];

    // GET /api/search: the backend searches and filters. "Inactive" is the record status, the others are stock states.
    const query = useDebouncedValue(search.trim());
    const { products: filteredProducts, total, isLoading, error, endRef } = useStaffProductSearch({
        q: query || undefined,
        category: category === "All" ? undefined : category,
        brand: brand === "All" ? undefined : brand,
        manufacturer: manufacturer === "All" ? undefined : manufacturer,
        isActive: status === "All" ? undefined : status !== "Inactive",
        availability: status === "All" || status === "Inactive" ? undefined : (status as StockState),
    });
    // Without filters: how many products the shop has.
    const { total: allProducts } = useStaffProductSearch({});

    return (
        <div className="space-y-7">
            <PageHeader
                breadcrumbs={[
                    { label: "Catalog", href: "/dashboard" },
                    { label: "Products" },
                ]}
                eyebrow="Product Directory"
                icon={Package}
                title="Products"
                description="Manage agricultural medicines, product details, categories, stock information and selling prices."
                actions={
                    <>
                        <button
                            type="button"
                            onClick={() => setView(view === "table" ? "cards" : "table")}
                            className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#1E5A3B] bg-white px-4 text-sm font-semibold text-[#1E5A3B] hover:bg-[#1E5A3B] hover:text-white cursor-pointer"
                        >
                            {view === "table" ? (
                                <LayoutGrid size={18} />
                            ) : (
                                <List size={18} />
                            )}
                            {view === "table" ? "Card View" : "Table View"}
                        </button>

                        {canManage && (
                            <Link
                                href="/dashboard/products?view=new"
                                className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#1E5A3B] bg-white px-4 text-sm font-semibold text-[#1E5A3B] hover:bg-[#1E5A3B] hover:text-white"
                            >
                                <Plus size={18} />
                                Add Product
                            </Link>
                        )}


                        <Link
                            href="/dashboard/products?view=brands"
                            className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#1E5A3B] bg-white px-4 text-sm font-semibold text-[#1E5A3B] hover:bg-[#1E5A3B] hover:text-white"
                        >
                            <Plus size={18} /> → <Factory size={18} />
                            Brands &amp; Manufacturers
                        </Link>
                    </>
                }
            />

            <section className="space-y-5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-[170px_170px_170px_170px_1fr]">
                    <label className="relative">
                        <span className="sr-only">Filter by category</span>
                        <select
                            value={category}
                            onChange={(event) => setCategory(event.target.value)}
                            className={fieldClass}
                        >
                            {categories.map((item) => (
                                <option key={item} value={item}>
                                    {item === "All" ? "All categories" : item}
                                </option>
                            ))}
                        </select>
                    </label>

                    <label className="relative">
                        <span className="sr-only">Filter by status</span>
                        <select
                            value={status}
                            onChange={(event) => setStatus(event.target.value)}
                            className={fieldClass}
                        >
                            <option value="All">All statuses</option>
                            {[...stockStates, "Inactive"].map((item) => (
                                <option key={item} value={item}>
                                    {item}
                                </option>
                            ))}
                        </select>
                    </label>

                    <label className="relative">
                        <span className="sr-only">Filter by brand</span>
                        <select
                            value={brand}
                            onChange={(event) => setBrand(event.target.value)}
                            className={fieldClass}
                        >
                            {brands.map((item) => (
                                <option key={item} value={item}>
                                    {item === "All" ? "All brands" : item}
                                </option>
                            ))}
                        </select>
                    </label>

                    <label className="relative">
                        <span className="sr-only">Filter by manufacturer</span>
                        <select
                            value={manufacturer}
                            onChange={(event) => setManufacturer(event.target.value)}
                            className={fieldClass}
                        >
                            {manufacturers.map((item) => (
                                <option key={item} value={item}>
                                    {item === "All" ? "All manufacturers" : item}
                                </option>
                            ))}
                        </select>
                    </label>

                    <label className="relative block sm:col-span-2 lg:col-span-4 xl:col-span-1">
                        <span className="sr-only">Search products</span>
                        <Search
                            size={18}
                            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8E9A8F]"
                        />
                        <input
                            type="search"
                            maxLength={120}
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search by product, SKU, barcode, brand, active ingredient..."
                            className={`${fieldClass} pl-11`}
                        />
                    </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-[#718075]">
                        Showing{" "}
                        <span className="font-bold text-[#1E5A3B]">
                            {total}
                        </span>{" "}
                        of {allProducts} products
                    </p>

                    <span className="flex items-center gap-2 text-xs text-[#849087]">
                        <SlidersHorizontal size={15} />
                        {category === "All" && brand === "All" && manufacturer === "All" && status === "All" && !search.trim()
                            ? "All products"
                            : "Filtered results"}
                            
                    </span>
                </div>


                {isLoading ? (
                    <p className="text-sm text-[#718075]">Loading products...</p>
                ) : filteredProducts.length === 0 || error ? (
                    <EmptyState
                        title={error ? "Products could not be loaded" : "No products match your filters"}
                        description={
                            error
                                ? getApiErrorMessage(error)
                                : "Try adjusting your search or filters, or add a new product to your catalog."
                        }
                        icon={Package}
                        secondaryAction={
                            <button
                                type="button"
                                onClick={clearFilters}
                                className="inline-flex min-h-12 items-center justify-center rounded-lg border border-[#1E5A3B] bg-white px-6 text-sm font-semibold text-[#1E5A3B] transition-colors hover:bg-[#EDF4EE]"
                            >
                                Clear Filters
                            </button>
                        }
                        primaryAction={
                            <Link
                                href="/dashboard/products?view=new"
                                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#1E5A3B] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#16462D]"
                            >
                                <Plus size={18} />
                                Add Product
                            </Link>
                        }
                    />
                ) : (
                    <>
                        {/* Mobile cards */}
                        <div className={view === "table" ? "md:hidden" : ""}>
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                {filteredProducts.map((product) => (
                                    <article
                                        key={product.id}
                                        className="rounded-xl border border-[#E1E4DD] bg-white p-5 shadow-sm"
                                    >
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E9F2EA] text-[#287B4B]">
                                                <Package size={20} />
                                            </div>

                                            <StatusBadge tone={getProductStatusTone(getProductListStatus(product))}>
                                                {getProductListStatus(product)}
                                            </StatusBadge>
                                        </div>

                                        <h3 className="mt-5 text-base font-bold text-[#1D3024]">
                                            <Link
                                                href={`/dashboard/products?view=details&id=${encodeURIComponent(product.id)}`}
                                                className="hover:text-[#1E5A3B] hover:underline"
                                            >
                                                {product.name}
                                            </Link>
                                        </h3>

                                        <p className="mt-1 text-xs text-[#869187]">
                                            {product.sku} · {product.brand || "No brand"}
                                        </p>

                                        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-[#EDF0EB] pt-4">
                                            <div>
                                                <p className="text-xs text-[#899589]">Category</p>
                                                <p className="mt-1 text-sm font-medium text-[#26392B]">
                                                    {product.category}
                                                </p>
                                            </div>

                                            <div>
                                                <p className="text-xs text-[#899589]">Pack</p>
                                                <p className="mt-1 text-sm font-medium text-[#26392B]">
                                                    {product.pack}
                                                </p>
                                            </div>

                                            <div>
                                                <p className="text-xs text-[#899589]">Price</p>
                                                <p className="mt-1 text-sm font-bold text-[#1E5A3B]">
                                                    {formatPrice(product.price)}
                                                </p>
                                            </div>

                                            <div>
                                                <p className="text-xs text-[#899589]">Stock</p>
                                                <p className="mt-1 text-sm font-bold text-[#26392B]">
                                                    {product.stock} units
                                                </p>
                                            </div>

                                            <div>
                                                <p className="text-xs text-[#899589]">Website</p>
                                                <p className="mt-1 text-sm font-medium text-[#26392B]">
                                                    {getWebsiteStatus(product)}
                                                </p>
                                            </div>
                                        </div>

                                        {canManage && (
                                            <div className="mt-4 flex gap-4 border-t border-[#EDF0EB] pt-3 text-xs">
                                                <Link
                                                    href={`/dashboard/products?view=edit&id=${encodeURIComponent(product.id)}`}
                                                    className="font-semibold text-[#1E5A3B] hover:underline"
                                                >
                                                    Edit
                                                </Link>
                                                <button
                                                    type="button"
                                                    onClick={() => toggleActive(product)}
                                                    className="font-semibold text-[#A56811] hover:underline"
                                                >
                                                    {product.isActive ? "Deactivate" : "Activate"}
                                                </button>
                                            </div>
                                        )}
                                    </article>
                                ))}
                            </div>
                        </div>

                        {/* Desktop table */}
                        {view === "table" && (
                            <div className="hidden md:block">
                                <DataTable<Product>
                                    rows={filteredProducts}
                                    columns={tableColumns}
                                    getRowKey={(product) => product.id}
                                />
                            </div>
                        )}
                    </>
                )}

                {/* Scrolling near this point loads the next products. */}
                <div ref={endRef} />
            </section>

            <div className="flex items-center justify-between gap-3 border-t border-[#E1E5DD] pt-5">
                <p className="text-xs text-[#89948A]">
                    Product Management · Agribusiness
                </p>
                <span className="flex items-center gap-1 text-xs text-[#819083]">
                    Saved in the database
                    <ArrowUpRight size={13} />
                </span>
            </div>
        </div>
    );
}