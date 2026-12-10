import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getLoyaltyConfig } from "@/lib/loyalty";

export async function GET() {
  const session = await getServerSession(authOptions);
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [cfg, user, history] = await Promise.all([
    getLoyaltyConfig(),
    prisma.user.findUnique({ where: { id: userId }, select: { loyaltyPoints: true } }),
    prisma.loyaltyTransaction.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { type: true, points: true, orderId: true, createdAt: true },
    }),
  ]);

  return NextResponse.json({
    enabled: cfg.enabled,
    balance: user?.loyaltyPoints ?? 0,
    earnRate: cfg.earnRate,
    pointValue: cfg.pointValue,
    minRedeemPoints: cfg.minRedeemPoints,
    history,
  });
}
