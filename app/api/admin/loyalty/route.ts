import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/promo-admin";
import { getLoyaltyConfig } from "@/lib/loyalty";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  return NextResponse.json(await getLoyaltyConfig());
}

export async function PUT(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });

  const { enabled, earnRate, pointValue, minRedeemPoints } = body;
  if (typeof enabled !== "boolean") {
    return NextResponse.json({ error: "enabled must be a boolean" }, { status: 400 });
  }
  if (typeof earnRate !== "number" || !Number.isFinite(earnRate) || earnRate <= 0) {
    return NextResponse.json({ error: "earnRate must be greater than 0" }, { status: 400 });
  }
  if (typeof pointValue !== "number" || !Number.isFinite(pointValue) || pointValue <= 0) {
    return NextResponse.json({ error: "pointValue must be greater than 0" }, { status: 400 });
  }
  if (
    typeof minRedeemPoints !== "number" ||
    !Number.isInteger(minRedeemPoints) ||
    minRedeemPoints < 1
  ) {
    return NextResponse.json(
      { error: "minRedeemPoints must be an integer of at least 1" },
      { status: 400 }
    );
  }

  const data = { enabled, earnRate, pointValue, minRedeemPoints };
  const saved = await prisma.loyaltyConfig.upsert({
    where: { id: "default" },
    create: { id: "default", ...data },
    update: data,
  });
  return NextResponse.json({
    enabled: saved.enabled,
    earnRate: saved.earnRate,
    pointValue: saved.pointValue,
    minRedeemPoints: saved.minRedeemPoints,
  });
}
