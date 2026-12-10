import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { creditEarned, refundRedeemed } from "@/lib/loyalty";
import { ORDER_STATUSES, type OrderStatus } from "@/types/order";

type Params = { params: Promise<{ id: string }> | { id: string } };

async function currentUser() {
  const session = await getServerSession(authOptions);
  const user = session?.user as { id?: string; role?: string } | undefined;
  return user?.id ? { id: user.id, isAdmin: user.role === "ADMIN" } : null;
}

export async function GET(_request: Request, { params }: Params) {
  const user = await currentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;

  const order = await prisma.order.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!order || (!user.isAdmin && order.userId !== user.id)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json(order);
}

export async function PATCH(request: Request, { params }: Params) {
  const user = await currentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;

  let body: { action?: string; reason?: string; status?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const existing = await prisma.order.findUnique({ where: { id } });
  if (!existing || (!user.isAdmin && existing.userId !== user.id)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const notCancellable = () =>
    NextResponse.json(
      { error: "Order can no longer be cancelled" },
      { status: 409 }
    );

  if (body.action === "cancel") {
    const reason =
      typeof body.reason === "string" && body.reason.trim()
        ? body.reason.trim()
        : null;
    const data = {
      status: "CANCELLED",
      cancelledAt: new Date(),
      cancelReason: reason,
    };

    const cancelled = await prisma.$transaction(async (tx) => {
      const result = user.isAdmin
        ? await tx.order.updateMany({
            where: { id, status: { notIn: ["COMPLETED", "CANCELLED"] } },
            data,
          })
        : await tx.order.updateMany({
            where: { id, userId: user.id, status: "NEW" },
            data,
          });
      if (result.count === 0) return false;
      await refundRedeemed(tx, existing);
      return true;
    });
    if (!cancelled) return notCancellable();
  } else if (typeof body.status === "string") {
    if (!user.isAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (!ORDER_STATUSES.includes(body.status as OrderStatus)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }
    if (body.status === "CANCELLED") {
      const cancelled = await prisma.$transaction(async (tx) => {
        const result = await tx.order.updateMany({
          where: { id, status: { notIn: ["COMPLETED", "CANCELLED"] } },
          data: {
            status: "CANCELLED",
            cancelledAt: new Date(),
            cancelReason: body.reason?.trim() || null,
          },
        });
        if (result.count === 0) return false;
        await refundRedeemed(tx, existing);
        return true;
      });
      if (!cancelled) return notCancellable();
    } else if (body.status === "COMPLETED") {
      await prisma.$transaction(async (tx) => {
        const result = await tx.order.updateMany({
          where: { id, status: { notIn: ["COMPLETED", "CANCELLED"] } },
          data: { status: "COMPLETED" },
        });
        if (result.count === 1) {
          await creditEarned(tx, existing);
        } else if (existing.status === "CANCELLED") {
          await tx.order.update({ where: { id }, data: { status: "COMPLETED" } });
        }
      });
    } else {
      await prisma.order.update({ where: { id }, data: { status: body.status } });
    }
  } else {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const updated = await prisma.order.findUnique({
    where: { id },
    include: { items: true },
  });
  return NextResponse.json(updated);
}
