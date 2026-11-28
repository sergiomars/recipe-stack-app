"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import AuthNav from "@/components/AuthNav";

export default function SiteNav() {
  const pathname = usePathname();
  if (pathname.startsWith("/admin")) return null;

  return <nav className="nav" aria-label="Hauptnavigation">
    <Link className="brand" href="/" aria-label="Daheim – zur Startseite">
      <img src="/daheim-logo.svg" alt="Daheim – Haushalt im Blick" width="192" height="48" />
    </Link>
    <div className="navlinks">
      <Link href="/recipes">Rezepte</Link>
      <AuthNav />
    </div>
  </nav>;
}
