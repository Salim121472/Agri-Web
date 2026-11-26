import type { Metadata } from "next";

import ClientOnly from "@/components/ui/ClientOnly";
import ProductDetailView from "@/components/storefront/ProductDetailView";
import {
  getStorefrontProduct,
  getProductName,
} from "@/data/storefront/storefront";

type Props = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({
  params,
}: Props): Promise<Metadata> {
  const { id } = await params;
  const product = getStorefrontProduct(id);

  if (!product) {
    return {
      title: "Product | Agribusiness",
    };
  }

  return {
    title: `${getProductName(product)} | Agribusiness`,
    description:
      `View ${getProductName(product)}, pricing, ` +
      "product information and safety guidance.",
  };
}

export default async function ProductDetailPage({
  params,
}: Props) {
  const { id } = await params;

  // Products are read from the shared product data in the browser,
  // so newly added or edited products open correctly.
  return (
    <ClientOnly>
      <ProductDetailView productId={id} />
    </ClientOnly>
  );
}