import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { parsePromoInput, requireAdmin, type PromoInput } from "@/lib/promo-admin";

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const body = (await request.json().catch(() => null)) as PromoInput | null;
  if (!body) return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });

  const current = await prisma.promoCode.findUnique({ where: { id: params.id } });
  if (!current) return NextResponse.json({ error: "Promo not found" }, { status: 404 });

  const parsed = parsePromoInput({ type: current.type, ...body }, true);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

  if (typeof parsed.data.code === "string" && parsed.data.code !== current.code) {
    const clash = await prisma.promoCode.findUnique({ where: { code: parsed.data.code } });
    if (clash) return NextResponse.json({ error: "That code already exists." }, { status: 409 });
  }

  const updated = await prisma.promoCode.update({
    where: { id: params.id },
    data: parsed.data as never,
  });
  return NextResponse.json(updated);
}

export async function DELETE(
  _request: Request,
  { params }: { params: { id: string } }
) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const current = await prisma.promoCode.findUnique({ where: { id: params.id } });
  if (!current) return NextResponse.json({ error: "Promo not found" }, { status: 404 });

  const redemptions = await prisma.promoRedemption.count({ where: { promoId: params.id } });
  if (redemptions > 0) {
    return NextResponse.json(
      { error: "This code has been redeemed; deactivate it instead of deleting." },
      { status: 409 }
    );
  }
  await prisma.promoCode.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
