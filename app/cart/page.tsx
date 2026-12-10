"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import useCartStorage from "../hooks/cartStorage/useCartStorage";
import { toast, ToastContainer } from 'react-toastify';
import { useLoyalty } from "@/components/loyalty/useLoyalty";
import { CartItemType, CartStorageType } from "@/types/hook/cartStorage/cartStorage";

type PromoResult = {
  code: string;
  type: string;
  discount: number;
  subtotal: number;
  total: number;
};

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export default function CartPage() {
  const { getCart, removeItem, clearCartStorage } = useCartStorage();
  const [loading, setLoading] = useState(false);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((s) => setSignedIn(Boolean(s?.user)))
      .catch(() => setSignedIn(false));
  }, []);

  const [cart, setCart] = useState<CartStorageType | undefined>(undefined);

  useEffect(() => {
    setCart(getCart());
  }, [orderId]);
  const items = cart?.items || [];
  const total = cart?.total;
  const subtotal = total?.subtotal ?? 0;

  const formRef = useRef<HTMLFormElement>(null);
  const [promoInput, setPromoInput] = useState("");
  const [promoCode, setPromoCode] = useState<string | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [promoBusy, setPromoBusy] = useState(false);
  const [promoResult, setPromoResult] = useState<PromoResult | null>(null);

  const validatePromo = useCallback(
    async (code: string, amount: number) => {
      const phone = (
        formRef.current?.elements.namedItem("phone") as HTMLInputElement | null
      )?.value?.trim();
      setPromoBusy(true);
      try {
        const res = await fetch("/api/promo/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code,
            subtotal: amount,
            ...(phone ? { phone } : {}),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          setPromoResult(data as PromoResult);
          setPromoError(null);
        } else {
          setPromoResult(null);
          setPromoCode(null);
          setPromoError(data?.error || "Could not apply this code.");
        }
      } catch {
        setPromoResult(null);
        setPromoCode(null);
        setPromoError("Could not apply this code. Please try again.");
      } finally {
        setPromoBusy(false);
      }
    },
    []
  );

  useEffect(() => {
    if (promoCode && subtotal > 0) validatePromo(promoCode, subtotal);
  }, [promoCode, subtotal, validatePromo]);

  function applyPromo() {
    const code = promoInput.trim();
    if (!code) {
      removePromo();
      return;
    }
    setPromoError(null);
    setPointsInput("");
    if (code === promoCode) {
      validatePromo(code, subtotal);
    } else {
      setPromoResult(null);
      setPromoCode(code);
    }
  }

  function removePromo() {
    setPromoCode(null);
    setPromoResult(null);
    setPromoError(null);
    setPromoInput("");
  }

  const { loading: loyaltyLoading, info: loyalty } = useLoyalty(signedIn, orderId);
  const [pointsInput, setPointsInput] = useState("");
  const loyaltyActive = signedIn && Boolean(loyalty?.enabled);
  const pointValue = loyalty?.pointValue ?? 0;
  const minPoints = loyalty?.minRedeemPoints ?? 0;
  const balance = loyalty?.balance ?? 0;
  const maxPoints =
    pointValue > 0
      ? Math.min(balance, Math.floor(round2(subtotal) / pointValue + 1e-9))
      : 0;
  const promoApplied = Boolean(promoCode);
  const pointsBlockedReason =
    promoApplied
      ? "Points can't be combined with a promo code. Remove the code to use points."
      : balance < minPoints
        ? `You need at least ${minPoints} points to redeem. You have ${balance}.`
        : maxPoints < minPoints
          ? `Your order is too small to redeem the minimum of ${minPoints} points.`
          : null;
  const pointsDisabled = pointsBlockedReason !== null;
  const parsedPoints = pointsInput === "" ? 0 : parseInt(pointsInput, 10);
  const pointsToUse = pointsDisabled || !Number.isFinite(parsedPoints) ? 0 : parsedPoints;
  const pointsBelowMin = pointsToUse > 0 && pointsToUse < minPoints;
  const pointsDiscount = pointsToUse > 0 ? round2(pointsToUse * pointValue) : 0;

  function changePoints(raw: string) {
    const digits = raw.replace(/\D/g, "");
    if (digits === "") {
      setPointsInput("");
      return;
    }
    setPointsInput(String(Math.min(parseInt(digits, 10), maxPoints)));
  }

  useEffect(() => {
    if (promoApplied) setPointsInput("");
  }, [promoApplied]);

  const discount = promoResult ? promoResult.discount : 0;
  const displayTotal = promoResult
    ? promoResult.total
    : round2(Math.max(0, subtotal - pointsDiscount));
  const pointsPending = signedIn && loyaltyLoading;

  async function handleCheckout(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setOrderId(null);

    const form = e.currentTarget;
    const type = (form.elements.namedItem("type") as HTMLSelectElement).value;
    const name = (form.elements.namedItem("name") as HTMLInputElement).value;
    const phone = (form.elements.namedItem("phone") as HTMLInputElement).value;
    const email = (form.elements.namedItem("email") as HTMLInputElement).value;
    const address = (form.elements.namedItem("address") as HTMLInputElement)
      .value;
    const notes = (form.elements.namedItem("notes") as HTMLTextAreaElement)
      .value;

    if (items.length === 0) {
      setError("Your cart is empty.");
      return;
    }
    if (pointsPending || pointsBelowMin) return;

    setLoading(true);
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type,
        name,
        phone,
        email,
        address: type === "delivery" ? address : undefined,
        notes,
        promoCode: promoResult ? promoResult.code : undefined,
        redeemPoints: pointsToUse > 0 ? pointsToUse : undefined,
        items: items.map((i) => ({
          itemId: i.itemId,
          name: i.name,
          quantity: i.quantity,
          price: i.price,
          notes: i.notes,
        })),
      }),
    });

    const data = await res.json();
    setLoading(false);

    if (!res.ok) {
      setError(data.error || "Failed to place order");
      return;
    }

    setOrderId(data.id);
    form.reset();
    removePromo();
    setPointsInput("");
    clearCartStorage();
    return toast.success('order submitted');
  }

  const removeHandler = (item: CartItemType) => {
    if (!item) return;

    try {
      removeItem(item);
      setCart(getCart());
      return toast.error(`${item.quantity} ${item.name} removed`);
    } catch (error) {
      
    }
  }


  return (
    <>
    <ToastContainer />
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Your Cart</h1>

      {items.length === 0 && !orderId && (
        <p className="text-sm text-slate-600">Your cart is empty.</p>
      )}

      {orderId && (
        <div className="bg-green-50 border border-green-200 text-green-800 text-sm rounded-xl p-3">
          Order placed successfully! Your order ID is <b>{orderId}</b>.
          {signedIn && (
            <>
              {" "}
              <Link href="/orders" className="underline font-medium">
                View your orders
              </Link>
            </>
          )}
        </div>
      )}

      {items.length > 0 && (
        <div className="grid gap-6 md:grid-cols-[2fr,1.5fr]">
          <div className="bg-white border rounded-xl p-4 space-y-3">
            {items.map((item, idx) => (
              <div
                key={idx}
                className="flex items-start justify-between gap-2 text-sm border-b last:border-b-0 pb-3 last:pb-0"
              >
                <div>
                  <p className="font-medium">{item.name}</p>
                  <p className="text-xs text-slate-500">
                    Qty: {item.quantity} • Base: ${item.price ? item.price.toFixed(2) : 0}
                  </p>
                  <p className="text-xs text-slate-500">
                    Line total: ${item.price.toFixed(2)}
                  </p>
                </div>
                <button
                  onClick={() => removeHandler(item)}
                  className="text-xs text-red-600 hover:underline"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>

          <form
            ref={formRef}
            onSubmit={handleCheckout}
            className="bg-white border rounded-xl p-4 space-y-4 text-sm"
          >
            <h2 className="font-semibold">Checkout</h2>

            <div className="space-y-1">
              <label>Order Type</label>
              <select
                name="type"
                className="w-full border rounded-lg px-3 py-2 text-sm"
                defaultValue="pickup"
              >
                <option value="pickup">Pickup</option>
                <option value="delivery">Delivery</option>
                <option value="dine-in">Dine-in</option>
              </select>
            </div>

            <div className="space-y-1">
              <label>Name</label>
              <input
                name="name"
                className="w-full border rounded-lg px-3 py-2 text-sm"
                required
              />
            </div>
            <div className="space-y-1">
              <label>Phone</label>
              <input
                name="phone"
                className="w-full border rounded-lg px-3 py-2 text-sm"
                required
              />
            </div>
            <div className="space-y-1">
              <label>Email (optional)</label>
              <input
                name="email"
                type="email"
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label>Delivery Address (only if delivery)</label>
              <input
                name="address"
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label>Notes (optional)</label>
              <textarea
                name="notes"
                rows={3}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="promo-code">Promo code</label>
              <div className="flex gap-2">
                <input
                  id="promo-code"
                  name="promo"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      applyPromo();
                    }
                  }}
                  autoComplete="off"
                  aria-describedby={promoError ? "promo-error" : undefined}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={applyPromo}
                  disabled={promoBusy}
                  className="rounded-full border px-4 py-2 text-sm font-medium hover:bg-muted disabled:opacity-60"
                >
                  Apply
                </button>
                {promoCode && (
                  <button
                    type="button"
                    onClick={removePromo}
                    className="rounded-full border px-4 py-2 text-sm hover:bg-muted"
                  >
                    Remove code
                  </button>
                )}
              </div>
              {promoError && (
                <p
                  id="promo-error"
                  role="alert"
                  className="text-xs text-red-600"
                  data-testid="promo-error"
                >
                  {promoError}
                </p>
              )}
            </div>

            {!signedIn && (
              <p className="text-xs text-muted-foreground" data-testid="cart-signin-hint">
                <Link href="/auth/signin?callbackUrl=/cart" className="underline font-medium">
                  Sign in
                </Link>{" "}
                to earn points on this order.
              </p>
            )}

            {loyaltyActive && (
              <div className="space-y-1">
                <label htmlFor="use-points">
                  Use points (balance: {balance})
                </label>
                <input
                  id="use-points"
                  name="points"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={pointsInput}
                  onChange={(e) => changePoints(e.target.value)}
                  disabled={pointsDisabled}
                  autoComplete="off"
                  aria-describedby="points-note"
                  className="w-full border rounded-lg px-3 py-2 text-sm disabled:opacity-60"
                />
                <p
                  id="points-note"
                  className="text-xs text-muted-foreground"
                  data-testid="points-note"
                >
                  {pointsBlockedReason ??
                    `Minimum ${minPoints} points, up to ${maxPoints} on this order. Each point is worth $${pointValue.toFixed(2)}.`}
                </p>
                {pointsBelowMin && (
                  <p role="alert" className="text-xs text-destructive" data-testid="points-error">
                    Redeem at least {minPoints} points.
                  </p>
                )}
              </div>
            )}

            {pointsDiscount > 0 && !promoResult && (
              <div className="space-y-1" data-testid="cart-points-discount">
                <p className="flex justify-between">
                  <span>Subtotal</span>
                  <span>${subtotal.toFixed(2)}</span>
                </p>
                <p className="flex justify-between text-success">
                  <span>Points discount ({pointsToUse} points)</span>
                  <span>-${pointsDiscount.toFixed(2)}</span>
                </p>
              </div>
            )}

            {promoResult && (
              <div className="space-y-1" data-testid="cart-discount">
                <p className="flex justify-between">
                  <span>Subtotal</span>
                  <span>${subtotal.toFixed(2)}</span>
                </p>
                <p className="flex justify-between text-success">
                  <span>Discount ({promoResult.code})</span>
                  <span>-${discount.toFixed(2)}</span>
                </p>
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <p className="font-semibold" data-testid="cart-total">
                Total: ${displayTotal.toFixed(2)}
              </p>
              <button
                type="submit"
                disabled={loading || items.length === 0 || pointsPending || pointsBelowMin}
                className="rounded-full bg-primary text-white px-5 py-2 text-sm font-medium hover:bg-primary-hover disabled:opacity-60"
              >
                {loading ? "Placing order..." : "Place Order (Pay on pickup)"}
              </button>
            </div>

            {error && (
              <p className="text-xs text-red-600 mt-1">
                {error}
              </p>
            )}
          </form>
        </div>
      )}
    </div>
    </>
  );
}
