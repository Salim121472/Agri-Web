"use client";

import Link from "next/link";
import { ArrowRight, Leaf, MessageCircle, ShieldCheck } from "lucide-react";

import StorefrontProductCard from "./StorefrontProductCard";
import {
  getChildren,
  isCategoryPublic,
  isCategoryNamePublic,
} from "@/data/categories/categories";
import { useCategories } from "@/hooks/useCategories";
import { useBrands } from "@/hooks/useBrands";
import { useStorefrontProducts } from "@/hooks/useProducts";
import { useInventory } from "@/hooks/useInventory";
import { useLocalStore } from "@/hooks/useLocalStore";
import { useBusinessSettings } from "@/hooks/useBusinessSettings";
import { getWhatsAppLink } from "@/data/settings/businessSettings";
import { saleStore } from "@/data/sales/sales";
import { getBatchRows, todayISO } from "@/data/inventory/ledger";
import type { StorefrontProduct } from "@/data/storefront/storefront";

const sectionClass = "mx-auto max-w-[1280px] px-4 sm:px-7";

export function HomeHero() {
  const settings = useBusinessSettings();

  return (
    <section className="bg-[#F3F7F2]">
      <div className={`${sectionClass} grid grid-cols-1 items-center gap-8 py-12 lg:grid-cols-2 lg:py-16`}>
        <div>
          <span className="inline-flex items-center gap-2 rounded-full bg-[#E1EEE2] px-3 py-1.5 text-xs font-semibold text-[#1E5A3B]">
            <ShieldCheck size={15} />
            Manufacturer-approved products
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-[#192B20] sm:text-5xl">
            Better crop care starts with the right products.
          </h1>
          <p className="mt-4 max-w-lg text-base leading-7 text-[#5F7063]">
            {settings.tagline}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              href="/shop"
              className="inline-flex h-12 items-center gap-2 rounded-lg bg-[#1E5A3B] px-6 text-sm font-semibold text-white hover:bg-[#174A31]"
            >
              Browse products
              <ArrowRight size={17} />
            </Link>
            <a
              href={getWhatsAppLink(settings, "Assalam o Alaikum, I need help choosing a product.")}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-12 items-center gap-2 rounded-lg border border-[#1E5A3B] bg-white px-6 text-sm font-semibold text-[#1E5A3B] hover:bg-[#EDF4EE]"
            >
              <MessageCircle size={17} />
              WhatsApp us
            </a>
          </div>
        </div>

        <div className="flex min-h-64 items-center justify-center overflow-hidden rounded-2xl bg-[#DCEBDD] text-[#1E5A3B] sm:min-h-80">
          {settings.heroImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- the Owner can use any image path or URL from Business Settings
            <img src={settings.heroImageUrl} alt={settings.shopName} className="h-full max-h-96 w-full object-cover" />
          ) : (
            <Leaf size={96} strokeWidth={1.1} />
          )}
        </div>
      </div>
    </section>
  );
}

export function CategoryGrid() {
  const all = useCategories();

  // Top-level active categories in sort order. Inactive ones (and their subcategories) are hidden.
  const categories = all
    .filter((category) => !category.parentId && isCategoryPublic(category, all))
    .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));

  return (
    <section id="categories" className={`${sectionClass} scroll-mt-20 py-10`}>
      <h2 className="text-xl font-bold text-[#192B20] sm:text-2xl">Shop by category</h2>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {categories.map((category) => (
          <Link
            key={category.id}
            href={`/shop?category=${encodeURIComponent(category.name)}`}
            className="group rounded-xl border border-[#DCE4DC] bg-white p-4 transition hover:border-[#A6C8AE] hover:shadow-sm"
          >
            <p className="text-sm font-semibold text-[#192B20] group-hover:text-[#1E5A3B]">{category.name}</p>
            <p className="mt-1 inline-flex items-center gap-1 text-xs text-[#718075]">
              Explore products
              <ArrowRight size={13} />
            </p>
          </Link>
        ))}
      </div>

      {/* Subcategory shortcuts under their parent */}
      <div className="mt-4 flex flex-wrap gap-2">
        {categories.flatMap((parent) =>
          getChildren(parent.id, all)
            .filter((child) => isCategoryPublic(child, all))
            .map((child) => (
              <Link
                key={child.id}
                href={`/shop?category=${encodeURIComponent(child.name)}`}
                className="rounded-full border border-[#DCE4DC] bg-[#F7F9F7] px-3 py-1.5 text-xs text-[#526858] hover:border-[#A6C8AE] hover:text-[#1E5A3B]"
              >
                {parent.name} › {child.name}
              </Link>
            ))
        )}
      </div>
    </section>
  );
}

