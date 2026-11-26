"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  ShoppingCart,
  Menu,
  X,
  Trash2,
  Search,
} from "lucide-react";

import {
  loadCart,
  saveCart,
  formatStorefrontPrice,
  type CartItem,
} from "@/data/storefront/storefront";
import { useBusinessSettings } from "@/hooks/useBusinessSettings";

const navLinks = [
  { label: "Home", href: "/" },
  { label: "Shop", href: "/shop" },
  { label: "Categories", href: "/#categories" },
  { label: "Track order", href: "/track" },
  { label: "Contact", href: "/contact" },
];

export default function StorefrontHeader() {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [showCart, setShowCart] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const router = useRouter();
  const [query, setQuery] = useState("");
  const settings = useBusinessSettings();


  useEffect(() => {
    function refreshCart() {
      setCart(loadCart());
    }

    refreshCart();

    window.addEventListener(
      "agribusiness-cart-updated",
      refreshCart
    );
    window.addEventListener("storage", refreshCart);

    return () => {
      window.removeEventListener(
        "agribusiness-cart-updated",
        refreshCart
      );
      window.removeEventListener(
        "storage",
        refreshCart
      );
    };
  }, []);

  const cartCount = cart.reduce(
    (sum, item) => sum + item.quantity,
    0
  );

  const total = cart.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = query.trim();
    setShowMenu(false);
    router.push(term ? `/shop?q=${encodeURIComponent(term)}` : "/shop");
  }
  function removeItem(productId: string) {
    saveCart(
      cart.filter(
        (item) => item.productId !== productId
      )
    );
  }

  return (
    <>
      <header className="relative z-20 border-b border-[#EDF0EA] bg-white">
        <div className="mx-auto flex min-h-[78px] max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-7">
          <Link
            href="/"
            className="flex items-center gap-2 text-lg font-bold uppercase text-[#1E5A3B]"
          >
            {settings.logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- the logo path or URL comes from Business Settings
              <img src={settings.logoUrl} alt="" className="h-9 w-auto max-w-[120px] object-contain" />
            )}
            {settings.shopName}
          </Link>

          {navLinks.map((link) => (
            <Link key={link.label} href={link.href} className="hover:text-[#1E5A3B]">
              {link.label}
            </Link>
          ))}

          <div className="flex items-center gap-3">

            <form onSubmit={handleSearch} role="search" className="relative hidden md:block">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8E9A8F]" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search products"
                aria-label="Search products"
                className="h-10 w-56 rounded-lg border border-[#DCE4DC] bg-[#F8FAF7] pl-9 pr-3 text-xs outline-none focus:border-[#1E5A3B]"
              />
            </form>
            <button
              type="button"
              onClick={() => setShowCart(true)}
              aria-label={`Open cart, ${cartCount} items`}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1E5A3B] px-4 text-xs font-semibold text-white"
            >
              <ShoppingCart size={16} />
              Cart ({cartCount})
            </button>

            <button
              type="button"
              aria-label="Toggle navigation"
              aria-expanded={showMenu}
              onClick={() => setShowMenu(!showMenu)}
              className="rounded-lg border border-[#DCE4DC] p-2 lg:hidden"
            >
              {showMenu ? (
                <X size={20} />
              ) : (
                <Menu size={20} />
              )}
            </button>
          </div>
        </div>

        {showMenu && (
          <nav className="flex flex-col gap-4 border-t border-[#EDF0EA] px-5 py-5 text-sm lg:hidden">
            <form onSubmit={handleSearch} role="search" className="md:hidden">
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search products"
                aria-label="Search products"
                className="h-10 w-full rounded-lg border border-[#DCE4DC] bg-[#F8FAF7] px-3 text-sm outline-none focus:border-[#1E5A3B]"
              />
            </form>

            {[...navLinks, { label: "Your cart", href: "/cart" }].map((link) => (
              <Link key={link.label} href={link.href} onClick={() => setShowMenu(false)}>
                {link.label}
              </Link>
            ))}
          </nav>
        )}
      </header>

      {showCart && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <button
            type="button"
            aria-label="Close cart"
            onClick={() => setShowCart(false)}
            className="absolute inset-0"
          />

          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Shopping cart"
            className="relative z-10 flex h-full w-full max-w-[420px] flex-col bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-[#192820]">
                Your cart
              </h2>

              <button
                type="button"
                onClick={() => setShowCart(false)}
                aria-label="Close cart"
              >
                <X size={21} />
              </button>
            </div>

            <div className="mt-6 flex-1 space-y-4 overflow-y-auto">
              {cart.length === 0 ? (
                <p className="text-sm text-[#718075]">
                  Your cart is empty.
                </p>
              ) : (
                cart.map((item) => (
                  <div
                    key={item.productId}
                    className="flex items-start justify-between gap-3 border-b border-[#EDF0EA] pb-4"
                  >
                    <div>
                      <p className="text-sm font-semibold">
                        {item.name}
                      </p>

                      <p className="mt-1 text-xs text-[#718075]">
                        Qty: {item.quantity}
                      </p>

                      <p className="mt-2 text-sm font-semibold text-[#1E5A3B]">
                        {formatStorefrontPrice(
                          item.price * item.quantity
                        )}
                      </p>
                    </div>

                    <button
                      type="button"
                      aria-label={`Remove ${item.name}`}
                      onClick={() =>
                        removeItem(item.productId)
                      }
                      className="p-2 text-red-600"
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="border-t border-[#EDF0EA] pt-5">
              <div className="flex justify-between text-base font-bold">
                <span>Subtotal</span>
                <span>
                  {formatStorefrontPrice(total)}
                </span>
              </div>

              <p className="mt-3 text-xs leading-5 text-[#718075]">
                Product prices and availability are
                provisional until verified.
              </p>

              <Link
                href="/cart"
                onClick={() => setShowCart(false)}
                className="mt-5 flex h-11 w-full items-center justify-center rounded-lg bg-[#1E5A3B] text-sm font-semibold text-white hover:bg-[#174A31]"
              >
                View cart &amp; order
              </Link>

              <Link
                href="/shop"
                onClick={() => setShowCart(false)}
                className="mt-3 flex h-11 w-full items-center justify-center rounded-lg border border-[#DCE4DC] text-sm font-semibold text-[#1E5A3B]"
              >
                Continue shopping
              </Link>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}