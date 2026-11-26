import type { Metadata } from "next";
import ProductCatalogView from "@/components/storefront/ProductCatalogView";

export const metadata: Metadata = {
  title: "Agricultural Products | Agribusiness",
  description:
    "Browse agricultural products and filter by category, brand, manufacturer, crop, active ingredient and availability.",
};

type ShopPageProps = {
  searchParams: Promise<{
    category?: string;
    q?: string;
  }>;
};

export default async function ShopPage({ searchParams }: ShopPageProps) {
  const { category = "", q = "" } = await searchParams;

  // The key resets the filters when the header search or a category link changes the URL.
  return (
    <ProductCatalogView
      key={`${category}|${q}`}
      initialCategory={category}
      initialSearch={q}
    />
  );
}