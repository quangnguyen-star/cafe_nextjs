"use client";

import { useState } from "react";

export type OrderStatus =
  | "NEW"
  | "CONFIRMED"
  | "PREPARING"
  | "READY"
  | "COMPLETED"
  | "CANCELLED";

export type OrderItemDto = {
  id?: string;
  name: string;
  quantity: number;
  price?: number;
};

export type OrderDto = {
  id: string;
  status: OrderStatus;
  items: OrderItemDto[];
  total: number;
  subtotal?: number | null;
  discountAmount?: number | null;
  promoCode?: string | null;
  pointsEarned?: number | null;
  pointsRedeemed?: number | null;
  createdAt: string;
};

const STATUS_LABEL: Record<OrderStatus, string> = {
  NEW: "New",
  CONFIRMED: "Confirmed",
  PREPARING: "Preparing",
  READY: "Ready",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export function OrderCard({
  order,
  onUpdated,
}: {
  order: OrderDto;
  onUpdated: (order: OrderDto) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function cancel() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel" }),
      });
      if (res.ok) {
        const updated = await res.json();
        onUpdated({ ...order, ...updated, status: updated.status ?? "CANCELLED" });
        setConfirming(false);
      } else if (res.status === 409) {
        setMessage("This order is already being prepared and can no longer be cancelled.");
        setConfirming(false);
      } else if (res.status === 404) {
        setMessage("We could not find this order.");
        setConfirming(false);
      } else {
        setMessage("Something went wrong. Please try again.");
      }
    } catch {
      setMessage("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <article
      className="bg-white border rounded-xl p-4 text-sm space-y-3"
      data-testid={`order-${order.id}`}
      aria-label={`Order ${order.id}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <time
          dateTime={order.createdAt}
          className="text-slate-600"
          data-testid={`order-created-${order.id}`}
        >
          {new Date(order.createdAt).toLocaleString()}
        </time>
        <span
          className="rounded-full border px-3 py-0.5 text-xs font-semibold"
          data-testid={`order-status-${order.id}`}
        >
          {STATUS_LABEL[order.status] ?? order.status}
        </span>
      </div>

      <ul className="space-y-1" data-testid={`order-items-${order.id}`}>
        {order.items.map((item, i) => (
          <li key={item.id ?? i} className="flex justify-between gap-2">
            <span>
              {item.quantity} x {item.name}
            </span>
            {item.price != null && (
              <span>${(item.price * item.quantity).toFixed(2)}</span>
            )}
          </li>
        ))}
      </ul>

      {order.discountAmount != null && order.discountAmount > 0 && (
        <div className="space-y-1">
          <div
            className="flex justify-between"
            data-testid={`order-subtotal-${order.id}`}
          >
            <span>Subtotal</span>
            <span>
              ${(order.subtotal ?? order.total + order.discountAmount).toFixed(2)}
            </span>
          </div>
          <div
            className="flex justify-between text-success"
            data-testid={`order-discount-${order.id}`}
          >
            <span>
              {(order.pointsRedeemed ?? 0) > 0
                ? "Points discount"
                : `Discount${order.promoCode ? ` (${order.promoCode})` : ""}`}
            </span>
            <span>-${order.discountAmount.toFixed(2)}</span>
          </div>
        </div>
      )}

      <div
        className="flex justify-between font-semibold"
        data-testid={`order-total-${order.id}`}
      >
        <span>Total</span>
        <span>${order.total.toFixed(2)}</span>
      </div>

      {(order.pointsEarned ?? 0) > 0 && (
        <p className="text-success" data-testid={`order-points-earned-${order.id}`}>
          +{order.pointsEarned} points earned
        </p>
      )}
      {(order.pointsRedeemed ?? 0) > 0 && (
        <p className="text-muted-foreground" data-testid={`order-points-used-${order.id}`}>
          {order.pointsRedeemed} points used
        </p>
      )}

      {message && (
        <p role="alert" className="text-red-700" data-testid={`order-error-${order.id}`}>
          {message}
        </p>
      )}

      {order.status === "NEW" && !confirming && (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="rounded-full border px-4 py-1.5 hover:bg-slate-100"
          data-testid={`order-cancel-${order.id}`}
        >
          Cancel order
        </button>
      )}
      {order.status === "NEW" && confirming && (
        <div
          role="group"
          aria-label="Confirm cancellation"
          className="flex flex-wrap items-center gap-2"
        >
          <span>Cancel this order?</span>
          <button
            type="button"
            onClick={cancel}
            disabled={busy}
            className="rounded-full border px-4 py-1.5 hover:bg-slate-100 disabled:opacity-50"
            data-testid={`order-cancel-confirm-${order.id}`}
          >
            Yes, cancel order
          </button>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            disabled={busy}
            className="rounded-full border px-4 py-1.5 hover:bg-slate-100"
            data-testid={`order-cancel-keep-${order.id}`}
          >
            Keep order
          </button>
        </div>
      )}
    </article>
  );
}
