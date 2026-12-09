"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { toast, ToastContainer } from "react-toastify";
import type { PromoRow } from "@/lib/promo-admin";

const emptyForm = {
  code: "",
  type: "PERCENT",
  value: "",
  expiresAt: "",
  minOrderAmount: "",
  maxUses: "",
  perCustomerLimit: "",
};

const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

const numOrNull = (s: string) => (s.trim() === "" ? null : Number(s));

function describe(p: PromoRow) {
  return p.type === "PERCENT" ? `${p.value}% off` : `$${p.value.toFixed(2)} off`;
}

function statusOf(p: PromoRow) {
  if (!p.active) return "Inactive";
  if (p.expiresAt && new Date(p.expiresAt).getTime() <= Date.now()) return "Expired";
  if (p.maxUses != null && p.usedCount >= p.maxUses) return "Used up";
  return "Active";
}

export default function PromoManager({ promos }: { promos: PromoRow[] }) {
  const router = useRouter();
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const set = (key: keyof typeof emptyForm, value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function send(url: string, method: string, body: unknown, okMessage: string) {
    setBusy(true);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Request failed");
        return false;
      }
      toast.success(okMessage);
      router.refresh();
      return true;
    } catch {
      toast.error("Request failed");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function startEdit(p: PromoRow) {
    setEditingId(p.id);
    setForm({
      code: p.code,
      type: p.type,
      value: String(p.value),
      expiresAt: p.expiresAt ? toLocalInput(p.expiresAt) : "",
      minOrderAmount: p.minOrderAmount != null ? String(p.minOrderAmount) : "",
      maxUses: p.maxUses != null ? String(p.maxUses) : "",
      perCustomerLimit: p.perCustomerLimit != null ? String(p.perCustomerLimit) : "",
    });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm);
  }

  async function onDelete(p: PromoRow) {
    await send(`/api/admin/promos/${p.id}`, "DELETE", undefined, "Promo code deleted");
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    const ok = await send(
      editingId ? `/api/admin/promos/${editingId}` : "/api/admin/promos",
      editingId ? "PATCH" : "POST",
      {
        code: form.code,
        type: form.type,
        value: Number(form.value),
        expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
        minOrderAmount: numOrNull(form.minOrderAmount),
        maxUses: numOrNull(form.maxUses),
        perCustomerLimit: numOrNull(form.perCustomerLimit),
      },
      editingId ? "Promo code updated" : "Promo code created"
    );
    if (ok) cancelEdit();
  }

  const input = "w-full rounded border px-2 py-1 text-sm";
  const label = "block text-xs text-slate-600";

  return (
    <div className="space-y-6">
      <ToastContainer />
      <form
        onSubmit={onCreate}
        className="bg-white border rounded-xl p-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        data-testid="promo-form"
      >
        <div>
          <label htmlFor="promo-code" className={label}>Code</label>
          <input id="promo-code" className={input} value={form.code} required
            onChange={(e) => set("code", e.target.value)} />
        </div>
        <div>
          <label htmlFor="promo-type" className={label}>Type</label>
          <select id="promo-type" className={input} value={form.type}
            onChange={(e) => set("type", e.target.value)}>
            <option value="PERCENT">Percent</option>
            <option value="FIXED">Fixed amount</option>
          </select>
        </div>
        <div>
          <label htmlFor="promo-value" className={label}>
            {form.type === "PERCENT" ? "Percent off" : "Amount off ($)"}
          </label>
          <input id="promo-value" type="number" step="0.01" min="0" className={input}
            value={form.value} required onChange={(e) => set("value", e.target.value)} />
        </div>
        <div>
          <label htmlFor="promo-expires" className={label}>Expires</label>
          <input id="promo-expires" type="datetime-local" className={input}
            value={form.expiresAt} onChange={(e) => set("expiresAt", e.target.value)} />
        </div>
        <div>
          <label htmlFor="promo-min" className={label}>Minimum order ($)</label>
          <input id="promo-min" type="number" step="0.01" min="0" className={input}
            value={form.minOrderAmount} onChange={(e) => set("minOrderAmount", e.target.value)} />
        </div>
        <div>
          <label htmlFor="promo-max-uses" className={label}>Max total uses</label>
          <input id="promo-max-uses" type="number" step="1" min="1" className={input}
            value={form.maxUses} onChange={(e) => set("maxUses", e.target.value)} />
        </div>
        <div>
          <label htmlFor="promo-per-customer" className={label}>Max uses per customer</label>
          <input id="promo-per-customer" type="number" step="1" min="1" className={input}
            value={form.perCustomerLimit}
            onChange={(e) => set("perCustomerLimit", e.target.value)} />
        </div>
        <div className="flex items-end">
          <button type="submit" disabled={busy}
            className="rounded bg-slate-900 px-3 py-1.5 text-sm text-white disabled:opacity-50">
            {editingId ? "Save changes" : "Create promo code"}
          </button>
          {editingId && (
            <button type="button" onClick={cancelEdit}
              className="ml-2 rounded border px-3 py-1.5 text-sm">
              Cancel
            </button>
          )}
        </div>
      </form>

      {promos.length === 0 ? (
        <p className="text-sm text-slate-600">
          No promo codes yet. Use the form above to create the first one.
        </p>
      ) : (
        <div className="overflow-x-auto bg-white border rounded-xl">
          <table className="w-full text-sm" data-testid="promo-table">
            <thead>
              <tr className="text-left text-xs text-slate-600">
                <th className="p-2">Code</th>
                <th className="p-2">Discount</th>
                <th className="p-2">Used</th>
                <th className="p-2 hidden sm:table-cell">Expires</th>
                <th className="p-2 hidden md:table-cell">Min order</th>
                <th className="p-2">Status</th>
                <th className="p-2"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {promos.map((p) => (
                <tr key={p.id} className="border-t" data-testid={`promo-row-${p.id}`}>
                  <td className="p-2 font-mono">{p.code}</td>
                  <td className="p-2">{describe(p)}</td>
                  <td className="p-2" data-testid={`promo-used-${p.id}`}>
                    {p.usedCount}
                    {p.maxUses != null ? ` / ${p.maxUses}` : ""}
                    {p.perCustomerLimit != null ? ` (${p.perCustomerLimit} per customer)` : ""}
                  </td>
                  <td className="p-2 hidden sm:table-cell">
                    {p.expiresAt ? new Date(p.expiresAt).toLocaleString() : "Never"}
                  </td>
                  <td className="p-2 hidden md:table-cell">
                    {p.minOrderAmount != null ? `$${p.minOrderAmount.toFixed(2)}` : "None"}
                  </td>
                  <td className="p-2">{statusOf(p)}</td>
                  <td className="p-2 text-right space-x-1 whitespace-nowrap">
                    <button type="button" disabled={busy}
                      aria-label={`Edit ${p.code}`}
                      data-testid={`promo-edit-${p.id}`}
                      className="rounded border px-2 py-1 text-xs disabled:opacity-50"
                      onClick={() => startEdit(p)}>
                      Edit
                    </button>
                    <button type="button" disabled={busy}
                      aria-label={`${p.active ? "Deactivate" : "Activate"} ${p.code}`}
                      data-testid={`promo-toggle-${p.id}`}
                      className="rounded border px-2 py-1 text-xs disabled:opacity-50"
                      onClick={() =>
                        send(`/api/admin/promos/${p.id}`, "PATCH", { active: !p.active },
                          p.active ? "Promo code deactivated" : "Promo code activated")
                      }>
                      {p.active ? "Deactivate" : "Activate"}
                    </button>
                    {p.usedCount === 0 && (
                      <button type="button" disabled={busy}
                        aria-label={`Delete ${p.code}`}
                        data-testid={`promo-delete-${p.id}`}
                        className="rounded border px-2 py-1 text-xs text-red-700 disabled:opacity-50"
                        onClick={() => onDelete(p)}>
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
