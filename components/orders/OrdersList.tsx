"use client";

import { useCallback, useEffect, useState } from "react";
import { OrderCard, type OrderDto } from "./OrderCard";

const POLL_MS = 15000;

export function OrdersList() {
  const [orders, setOrders] = useState<OrderDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/orders", { cache: "no-store" });
      if (res.status === 401) {
        window.location.href = "/auth/signin?callbackUrl=/orders";
        return;
      }
      if (!res.ok) throw new Error("load failed");
      const data = await res.json();
      const list: OrderDto[] = Array.isArray(data) ? data : data.orders ?? [];
      list.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      setOrders(list);
      setError(null);
    } catch {
      setError("We could not load your orders. Please try again.");
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, POLL_MS);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  function handleUpdated(updated: OrderDto) {
    setOrders((prev) =>
      prev ? prev.map((o) => (o.id === updated.id ? { ...o, ...updated } : o)) : prev
    );
    setToast("Order cancelled.");
  }

  return (
    <div className="space-y-3">
      <div role="status" aria-live="polite" data-testid="orders-toast">
        {toast && (
          <p className="rounded-lg border bg-white px-3 py-2 text-sm">{toast}</p>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700" data-testid="orders-error">
          {error}
        </p>
      )}
      {orders === null && !error && (
        <p className="text-sm text-slate-600" data-testid="orders-loading">
          Loading your orders...
        </p>
      )}
      {orders !== null && orders.length === 0 && (
        <p className="text-sm text-slate-600" data-testid="orders-empty">
          No orders yet.
        </p>
      )}
      {orders?.map((order) => (
        <OrderCard key={order.id} order={order} onUpdated={handleUpdated} />
      ))}
    </div>
  );
}
