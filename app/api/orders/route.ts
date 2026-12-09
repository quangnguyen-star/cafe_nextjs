import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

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
  }: {
    type: string;
    name: string;
    phone: string;
    email?: string;
    address?: string;
    notes?: string;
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

  const total = items.reduce((sum, i) => sum + i.price, 0);

  const order = await prisma.order.create({
    data: {
      type,
      status: "NEW",
      name,
      phone,
      email,
      address,
      notes,
      total,
      userId: userId ?? null,
      items: {
        create: items.map((i) => ({
          itemId: i.itemId,
          name: i.name,
          quantity: i.quantity,
          price: i.price,
          notes: i.notes,
        })),
      },
    },
    include: { items: true },
  });

  return NextResponse.json(order, { status: 201 });
}
