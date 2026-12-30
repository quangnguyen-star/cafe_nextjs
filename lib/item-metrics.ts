import { prisma } from "@/lib/prisma";

export const TOP_N = 3;
export const TOP_SELLER_WINDOW_DAYS = 30;
export const HOT_WINDOW_DAYS = 7;
export const HOT_MIN_UNITS = 3;
export const CACHE_TTL_MS = 5 * 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;

export type ItemBadges = { topSellers: string[]; hot: string[] };

let cache: { at: number; value: ItemBadges } | null = null;

async function unitsByItem(from: Date, to?: Date): Promise<Map<string, number>> {
  const rows = await prisma.orderItem.groupBy({
    by: ["itemId"],
    _sum: { quantity: true },
    where: {
      order: {
        status: { not: "CANCELLED" },
        createdAt: to ? { gte: from, lt: to } : { gte: from },
      },
      item: { active: true },
    },
  });
  return new Map(rows.map((r) => [r.itemId, r._sum.quantity ?? 0]));
}

function rank(scores: [string, number][]): string[] {
  return scores
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, TOP_N)
    .map(([id]) => id);
}

async function compute(): Promise<ItemBadges> {
  const now = Date.now();
  const monthAgo = new Date(now - TOP_SELLER_WINDOW_DAYS * DAY_MS);
  const weekAgo = new Date(now - HOT_WINDOW_DAYS * DAY_MS);
  const priorWeekAgo = new Date(now - 2 * HOT_WINDOW_DAYS * DAY_MS);

  const [month, recent, prior] = await Promise.all([
    unitsByItem(monthAgo),
    unitsByItem(weekAgo),
    unitsByItem(priorWeekAgo, weekAgo),
  ]);

  const topSellers = rank([...month].filter(([, units]) => units > 0));
  const hot = rank(
    [...recent]
      .filter(([id, units]) => units >= HOT_MIN_UNITS && units > (prior.get(id) ?? 0))
      .map(([id, units]): [string, number] => [id, units - (prior.get(id) ?? 0)])
  );
  return { topSellers, hot };
}

export async function getItemBadges(): Promise<ItemBadges> {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.value;
  const value = await compute();
  cache = { at: Date.now(), value };
  return value;
}
