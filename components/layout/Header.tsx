"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { LoyaltyBadge } from "@/components/loyalty/LoyaltyBadge";

const navLinks = [
  { href: "/", label: "Home" },
  { href: "/menu", label: "Menu" },
  { href: "/offers", label: "Offers" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

export function Header() {
  const pathname = usePathname();
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active) setSignedIn(Boolean(data?.user));
      })
      .catch(() => {
        if (active) setSignedIn(false);
      });
    return () => {
      active = false;
    };
  }, [pathname]);

  const links = signedIn
    ? [...navLinks, { href: "/orders", label: "My Orders" }]
    : navLinks;

  return (
    <header className="border-b bg-white/80 backdrop-blur">
      <div className="max-w-6xl mx-auto flex items-center justify-between px-4 py-3">
        <Link href="/" className="text-xl font-semibold tracking-tight">
          Bean &amp; Bite
        </Link>

        <nav className="hidden md:flex items-center gap-6">
          {links.map((link) => {
            const isActive =
              pathname === link.href || pathname.startsWith(`${link.href}/`);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`text-sm ${
                  isActive
                    ? "font-semibold text-primary"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
          <LoyaltyBadge signedIn={signedIn} />
          <Link
            href="/cart"
            className="rounded-full border px-4 py-1 text-sm hover:bg-slate-100"
          >
            Cart
          </Link>
        </nav>
      </div>
    </header>
  );
}
