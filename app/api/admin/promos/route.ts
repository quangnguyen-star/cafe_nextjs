import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { listPromos, parsePromoInput, requireAdmin, type PromoInput } from "@/lib/promo-admin";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  return NextResponse.json(await listPromos());
}

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const body = (await request.json().catch(() => null)) as PromoInput | null;
  if (!body) return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });

  const parsed = parsePromoInput(body, false);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const existing = await prisma.promoCode.findUnique({
    where: { code: parsed.data.code as string },
  });
  if (existing) {
    return NextResponse.json({ error: "That code already exists." }, { status: 409 });
  }

  const created = await prisma.promoCode.create({ data: parsed.data as never });
  return NextResponse.json(created, { status: 201 });
}
