"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLoyalty } from "./useLoyalty";

export function LoyaltyPanel() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    fetch("/api/auth/session")
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => setSignedIn(Boolean(s?.user)))
      .catch(() => setSignedIn(false));
  }, []);

  const { info } = useLoyalty(signedIn === true);

  if (signedIn === null) return null;

  if (!signedIn) {
    return (
      <p
        className="rounded-xl border bg-card p-3 text-sm text-muted-foreground"
        data-testid="loyalty-signin-hint"
      >
        <Link href="/auth/signin?callbackUrl=/orders" className="underline font-medium">
          Sign in
        </Link>{" "}
        to earn points on every order.
      </p>
    );
  }

  if (!info || !info.enabled) return null;

  return (
    <section
      aria-label="Loyalty points"
      className="rounded-xl border bg-card p-4 text-sm space-y-1"
      data-testid="loyalty-panel"
    >
      <p className="font-semibold" data-testid="loyalty-balance">
        Points balance: {info.balance}
      </p>
      <p className="text-muted-foreground" data-testid="loyalty-min-rule">
        Redeem at least {info.minRedeemPoints} points per order. Each point is
        worth ${info.pointValue.toFixed(2)}.
      </p>
    </section>
  );
}
