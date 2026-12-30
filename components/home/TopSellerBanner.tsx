'use client';

import { useEffect, useState } from "react";
import Link from "next/link";
import { ItemType } from "@/types/item/item";

type Highlights = {
  topSellers: ItemType[];
  hot: ItemType[];
};

export function TopSellerBanner() {
  const [items, setItems] = useState<ItemType[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/menu/highlights")
      .then((res) => (res.ok ? (res.json() as Promise<Highlights>) : null))
      .then((data) => {
        if (cancelled || !data) return;
        const seen = new Set<string>();
        const merged = [...(data.topSellers ?? []), ...(data.hot ?? [])].filter(
          (item) => !seen.has(item.slug) && seen.add(item.slug)
        );
        setItems(merged);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <section className="space-y-3" aria-labelledby="top-sellers-heading">
      <h2 id="top-sellers-heading" className="font-semibold">
        Top sellers &amp; hot right now
      </h2>
      <ul className="grid gap-4 grid-cols-1 sm:grid-cols-2 md:grid-cols-3">
        {items.map((item) => (
          <li key={item.slug} className="bg-white border rounded-xl p-3 text-sm">
            <Link href={`/menu/${item.slug}`} className="flex items-center justify-between gap-2 hover:underline">
              <span className="font-medium">{item.name}</span>
              <span className="font-semibold">${item.basePrice}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
