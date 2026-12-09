import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export type PromoInput = {
  code?: string;
  type?: string;
  value?: number;
  expiresAt?: string | null;
  minOrderAmount?: number | null;
  maxUses?: number | null;
  perCustomerLimit?: number | null;
  active?: boolean;
};

export async function requireAdmin(): Promise<NextResponse | null> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if ((session.user as { role?: string }).role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return null;
}

export async function listPromos() {
  const promos = await prisma.promoCode.findMany({ orderBy: { createdAt: "desc" } });
  const grouped = await prisma.promoRedemption.groupBy({
    by: ["promoId"],
    where: { order: { status: { not: "CANCELLED" } } },
    _count: { _all: true },
  });
  const used = new Map(grouped.map((g) => [g.promoId, g._count._all]));
  return promos.map((p) => ({
    id: p.id,
    code: p.code,
    type: p.type,
    value: p.value,
    expiresAt: p.expiresAt ? p.expiresAt.toISOString() : null,
    minOrderAmount: p.minOrderAmount,
    maxUses: p.maxUses,
    perCustomerLimit: p.perCustomerLimit,
    active: p.active,
    createdAt: p.createdAt.toISOString(),
    usedCount: used.get(p.id) ?? 0,
  }));
}

export type PromoRow = Awaited<ReturnType<typeof listPromos>>[number];

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/**
 * Validates a create (partial=false) or update (partial=true) body and returns
 * Prisma data, or an error message.
 */
export function parsePromoInput(
  body: PromoInput,
  partial: boolean
): { data: Record<string, unknown> } | { error: string } {
  const data: Record<string, unknown> = {};

  if (!partial || body.code !== undefined) {
    const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
    if (!/^[A-Z0-9_-]{3,32}$/.test(code)) {
      return { error: "Code must be 3-32 characters: letters, numbers, - or _." };
    }
    data.code = code;
  }
  if (!partial || body.type !== undefined) {
    if (body.type !== "PERCENT" && body.type !== "FIXED") {
      return { error: "Type must be PERCENT or FIXED." };
    }
    data.type = body.type;
  }
  if (!partial || body.value !== undefined) {
    if (!isNum(body.value) || body.value <= 0) {
      return { error: "Value must be greater than 0." };
    }
    data.value = body.value;
  }
  const type = (data.type as string | undefined) ?? body.type;
  if (type === "PERCENT" && isNum(data.value) && (data.value < 1 || data.value > 100)) {
    return { error: "A percent discount must be between 1 and 100." };
  }

  if (body.expiresAt !== undefined) {
    if (body.expiresAt === null || body.expiresAt === "") {
      data.expiresAt = null;
    } else {
      const d = new Date(body.expiresAt);
      if (Number.isNaN(d.getTime())) return { error: "Expiry date is invalid." };
      data.expiresAt = d;
    }
  }
  if (body.minOrderAmount !== undefined) {
    if (body.minOrderAmount !== null && (!isNum(body.minOrderAmount) || body.minOrderAmount < 0)) {
      return { error: "Minimum order must be 0 or more." };
    }
    data.minOrderAmount = body.minOrderAmount;
  }
  for (const key of ["maxUses", "perCustomerLimit"] as const) {
    const v = body[key];
    if (v !== undefined) {
      if (v !== null && (!Number.isInteger(v) || v < 1)) {
        return { error: "Usage limits must be whole numbers of 1 or more." };
      }
      data[key] = v;
    }
  }
  if (body.active !== undefined) {
    if (typeof body.active !== "boolean") return { error: "Active must be true or false." };
    data.active = body.active;
  }
  return { data };
}
