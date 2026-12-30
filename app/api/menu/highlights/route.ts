import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getItemBadges } from "@/lib/item-metrics";

export async function GET() {
  const { topSellers, hot } = await getItemBadges();
  const ids = [...new Set([...topSellers, ...hot])];
  const items = await prisma.item.findMany({
    where: { id: { in: ids }, active: true },
  });
  const byId = new Map(items.map((i) => [i.id, i]));
  const badges = (id: string) => ({
    topSeller: topSellers.includes(id),
    hot: hot.includes(id),
  });
  const resolve = (list: string[]) =>
    list.flatMap((id) => {
      const item = byId.get(id);
      return item ? [{ ...item, badges: badges(id) }] : [];
    });

  return NextResponse.json({
    topSellers: resolve(topSellers),
    hot: resolve(hot),
  });
}
