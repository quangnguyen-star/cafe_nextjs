import type { Prisma, PromoCode } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type PromoFailureReason =
  | "NOT_FOUND"
  | "EXPIRED"
  | "INACTIVE"
  | "MIN_ORDER"
  | "USED_UP"
  | "ALREADY_USED";

export type PromoResult =
  | { ok: true; promo: PromoCode; discount: number; total: number }
  | { ok: false; reason: PromoFailureReason; message: string };

type Client = Prisma.TransactionClient | typeof prisma;

const NOT_VALID = "This promo code isn't valid.";

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function customerKeyFor(userId?: string | null, phone?: string | null) {
  if (userId) return userId;
  return `phone:${(phone ?? "").replace(/\D/g, "")}`;
}

function fail(reason: PromoFailureReason, message: string): PromoResult {
  return { ok: false, reason, message };
}

export async function validatePromo(
  code: string,
  subtotal: number,
  customerKey: string,
  tx?: Prisma.TransactionClient
): Promise<PromoResult> {
  const db: Client = tx ?? prisma;
  const normalized = (code ?? "").trim().toUpperCase();
  if (!normalized) return fail("NOT_FOUND", NOT_VALID);

  const promo = await db.promoCode.findUnique({ where: { code: normalized } });
  if (!promo) return fail("NOT_FOUND", NOT_VALID);
  if (!promo.active) return fail("INACTIVE", NOT_VALID);
  if (promo.expiresAt && promo.expiresAt.getTime() <= Date.now()) {
    return fail("EXPIRED", "This promo code has expired.");
  }
  if (promo.minOrderAmount != null && subtotal < promo.minOrderAmount) {
    const more = round2(promo.minOrderAmount - subtotal).toFixed(2);
    return fail(
      "MIN_ORDER",
      `Add $${more} more to use this code (minimum order $${promo.minOrderAmount.toFixed(2)}).`
    );
  }

  const live = { order: { status: { not: "CANCELLED" } } };
  if (promo.maxUses != null) {
    const used = await db.promoRedemption.count({
      where: { promoId: promo.id, ...live },
    });
    if (used >= promo.maxUses) {
      return fail("USED_UP", "This promo code has reached its usage limit.");
    }
  }
  if (promo.perCustomerLimit != null) {
    const usedByCustomer = await db.promoRedemption.count({
      where: { promoId: promo.id, customerKey, ...live },
    });
    if (usedByCustomer >= promo.perCustomerLimit) {
      return fail("ALREADY_USED", "You've already used this promo code.");
    }
  }

  const raw =
    promo.type === "PERCENT"
      ? subtotal * (promo.value / 100)
      : Math.min(promo.value, subtotal);
  const discount = Math.max(0, Math.min(round2(raw), subtotal));
  const total = Math.max(0, round2(subtotal - discount));
  return { ok: true, promo, discount, total };
}
