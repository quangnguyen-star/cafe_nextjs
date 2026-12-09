"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast, ToastContainer } from "react-toastify";

const STATUSES = [
  "NEW",
  "CONFIRMED",
  "PREPARING",
  "READY",
  "COMPLETED",
  "CANCELLED",
];

export default function OrderControls({
  id,
  status,
}: {
  id: string;
  status: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const closed = status === "COMPLETED" || status === "CANCELLED";

  async function update(body: { status: string } | { action: "cancel" }) {
    setBusy(true);
    try {
      const res = await fetch(`/api/orders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Failed to update order");
        return;
      }
      toast.success("Order updated");
      router.refresh();
    } catch {
      toast.error("Failed to update order");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 pt-2">
      <ToastContainer />
      <label htmlFor={`status-${id}`} className="text-xs text-slate-500">
        Status
      </label>
      <select
        id={`status-${id}`}
        aria-label={`Order status for ${id}`}
        data-testid={`status-select-${id}`}
        value={status}
        disabled={busy}
        onChange={(e) => update({ status: e.target.value })}
        className="border rounded-lg px-2 py-1 text-xs"
      >
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
      <button
        type="button"
        aria-label={`Cancel order ${id}`}
        data-testid={`cancel-order-${id}`}
        disabled={busy || closed}
        onClick={() => update({ action: "cancel" })}
        className="rounded-full border border-red-300 text-red-600 px-3 py-1 text-xs hover:bg-red-50 disabled:opacity-50"
      >
        Cancel
      </button>
    </div>
  );
}
