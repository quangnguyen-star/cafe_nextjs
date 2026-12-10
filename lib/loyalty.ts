import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { round2 } from "@/lib/promo";

export type LoyaltyFailureReason =
  | "DISABLED"
  | "BELOW_MIN"
  | "INSUFFICIENT"
  | "OVER_SUBTOTAL"
  | "GUEST";

export type LoyaltyResult =
  | { ok: true; discount: number }
  | { ok: false; reason: LoyaltyFailureReason; message: string };

export type LoyaltyConfigValues = {
  enabled: boolean;
  earnRate: number;
  pointValue: number;
  minRedeemPoints: number;
};

type Client = Prisma.TransactionClient | typeof prisma;

export const LOYALTY_DEFAULTS: LoyaltyConfigValues = {
  enabled: true,
  earnRate: 1,
  pointValue: 0.1,
  minRedeemPoints: 100,
};

function fail(reason: LoyaltyFailureReason, message: string): LoyaltyResult {
  return { ok: false, reason, message };
}

export async function getLoyaltyConfig(
  tx?: Prisma.TransactionClient
): Promise<LoyaltyConfigValues> {
  const db: Client = tx ?? prisma;
  const row = await db.loyaltyConfig.findUnique({ where: { id: "default" } });
  if (!row) return { ...LOYALTY_DEFAULTS };
  return {
    enabled: row.enabled,
    earnRate: row.earnRate,
    pointValue: row.pointValue,
    minRedeemPoints: row.minRedeemPoints,
  };
}

export function computeEarn(total: number, cfg: LoyaltyConfigValues) {
  return Math.max(0, Math.floor(total * cfg.earnRate));
}

/**
 * Deducts points from the user's balance. The caller writes the REDEEM
 * transaction once the order exists.
 */
export async function redeemPoints(
  tx: Prisma.TransactionClient,
  userId: string | null | undefined,
  points: number,
  subtotal: number
): Promise<LoyaltyResult> {
  if (!userId) return fail("GUEST", "Sign in to redeem points.");
  const cfg = await getLoyaltyConfig(tx);
  if (!cfg.enabled) return fail("DISABLED", "Points redemption is not available.");
  if (!Number.isInteger(points) || points < cfg.minRedeemPoints) {
    return fail(
      "BELOW_MIN",
      `Redeem at least ${cfg.minRedeemPoints} points.`
    );
  }

  const user = await tx.user.findUnique({
    where: { id: userId },
    select: { loyaltyPoints: true },
  });
  if (!user || user.loyaltyPoints < points) {
    return fail("INSUFFICIENT", "You don't have enough points.");
  }

  const discount = round2(points * cfg.pointValue);
  if (discount > subtotal) {
    return fail("OVER_SUBTOTAL", "Points value exceeds the order subtotal.");
  }

  const updated = await tx.user.updateMany({
    where: { id: userId, loyaltyPoints: { gte: points } },
    data: { loyaltyPoints: { decrement: points } },
  });
  if (updated.count === 0) {
    return fail("INSUFFICIENT", "You don't have enough points.");
  }
  return { ok: true, discount };
}

type OrderRef = {
  id: string;
  userId: string | null;
  total: number;
  pointsRedeemed: number;
};

export async function creditEarned(tx: Prisma.TransactionClient, order: OrderRef) {
  if (!order.userId) return 0;
  const already = await tx.loyaltyTransaction.findFirst({
    where: { orderId: order.id, type: "EARN" },
  });
  if (already) return 0;

  const cfg = await getLoyaltyConfig(tx);
  const earned = computeEarn(order.total, cfg);
  if (earned <= 0) return 0;

  await tx.user.update({
    where: { id: order.userId },
    data: { loyaltyPoints: { increment: earned } },
  });
  await tx.order.update({ where: { id: order.id }, data: { pointsEarned: earned } });
  await tx.loyaltyTransaction.create({
    data: { userId: order.userId, orderId: order.id, type: "EARN", points: earned },
  });
  return earned;
}

export async function refundRedeemed(tx: Prisma.TransactionClient, order: OrderRef) {
  if (!order.userId || order.pointsRedeemed <= 0) return 0;
  const already = await tx.loyaltyTransaction.findFirst({
    where: { orderId: order.id, type: "REFUND" },
  });
  if (already) return 0;

  await tx.user.update({
    where: { id: order.userId },
    data: { loyaltyPoints: { increment: order.pointsRedeemed } },
  });
  await tx.loyaltyTransaction.create({
    data: {
      userId: order.userId,
      orderId: order.id,
      type: "REFUND",
      points: order.pointsRedeemed,
    },
  });
  return order.pointsRedeemed;
}
