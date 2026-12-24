"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  ShieldAlert,
  ShoppingCart,
  Package,
} from "lucide-react";


import {
  getProductName,
  formatStorefrontPrice,
  loadCart,
  saveCart,
  isProductAvailable,
} from "@/data/storefront/storefront";
import { getPublicStockLabel, getWhatsAppLink } from "@/data/settings/businessSettings";
import { useBusinessSettings } from "@/hooks/useBusinessSettings";
import { isCategoryNamePublic } from "@/data/categories/categories";
import { useProductsLoading, useStorefrontProducts } from "@/hooks/useProducts";
import { useCategories } from "@/hooks/useCategories";

type Props = {
  productId: string;
};

export default function ProductDetailView({
  productId,
}: Props) {
  const [quantity, setQuantity] = useState(1);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const categories = useCategories();
  const settings = useBusinessSettings();
  const product = useStorefrontProducts().find(
    (item) =>
      item.id === productId &&
      isCategoryNamePublic(item.category, categories)
  );

  const productsLoading = useProductsLoading();

  // Wait for the catalog before deciding the product does not exist.
  if (!product && productsLoading) return null;

  // Hidden, unverified or unknown products are not shown on the website.
  if (!product) {
    return (
      <main className="mx-auto max-w-[1280px] px-4 py-20 text-center sm:px-7">
        <h1 className="text-2xl font-bold text-[#192B20]">Product not found</h1>
        <p className="mt-2 text-sm text-[#718075]">
          This product is not available in the online catalog.
        </p>
        <Link
          href="/shop"
          className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#1E5A3B] hover:underline"
        >
          <ArrowLeft size={16} />
          Back to shop
        </Link>
      </main>
    );
  }

  const unavailable = !isProductAvailable(product);

  const displayName = getProductName(product);

  function handleAddToCart() {
    setMessage("");
    setError("");

    if (!product) return;

    if (unavailable) {
      setError("This product is currently unavailable.");
      return;
    }

    if (
      !Number.isSafeInteger(quantity) ||
      quantity < 1
    ) {
      setError("Enter a valid quantity.");
      return;
    }

    try {
      const cart = loadCart();

      const existingItem = cart.find(
        (item) => item.productId === product.id
      );

      const nextQuantity =
        (existingItem?.quantity ?? 0) + quantity;

      // Stock here already excludes units reserved by other open orders.
      if (nextQuantity > product.stock) {
        setError(
          settings.publicStockDisplay === "exact"
            ? `Only ${product.stock} can be ordered right now.`
            : "That quantity is more than we can supply right now. Please reduce it or ask us on WhatsApp."
        );
        return;
      }

      const updated = existingItem
        ? cart.map((item) =>
          item.productId === product.id
            ? { ...item, quantity: nextQuantity }
            : item
        )
        : [
          ...cart,
          {
            productId: product.id,
            name: displayName,
            price: product.price,
            quantity,
          },
        ];

      saveCart(updated);
      setMessage("Product added to your cart.");
    } catch {
      setError("Unable to update the cart.");
    }
  }

  return (


    <main className="mx-auto max-w-[1280px] px-4 pb-20 pt-7 sm:px-7">
      <Link
        href="/shop"
        className="inline-flex items-center gap-2 text-sm font-medium text-[#1E5A3B] hover:underline"
      >
        <ArrowLeft size={16} />
        Back to shop
      </Link>

      <div className="mt-7 grid grid-cols-1 gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-10">
        {/* Product image */}
        <section className="flex min-h-[340px] items-center justify-center overflow-hidden rounded-2xl bg-[#E8F3EA] sm:min-h-[480px]">
          {product.imageUrl ? (
            <img
              src={product.imageUrl}
              alt={displayName}
              className="h-full max-h-[560px] w-full object-contain"
            />
          ) : (
            <div className="flex flex-col items-center gap-3 px-5 text-center text-[#1E5A3B]">
              <Package size={54} strokeWidth={1.3} />
              <h2 className="text-lg font-semibold">
                Product image unavailable
              </h2>
              <p className="text-sm text-[#66776B]">
                {displayName}
              </p>
            </div>
          )}
        </section>

        {/* Product information */}
        <section className="space-y-6 py-2 lg:py-5">
          <div>
            <span
              className={`inline-flex rounded-full px-4 py-2 text-xs font-semibold ${unavailable
                ? "bg-[#FFF0EB] text-[#A34E45]"
                : "bg-[#E7F3EA] text-[#1E5A3B]"
                }`}
            >
              {product.stockLabel ?? getPublicStockLabel(product.stock, product.lowStockLevel, settings.publicStockDisplay)}
            </span>

            <h1 className="mt-5 text-3xl font-bold tracking-tight sm:text-4xl">
              {displayName}
            </h1>

            <p className="mt-3 text-sm text-[#718075]">
              {product.brand} · {product.category}
            </p>

            <p className="mt-5 text-3xl font-bold text-[#1E5A3B]">
              {formatStorefrontPrice(product.price)}
            </p>
          </div>

          <dl className="grid grid-cols-[135px_1fr] gap-x-5 gap-y-5 text-sm sm:grid-cols-[170px_1fr]">
            <dt className="font-semibold text-[#718075]">
              SKU
            </dt>
            <dd>{product.sku}</dd>

            <dt className="font-semibold text-[#718075]">
              Pack size
            </dt>
            <dd>{product.pack}</dd>

            <dt className="font-semibold text-[#718075]">
              Brand
            </dt>
            <dd>{product.brand}</dd>

            <dt className="font-semibold text-[#718075]">
              Category
            </dt>
            <dd>{product.category}</dd>

            {product.manufacturer && (
              <>
                <dt className="font-semibold text-[#718075]">
                  Manufacturer
                </dt>
                <dd>{product.manufacturer}</dd>
              </>
            )}

            {product.activeIngredient && (
              <>
                <dt className="font-semibold text-[#718075]">
                  Active ingredient
                </dt>
                <dd>{product.activeIngredient}</dd>
              </>
            )}

            {product.crop && (
              <>
                <dt className="font-semibold text-[#718075]">Target crop</dt>
                <dd>{product.crop}</dd>
              </>
            )}

            {product.problem && (
              <>
                <dt className="font-semibold text-[#718075]">Target pest / disease</dt>
                <dd>{product.problem}</dd>
              </>
            )}

            {product.targetUse && (
              <>
                <dt className="font-semibold text-[#718075]">
                  Target use
                </dt>
                <dd>{product.targetUse}</dd>
              </>
            )}
          </dl>

          {product.description && (
            <p className="text-sm leading-7 text-[#58695D]">
              {product.description}
            </p>
          )}

          {/* Safety information */}
          <div className="rounded-xl border border-[#DCE4DC] bg-[#F7F9F7] p-5">
            <div className="flex items-center gap-2">
              <ShieldAlert
                size={19}
                className="text-[#1E5A3B]"
              />
              <h2 className="text-sm font-bold">
                Safety &amp; application
              </h2>
            </div>

            {product.safetyInstructions ? (
              <p className="mt-3 text-sm leading-6 text-[#58695D]">
                {product.safetyInstructions}
              </p>
            ) : (
              <p className="mt-3 text-sm leading-6 text-[#58695D]">
                Follow the manufacturer&apos;s approved
                product label and safety instructions.
                Application directions are not available
                in this catalogue record.
              </p>
            )}

            <p className="mt-2 text-xs text-[#718075]">
              Do not rely on automatically generated
              agricultural chemical dosage instructions.
            </p>
          </div>

          {/* Quantity */}
          {!unavailable && (
            <label className="block max-w-[160px] space-y-2">
              <span className="block text-sm font-semibold">
                Quantity
              </span>
              <input
                type="number"
                min="1"
                step="1"
                max={product.stock}
                value={quantity}
                onChange={(event) =>
                  setQuantity(Number(event.target.value))
                }
                className="h-11 w-full rounded-lg border border-[#DCE4DC] px-3 text-sm outline-none focus:border-[#1E5A3B]"
              />
            </label>
          )}

          {/* Actions */}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={unavailable}
              onClick={handleAddToCart}
              className="inline-flex h-11 min-w-[165px] items-center justify-center gap-2 rounded-lg bg-[#1E5A3B] px-5 text-sm font-semibold text-white transition hover:bg-[#174A31] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ShoppingCart size={17} />
              Add to cart
            </button>

            <a
              href={getWhatsAppLink(settings, `Assalam o Alaikum, I want to ask about ${displayName} (${product.sku}).`)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center rounded-lg border border-[#DCE4DC] px-5 text-sm font-semibold text-[#1E5A3B] hover:bg-[#F2F5F0]"
            >
              Ask on WhatsApp
            </a>
          </div>

          {message && (
            <p
              role="status"
              className="flex items-center gap-2 text-sm text-[#1E5A3B]"
            >
              <CheckCircle2 size={17} />
              {message}
            </p>
          )}

          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}

          <p className="text-xs leading-5 text-[#87948A]">
            Cart quantities are provisional. Actual
            stock, batch eligibility and final order
            availability require backend verification.
          </p>
        </section>
      </div>
    </main>
  );
}