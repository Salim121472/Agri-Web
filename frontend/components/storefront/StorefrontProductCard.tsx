"use client";

import Link from "next/link";
import { Package, ArrowRight } from "lucide-react";

import {
  getProductName,
  formatStorefrontPrice,
  type StorefrontProduct,
} from "@/data/storefront/storefront";
import { getPublicStockLabel } from "@/data/settings/businessSettings";
import { useBusinessSettings } from "@/hooks/useBusinessSettings";

/** Product card shared by the homepage and the catalog. */
export default function StorefrontProductCard({
  product,
}: {
  product: StorefrontProduct;
}) {
  const { publicStockDisplay } = useBusinessSettings();
  const stockLabel = product.stockLabel ?? getPublicStockLabel(product.stock, product.lowStockLevel, publicStockDisplay);
  const lowOrOut = product.stock <= 0 ? "out" : product.stock <= product.lowStockLevel ? "low" : "ok";
  const url = `/shop/${encodeURIComponent(product.id)}`;

  return (
    <article className="group flex min-w-0 flex-col rounded-xl border border-[#DCE4DC] bg-white p-3 transition hover:border-[#A6C8AE] hover:shadow-sm sm:p-4">
      <Link href={url} className="flex gap-3 sm:gap-4">
        {/* Product image */}
        <div className="flex h-[94px] w-[80px] shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#E8F3EA] sm:h-[110px] sm:w-[95px]">
          {product.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- product photos come from the backend file storage (any URL)
            <img
              src={product.imageUrl}
              alt={getProductName(product)}
              className="h-full w-full object-contain"
              loading="lazy"
            />
          ) : (
            <Package
              size={32}
              strokeWidth={1.4}
              className="text-[#427D58]"
            />
          )}
        </div>

        {/* Product details */}
        <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
          <h2 className="line-clamp-2 text-[13px] font-semibold text-[#192B20] group-hover:text-[#1E5A3B]">
            {getProductName(product)}
          </h2>

          <p className="text-[11px] text-[#718075]">
            {product.category}
          </p>

          <p className="text-[15px] font-bold text-[#1E5A3B]">
            {formatStorefrontPrice(product.price)}
          </p>

          <span
            className={`text-[11px] font-semibold ${
              lowOrOut === "out"
                ? "text-[#B42318]"
                : lowOrOut === "low"
                  ? "text-[#B57720]"
                  : "text-[#287B4B]"
            }`}
          >
            {stockLabel}
          </span>
        </div>
      </Link>

      <Link
        href={url}
        className="mt-4 inline-flex items-center justify-between border-t border-[#EEF1ED] pt-3 text-xs font-semibold text-[#1E5A3B]"
      >
        View product details
        <ArrowRight size={15} />
      </Link>
    </article>
  );
}