"use client";

import Link from "next/link";
import AuthNav from "@/components/AuthNav";
import type { SwipeNavigation } from "@/components/useMobileTabSwipe";

export default function SiteNav({ pathname, onSwipe }: { pathname: string; onSwipe: SwipeNavigation }) {
  if (pathname.startsWith("/admin")) return null;

  return <nav className="nav site-nav" aria-label="Hauptnavigation">
    <Link className="brand" href="/" aria-label="Daheim – zur Startseite">
      <img src="/daheim-logo.svg" alt="Daheim – Haushalt im Blick" width="192" height="48" />
    </Link>
    <AuthNav pathname={pathname} onSwipe={onSwipe} />
  </nav>;
}
