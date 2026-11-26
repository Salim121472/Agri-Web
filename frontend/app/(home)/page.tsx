import type { Metadata } from "next";

import {
  HomeHero,
  CategoryGrid,
  ProductSection,
  TrustedBrands,
} from "@/components/storefront/StorefrontHome";

export const metadata: Metadata = {
  title: "Agribusiness | Agriculture Medicines & Crop Solutions",
  description:
    "Browse trusted agriculture medicines, fertilizers and crop solutions. Store pickup or delivery.",
};

export default function HomePage() {
  return (
    <main>
      <HomeHero />
      <CategoryGrid />
      <ProductSection title="Featured products" kind="featured" />
      <ProductSection title="Popular products" kind="popular" />
      <ProductSection title="New arrivals" kind="new" />
      <TrustedBrands />
    </main>
  );
}