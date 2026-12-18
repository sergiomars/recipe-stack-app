"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import SiteNav from "@/components/SiteNav";

export default function SiteShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return <>
    <SiteNav pathname={pathname} />
    <div className="site-content">{children}</div>
  </>;
}
