import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { customerKeyFor, validatePromo } from "@/lib/promo";

export async function GET() {
  const session = await getServerSession(authOptions);
  const user = session?.user as { id?: string; role?: string } | undefined;
  if (!user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orders = await prisma.order.findMany({
    where: user.role === "ADMIN" ? undefined : { userId: user.id },
    orderBy: { createdAt: "desc" },
    include: { items: true },
    take: 50,
  });
  return NextResponse.json(orders);
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  const userId = (session?.user as { id?: string } | undefined)?.id;
  const body = await request.json();
  const {
    type,
    name,
    phone,
    email,
    address,
    notes,
    items,
    promoCode,
  }: {
    type: string;
    name: string;
    phone: string;
    email?: string;
    address?: string;
    notes?: string;
    promoCode?: string;
    items: {
      itemId: string;
      name: string;
      quantity: number;
      price: number;
      notes?: string;
    }[];
  } = body;

  if (!type || !name || !phone || !items || items.length === 0) {
    return NextResponse.json(
      { error: "Missing fields or empty cart" },
      { status: 400 }
    );
  }

  const subtotal = items.reduce((sum, i) => sum + i.price, 0);
  const wantsPromo = typeof promoCode === "string" && promoCode.trim() !== "";

  const itemsData = items.map((i) => ({
    itemId: i.itemId,
    name: i.name,
    quantity: i.quantity,
    price: i.price,
    notes: i.notes,
  }));

  if (!wantsPromo) {
    const order = await prisma.order.create({
      data: {
        type,
        status: "NEW",
        name,
        phone,
        email,
        address,
        notes,
        total: subtotal,
        userId: userId ?? null,
        items: { create: itemsData },
      },
      include: { items: true },
    });
    return NextResponse.json(order, { status: 201 });
  }

  const customerKey = customerKeyFor(userId, phone);
  const outcome = await prisma.$transaction(async (tx) => {
    const result = await validatePromo(promoCode as string, subtotal, customerKey, tx);
    if (!result.ok) return result;
    const order = await tx.order.create({
      data: {
        type,
        status: "NEW",
        name,
        phone,
        email,
        address,
        notes,
        subtotal,
        discountAmount: result.discount,
        promoCode: result.promo.code,
        total: result.total,
        userId: userId ?? null,
        items: { create: itemsData },
      },
      include: { items: true },
    });
    await tx.promoRedemption.create({
      data: { promoId: result.promo.id, orderId: order.id, customerKey },
    });
    return { ok: true as const, order };
  });

  if (!outcome.ok) {
    return NextResponse.json(
      { error: outcome.message, reason: outcome.reason },
      { status: 400 }
    );
  }
  return NextResponse.json(outcome.order, { status: 201 });
}
