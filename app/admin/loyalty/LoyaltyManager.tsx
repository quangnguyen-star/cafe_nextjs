"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { toast, ToastContainer } from "react-toastify";
import type { LoyaltyConfigValues } from "@/lib/loyalty";

type Errors = Partial<Record<"earnRate" | "pointValue" | "minRedeemPoints", string>>;

export default function LoyaltyManager({ config }: { config: LoyaltyConfigValues }) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(config.enabled);
  const [earnRate, setEarnRate] = useState(String(config.earnRate));
  const [pointValue, setPointValue] = useState(String(config.pointValue));
  const [minRedeemPoints, setMinRedeemPoints] = useState(String(config.minRedeemPoints));
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);

  const rate = Number(earnRate);
  const value = Number(pointValue);
  const min = Number(minRedeemPoints);

  function validate(): Errors {
    const next: Errors = {};
    if (earnRate.trim() === "" || !Number.isFinite(rate) || rate <= 0) {
      next.earnRate = "Earn rate must be greater than 0.";
    }
    if (pointValue.trim() === "" || !Number.isFinite(value) || value <= 0) {
      next.pointValue = "Point value must be greater than 0.";
    }
    if (minRedeemPoints.trim() === "" || !Number.isInteger(min) || min < 1) {
      next.minRedeemPoints = "Minimum points must be a whole number of at least 1.";
    }
    return next;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    try {
      const res = await fetch("/api/admin/loyalty", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled,
          earnRate: rate,
          pointValue: value,
          minRedeemPoints: min,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Request failed");
        return;
      }
      toast.success("Loyalty settings saved");
      router.refresh();
    } catch {
      toast.error("Request failed");
    } finally {
      setBusy(false);
    }
  }

  const input = "w-full rounded border px-2 py-1 text-sm";
  const label = "block text-xs text-slate-600";
  const error = "mt-1 text-xs text-red-700";
  const previewValid = !errors.pointValue && !errors.minRedeemPoints &&
    Number.isInteger(min) && min >= 1 && Number.isFinite(value) && value > 0;

  return (
    <div className="space-y-6">
      <ToastContainer />
      <form
        onSubmit={onSubmit}
        noValidate
        className="bg-white border rounded-xl p-4 grid gap-3 sm:grid-cols-2"
        data-testid="loyalty-form"
      >
        <div className="sm:col-span-2 flex items-center gap-2">
          <input id="loyalty-enabled" type="checkbox" checked={enabled}
            data-testid="loyalty-enabled"
            onChange={(e) => setEnabled(e.target.checked)} />
          <label htmlFor="loyalty-enabled" className="text-sm">Loyalty program enabled</label>
        </div>
        <div>
          <label htmlFor="loyalty-earn-rate" className={label}>Earn rate (points per $1)</label>
          <input id="loyalty-earn-rate" type="number" step="any" className={input}
            value={earnRate} data-testid="loyalty-earn-rate"
            aria-invalid={!!errors.earnRate}
            onChange={(e) => setEarnRate(e.target.value)} />
          {errors.earnRate && (
            <p role="alert" className={error} data-testid="loyalty-earn-rate-error">
              {errors.earnRate}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="loyalty-point-value" className={label}>Point value ($ per point)</label>
          <input id="loyalty-point-value" type="number" step="any" className={input}
            value={pointValue} data-testid="loyalty-point-value"
            aria-invalid={!!errors.pointValue}
            onChange={(e) => setPointValue(e.target.value)} />
          {errors.pointValue && (
            <p role="alert" className={error} data-testid="loyalty-point-value-error">
              {errors.pointValue}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="loyalty-min-redeem" className={label}>Minimum redeemable points</label>
          <input id="loyalty-min-redeem" type="number" step="1" className={input}
            value={minRedeemPoints} data-testid="loyalty-min-redeem"
            aria-invalid={!!errors.minRedeemPoints}
            onChange={(e) => setMinRedeemPoints(e.target.value)} />
          {errors.minRedeemPoints && (
            <p role="alert" className={error} data-testid="loyalty-min-redeem-error">
              {errors.minRedeemPoints}
            </p>
          )}
        </div>
        <div className="sm:col-span-2">
          <p className="text-sm text-slate-700" data-testid="loyalty-preview">
            {previewValid
              ? `${min} points = $${(min * value).toFixed(2)}`
              : "Enter valid values to see a preview."}
          </p>
        </div>
        <div className="sm:col-span-2">
          <button type="submit" disabled={busy} data-testid="loyalty-save"
            className="rounded bg-slate-900 px-3 py-1.5 text-sm text-white disabled:opacity-50">
            Save settings
          </button>
        </div>
      </form>
    </div>
  );
}
