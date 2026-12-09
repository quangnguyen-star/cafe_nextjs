import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { customerKeyFor, validatePromo } from "@/lib/promo";

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  const userId = (session?.user as { id?: string } | undefined)?.id;
  const body = await request.json().catch(() => null);
  const { code, subtotal, phone } = (body ?? {}) as {
    code?: string;
    subtotal?: number;
    phone?: string;
  };

  if (typeof code !== "string" || typeof subtotal !== "number" || !(subtotal >= 0)) {
    return NextResponse.json(
      { error: "Missing code or subtotal", reason: "INVALID_REQUEST" },
      { status: 400 }
    );
  }

  const result = await validatePromo(code, subtotal, customerKeyFor(userId, phone));
  if (!result.ok) {
    return NextResponse.json(
      { error: result.message, reason: result.reason },
      { status: 400 }
    );
  }
  return NextResponse.json({
    code: result.promo.code,
    type: result.promo.type,
    discount: result.discount,
    subtotal,
    total: result.total,
  });
}
