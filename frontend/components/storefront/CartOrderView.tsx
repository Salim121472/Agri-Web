"use client";

import {
  useMemo,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Minus,
  Plus,
  Trash2,
  ShoppingBag,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";

import {
  loadCart,
  saveCart,
  formatStorefrontPrice,
  isProductAvailable,
  type CartItem,
  type StorefrontProduct,
} from "@/data/storefront/storefront";
import { useStorefrontProducts } from "@/hooks/useProducts";
import { useBusinessSettings } from "@/hooks/useBusinessSettings";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { usePlaceOrderMutation } from "@/redux/services/ordersApi";
import {
  orderPaymentMethods,
  type FulfillmentType,
  type OnlineOrder,
  type OrderPaymentMethod,
} from "@/data/orders/orders";

type Fulfillment = FulfillmentType;

const inputClass =
  "h-11 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 text-sm text-[#192B20] outline-none focus:border-[#1E5A3B] focus:ring-2 focus:ring-[#1E5A3B]/10";

function getCatalogProduct(
  productId: string,
  catalog: StorefrontProduct[]
) {
  return catalog.find(
    (product) => product.id === productId
  );
}

function getCartProblem(
  cart: CartItem[],
  catalog: StorefrontProduct[]
): string | null {
  if (cart.length === 0) {
    return "Your cart is empty.";
  }

  for (const item of cart) {
    const product = getCatalogProduct(item.productId, catalog);

    if (!product || !isProductAvailable(product)) {
      return `${item.name} is not currently available in the catalog.`;
    }

    if (
      !Number.isSafeInteger(item.quantity) ||
      item.quantity <= 0
    ) {
      return `Invalid quantity for ${item.name}.`;
    }

    if (item.quantity > product.stock) {
      return product.stock > 0
        ? `Only ${product.stock} of ${item.name} can be ordered right now.`
        : `${item.name} is out of stock. Please remove it.`;
    }
  }

  return null;
}

export default function CartOrderView() {
  const catalog = useStorefrontProducts();
  // POST /api/public/orders
  const [placeOrder, { isLoading: placing }] = usePlaceOrderMutation();
  const settings = useBusinessSettings();
  // Rendered in the browser only (see the cart page), so the saved cart can be read directly.
  const [cart, setCart] = useState<CartItem[]>(loadCart);
  const ready = true;

  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [fulfillment, setFulfillment] =
    useState<Fulfillment>("Pickup");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [email, setEmail] = useState("");
  const [paymentMethod, setPaymentMethod] =
    useState<OrderPaymentMethod>("COD");

  const [error, setError] = useState("");
  const [confirmation, setConfirmation] =
    useState<OnlineOrder | null>(null);

  const subtotal = useMemo(
    () =>
      cart.reduce(
        (sum, item) =>
          sum + item.price * item.quantity,
        0
      ),
    [cart]
  );

  const cartProblem = getCartProblem(cart, catalog);

  function updateCart(nextCart: CartItem[]) {
    setCart(nextCart);
    saveCart(nextCart);
    setError("");
    setConfirmation(null);
  }

  function changeQuantity(
    productId: string,
    change: number
  ) {
    const item = cart.find(
      (record) => record.productId === productId
    );

    if (!item) return;

    const nextQuantity = item.quantity + change;

    if (nextQuantity < 1) {
      updateCart(
        cart.filter(
          (record) => record.productId !== productId
        )
      );
      return;
    }

    const product = getCatalogProduct(productId, catalog);

    if (!product || nextQuantity > product.stock) {
      setError(
        "That quantity is more than we can supply right now."
      );
      return;
    }

    updateCart(
      cart.map((record) =>
        record.productId === productId
          ? { ...record, quantity: nextQuantity }
          : record
      )
    );
  }

  function removeItem(productId: string) {
    updateCart(
      cart.filter(
        (item) => item.productId !== productId
      )
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setConfirmation(null);

    if (!ready || placing) return;

    const problem = getCartProblem(cart, catalog);

    if (problem) {
      setError(problem);
      return;
    }

    if (customerName.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }

    if (!/^\+?[0-9\s()-]{7,20}$/.test(phone.trim())) {
      setError("Please enter a valid phone number.");
      return;
    }

    if (
      email.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ) {
      setError("Please enter a valid email address or leave it empty.");
      return;
    }

    if (
      fulfillment === "Delivery" &&
      deliveryAddress.trim().length < 10
    ) {
      setError(
        "Please enter a complete delivery address."
      );
      return;
    }

    // The cart can be days old. The order uses today's prices, so the customer must see them first.
    const updatedCart = cart.map((item) => ({
      ...item,
      price: getCatalogProduct(item.productId, catalog)?.price ?? item.price,
    }));
    const changed = updatedCart.filter((item, index) => item.price !== cart[index].price);
    if (changed.length > 0) {
      updateCart(updatedCart);
      setError(
        `The price has changed: ${changed
          .map((item) => `${item.name} is now ${formatStorefrontPrice(item.price)}`)
          .join(", ")}. Please check your order and place it again.`
      );
      return;
    }

    // The API checks the stock again, reserves it for this order and gives the order number.
    let order: OnlineOrder;
    try {
      order = await placeOrder({
        customerName: customerName.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        address:
          fulfillment === "Delivery"
            ? deliveryAddress.trim()
            : undefined,
        fulfillment,
        paymentMethod,
        notes: notes.trim() || undefined,
        items: cart.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
        })),
      }).unwrap();
    } catch (orderError) {
      setError(getApiErrorMessage(orderError));
      return;
    }

    // The order now exists, so empty the cart to avoid duplicate orders.
    updateCart([]);
    setCustomerName("");
    setPhone("");
    setEmail("");
    setDeliveryAddress("");
    setNotes("");
    setConfirmation(order);
  }

  return (
    <main className="mx-auto w-full max-w-[1300px] px-4 pb-20 pt-9 sm:px-7 lg:px-9">
      <div className="mb-7">
        <Link
          href="/shop"
          className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-[#1E5A3B] hover:underline"
        >
          <ArrowLeft size={16} />
          Continue shopping
        </Link>

        <h1 className="text-[28px] font-bold tracking-tight text-[#192B20]">
          Your cart &amp; order
        </h1>

        <p className="mt-2 text-sm text-[#718075]">
          Review your products and choose delivery or store
          pickup.
        </p>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Cart items */}
        <section className="min-w-0 overflow-hidden rounded-xl border border-[#DCE4DC] bg-white">
          <div className="border-b border-[#EDF0EC] px-5 py-4">
            <h2 className="text-lg font-semibold text-[#192B20]">
              Your cart
            </h2>
          </div>

          {!ready ? (
            <p className="p-8 text-sm text-[#718075]">
              Loading cart...
            </p>
          ) : cart.length === 0 ? (
            <div className="flex flex-col items-center px-5 py-16 text-center">
              <ShoppingBag
                size={43}
                className="text-[#83A68D]"
              />
              <h3 className="mt-4 text-lg font-semibold">
                Your cart is empty
              </h3>
              <p className="mt-2 text-sm text-[#718075]">
                Browse agricultural products to get started.
              </p>
              <Link
                href="/shop"
                className="mt-5 rounded-lg bg-[#1E5A3B] px-5 py-3 text-sm font-semibold text-white"
              >
                Browse products
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[490px] text-left">
                <thead className="bg-[#F5F7F5]">
                  <tr>
                    <th className="px-4 py-4 text-xs font-semibold text-[#68776C]">
                      Product
                    </th>
                    <th className="px-4 py-4 text-xs font-semibold text-[#68776C]">
                      Qty
                    </th>
                    <th className="px-4 py-4 text-xs font-semibold text-[#68776C]">
                      Price
                    </th>
                    <th className="px-4 py-4 text-xs font-semibold text-[#68776C]">
                      Total
                    </th>
                    <th className="px-4 py-4 text-xs font-semibold text-[#68776C]">
                      Action
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {cart.map((item) => (
                    <tr
                      key={item.productId}
                      className="border-t border-[#EDF0EC]"
                    >
                      <td className="px-4 py-6">
                        <Link
                          href={`/shop/${encodeURIComponent(item.productId)}`}
                          className="text-sm font-semibold text-[#1E5A3B] hover:underline"
                        >
                          {item.name}
                        </Link>
                      </td>

                      <td className="px-4 py-6">
                        <div className="inline-flex items-center overflow-hidden rounded-lg border border-[#DCE4DC]">
                          <button
                            type="button"
                            onClick={() =>
                              changeQuantity(item.productId, -1)
                            }
                            aria-label={`Decrease ${item.name} quantity`}
                            className="p-2 hover:bg-[#F3F7F3]"
                          >
                            <Minus size={15} />
                          </button>

                          <span className="min-w-8 text-center text-sm font-semibold">
                            {item.quantity}
                          </span>

                          <button
                            type="button"
                            onClick={() =>
                              changeQuantity(item.productId, 1)
                            }
                            aria-label={`Increase ${item.name} quantity`}
                            className="p-2 hover:bg-[#F3F7F3]"
                          >
                            <Plus size={15} />
                          </button>
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-4 py-6 text-sm">
                        {formatStorefrontPrice(item.price)}
                      </td>

                      <td className="whitespace-nowrap px-4 py-6 text-sm font-semibold">
                        {formatStorefrontPrice(
                          item.price * item.quantity
                        )}
                      </td>

                      <td className="px-4 py-6">
                        <button
                          type="button"
                          onClick={() =>
                            removeItem(item.productId)
                          }
                          aria-label={`Remove ${item.name}`}
                          className="rounded-lg p-2 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 size={17} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Customer order form */}
        <section className="rounded-xl border border-[#DCE4DC] bg-[#F7F9F7] p-5">
          <h2 className="text-lg font-semibold text-[#192B20]">
            Order summary
          </h2>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <label className="block">
              <span className="mb-2 block text-xs font-semibold text-[#68776C]">
                Customer name *
              </span>
              <input
                required
                maxLength={150}
                autoComplete="name"
                value={customerName}
                onChange={(event) =>
                  setCustomerName(event.target.value)
                }
                className={inputClass}
                placeholder="Enter your name"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-xs font-semibold text-[#68776C]">
                Phone *
              </span>
              <input
                required
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(event) =>
                  setPhone(event.target.value)
                }
                className={inputClass}
                placeholder="0300 1234567"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-xs font-semibold text-[#68776C]">
                Email (optional)
              </span>
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) =>
                  setEmail(event.target.value)
                }
                className={inputClass}
                placeholder="you@example.com"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-xs font-semibold text-[#68776C]">
                Fulfillment *
              </span>
              <select
                value={fulfillment}
                onChange={(event) => {
                  setFulfillment(
                    event.target.value as Fulfillment
                  );
                  setConfirmation(null);
                }}
                className={inputClass}
              >
                <option value="Pickup">Store pickup</option>
                <option value="Delivery">Delivery</option>
              </select>
            </label>

            {fulfillment === "Delivery" && (
              <label className="block">
                <span className="mb-2 block text-xs font-semibold text-[#68776C]">
                  Delivery address *
                </span>
                <textarea
                  required
                  minLength={10}
                  rows={3}
                  value={deliveryAddress}
                  onChange={(event) =>
                    setDeliveryAddress(event.target.value)
                  }
                  className="w-full rounded-lg border border-[#DCE4DC] bg-white p-3 text-sm outline-none focus:border-[#1E5A3B]"
                  placeholder="House, street, area and city"
                />
              </label>
            )}

            <fieldset className="space-y-2">
              <legend className="mb-2 block text-xs font-semibold text-[#68776C]">
                Payment method *
              </legend>
              {orderPaymentMethods.map((option) => (
                <label
                  key={option.value}
                  className={`flex cursor-pointer items-start gap-3 rounded-lg border bg-white p-3 ${
                    paymentMethod === option.value
                      ? "border-[#1E5A3B]"
                      : "border-[#DCE4DC]"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value={option.value}
                    checked={paymentMethod === option.value}
                    onChange={() => setPaymentMethod(option.value)}
                    className="mt-0.5 accent-[#1E5A3B]"
                  />
                  <span>
                    <span className="block text-xs font-semibold text-[#192B20]">
                      {option.label}
                    </span>
                    <span className="block text-[11px] text-[#718075]">
                      {option.help}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>

            <label className="block">
              <span className="mb-2 block text-xs font-semibold text-[#68776C]">
                Order notes (optional)
              </span>
              <textarea
                rows={2}
                maxLength={500}
                value={notes}
                onChange={(event) =>
                  setNotes(event.target.value)
                }
                className="w-full rounded-lg border border-[#DCE4DC] bg-white p-3 text-sm outline-none focus:border-[#1E5A3B]"
                placeholder="Any additional instructions"
              />
            </label>

            <div className="space-y-3 border-t border-[#DCE4DC] pt-5">
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#718075]">
                  Product subtotal
                </span>
                <strong>
                  {formatStorefrontPrice(subtotal)}
                </strong>
              </div>

              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="text-[#718075]">
                  Delivery charges
                </span>
                <span className="font-semibold">
                  {fulfillment === "Pickup"
                    ? "Not applicable"
                    : `About ${formatStorefrontPrice(settings.defaultDeliveryFee)} (confirmed by the shop)`}
                </span>
              </div>

              <div className="flex items-center justify-between border-t border-[#DCE4DC] pt-4">
                <span className="font-semibold">
                  Estimated subtotal
                </span>
                <span className="text-xl font-bold text-[#192B20]">
                  {formatStorefrontPrice(subtotal)}
                </span>
              </div>
            </div>

            {cartProblem && cart.length > 0 && (
              <p
                role="alert"
                className="flex gap-2 text-xs text-[#A66A14]"
              >
                <AlertCircle size={16} className="shrink-0" />
                {cartProblem}
              </p>
            )}

            {error && (
              <p role="alert" className="text-xs text-red-600">
                {error}
              </p>
            )}

            {confirmation && (
              <div
                role="status"
                className="rounded-lg border border-[#CFE4D2] bg-[#E8F3EA] p-4 text-xs text-[#1E5A3B]"
              >
                <div className="flex items-start gap-2">
                  <CheckCircle2 size={17} className="shrink-0" />
                  <div className="space-y-1">
                    <p className="text-sm font-bold">
                      Order {confirmation.orderNumber} received
                    </p>
                    <p>
                      We will check stock and confirm your order by phone.
                      {confirmation.paymentMethod === "COD"
                        ? " Pay when you receive it."
                        : " Payment instructions follow after confirmation."}
                    </p>
                    <p>Keep your order number to track it.</p>
                    <Link
                      href={`/track?order=${encodeURIComponent(confirmation.orderNumber)}`}
                      className="inline-block font-semibold underline"
                    >
                      Track this order
                    </Link>
                  </div>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={!ready || placing || cart.length === 0}
              className="h-11 w-full rounded-lg bg-[#1E5A3B] px-4 text-sm font-semibold text-white hover:bg-[#174A31] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Place order
            </button>

            <p className="text-xs leading-5 text-[#718075]">
              Your items are held for you once the order is
              placed. The shop confirms stock, delivery fee
              and payment before preparing the order.
            </p>
          </form>
        </section>
      </div>
    </main>
  );
}