type SectionKind = "featured" | "popular" | "new";

/** Featured = ticked on the product form. Popular = most units sold in the last 30 days. New = most recently received stock. */
function useSectionProductIds(kind: SectionKind) {
  const sales = useLocalStore(saleStore);
  const inventory = useInventory();
  const storefrontProducts = useStorefrontProducts();
  // Used only before anything is flagged / sold / received: the first catalog products.
  const fallbackIds = storefrontProducts.map((product) => product.id);

  if (kind === "featured") {
    const flagged = storefrontProducts.filter((product) => product.isFeatured).map((product) => product.id);
    return flagged.length > 0 ? flagged.slice(0, 8) : fallbackIds.slice(0, 3);
  }

  if (kind === "popular") {
    const since = new Date(`${todayISO()}T00:00:00Z`);
    since.setUTCDate(since.getUTCDate() - 30);
    const units = new Map<string, number>();

    for (const sale of sales) {
      if (sale.status !== "Completed" || sale.date < since.toISOString().slice(0, 10)) continue;
      for (const item of sale.items) units.set(item.productId, (units.get(item.productId) ?? 0) + item.quantity);
    }

    const ranked = [...units.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
    // Best sellers first, topped up with the shop's default picks.
    return [...new Set([...ranked, ...fallbackIds])].slice(0, 4);
  }

  const recent = getBatchRows(inventory)
    .filter((row) => row.balance > 0 && row.status !== "Expired")
    .sort((a, b) => b.receivedDate.localeCompare(a.receivedDate))
    .map((row) => row.productId);
  const unique = [...new Set(recent)];
  return unique.length > 0 ? unique.slice(0, 4) : fallbackIds.slice(0, 4);
}

export function ProductSection({ title, kind }: { title: string; kind: SectionKind }) {
  const categories = useCategories();
  const storefrontProducts = useStorefrontProducts();
  const productIds = useSectionProductIds(kind);

  // Products in a hidden category are not shown on the website.
  const products = productIds
    .map((id) => storefrontProducts.find((product) => product.id === id))
    .filter(
      (product): product is StorefrontProduct =>
        product !== undefined &&
        isCategoryNamePublic(product.category, categories)
    );

  if (products.length === 0) return null;

  return (
    <section className={`${sectionClass} py-6`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-[#192B20] sm:text-2xl">{title}</h2>
        <Link href="/shop" className="inline-flex items-center gap-1 text-sm font-semibold text-[#1E5A3B] hover:underline">
          View all
          <ArrowRight size={15} />
        </Link>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {products.map((product) => (
          <StorefrontProductCard key={product.id} product={product} />
        ))}
      </div>
    </section>
  );
}

export function TrustedBrands() {
  const brands = useBrands().brands.filter((brand) => brand.status === "Active");

  return (
    <section className={`${sectionClass} py-10`}>
      <h2 className="text-xl font-bold text-[#192B20] sm:text-2xl">Trusted brands</h2>
      <div className="mt-4 flex flex-wrap gap-3">
        {brands.map((brand) => (
          <span
            key={brand.id}
            className="rounded-xl border border-[#DCE4DC] bg-[#F7F9F7] px-6 py-4 text-sm font-semibold text-[#2A4A33]"
          >
            {brand.name}
          </span>
        ))}
      </div>
    </section>
  );
}