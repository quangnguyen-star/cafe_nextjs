"use client";

import { useEffect, useState } from "react";

export type LoyaltyInfo = {
  enabled: boolean;
  balance: number;
  earnRate: number;
  pointValue: number;
  minRedeemPoints: number;
};

export type LoyaltyState = {
  loading: boolean;
  info: LoyaltyInfo | null;
};

/** Loads the signed-in customer's loyalty info; info stays null for anonymous users. */
export function useLoyalty(signedIn: boolean, refreshKey?: unknown): LoyaltyState {
  const [state, setState] = useState<LoyaltyState>({ loading: signedIn, info: null });

  useEffect(() => {
    if (!signedIn) {
      setState({ loading: false, info: null });
      return;
    }
    let active = true;
    setState((prev) => ({ ...prev, loading: true }));
    fetch("/api/loyalty", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active) setState({ loading: false, info: data as LoyaltyInfo | null });
      })
      .catch(() => {
        if (active) setState({ loading: false, info: null });
      });
    return () => {
      active = false;
    };
  }, [signedIn, refreshKey]);

  return state;
}
