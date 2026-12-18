"use client";

import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useCallback, useLayoutEffect, useRef } from "react";
import SiteNav from "@/components/SiteNav";
import type { SwipeNavigation } from "@/components/useMobileTabSwipe";

export default function SiteShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const pendingSwipe = useRef<Parameters<SwipeNavigation> | null>(null);

  const navigateBySwipe = useCallback<SwipeNavigation>((href, direction) => {
    pendingSwipe.current = [href, direction];
    router.push(href);
  }, [router]);

  useLayoutEffect(() => {
    const swipe = pendingSwipe.current;
    pendingSwipe.current = null;
    const frame = viewport.current;
    const page = content.current;
    if (!swipe || swipe[0] !== pathname || !frame || !page ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches || !page.animate) return;

    // Keep the bottom tabs still and avoid widening the document while the page slides in.
    const previousOverflow = frame.style.overflowX;
    frame.style.overflowX = "clip";
    const offset = swipe[1] === "next" ? 48 : -48;
    const animation = page.animate([
      { transform: `translateX(${offset}px)`, opacity: 0.65 },
      { transform: "translateX(0)", opacity: 1 },
    ], { duration: 250, easing: "cubic-bezier(0.22, 0.61, 0.36, 1)" });
    const restore = () => { frame.style.overflowX = previousOverflow; };
    animation.onfinish = restore;
    return () => {
      animation.onfinish = null;
      animation.cancel();
      restore();
    };
  }, [pathname]);

  return <>
    <SiteNav pathname={pathname} onSwipe={navigateBySwipe} />
    <div className="site-content" ref={viewport}>
      <div className="site-swipe-content" ref={content}>{children}</div>
    </div>
  </>;
}
