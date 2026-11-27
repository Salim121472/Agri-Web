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
  const product = await getStorefrontProduct(id);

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

  // Product details are loaded in the browser from GET /api/public/products
  // (or /api/products for signed-in staff), together with the live stock.
  return (
    <ClientOnly>
      <ProductDetailView productId={id} />
    </ClientOnly>
  );
}