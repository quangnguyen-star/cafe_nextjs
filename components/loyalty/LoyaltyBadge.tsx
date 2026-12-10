"use client";

import Link from "next/link";
import { useLoyalty } from "./useLoyalty";

export function LoyaltyBadge({ signedIn }: { signedIn: boolean }) {
  const { info } = useLoyalty(signedIn);
  if (!signedIn || !info || !info.enabled) return null;
  return (
    <Link
      href="/orders"
      className="rounded-full border px-3 py-1 text-xs font-medium text-muted-foreground hover:bg-muted"
      data-testid="header-points"
      aria-label={`${info.balance} loyalty points`}
    >
      {info.balance} pts
    </Link>
  );
}
