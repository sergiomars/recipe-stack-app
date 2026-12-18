"use client";

import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useCallback, useLayoutEffect, useMemo, useRef } from "react";
import SiteNav from "@/components/SiteNav";
import { mobileNav, type SwipeControls, type SwipeTab } from "@/components/useMobileTabSwipe";
import { snapshotTab, tabPreview } from "@/components/tabSwipePreview";
import styles from "./SiteShell.module.css";

const motion = "(prefers-reduced-motion: reduce)";
const slide = { duration: 170, easing: "cubic-bezier(0.22, 0.61, 0.36, 1)", fill: "forwards" } as const;
const translate = (x: number) => `translate3d(${x}px, 0, 0)`;
type Drag = {
  target: SwipeTab;
  dx: number;
  width: number;
  phase: "drag" | "return" | "commit";
  animations: Animation[];
  timeout?: number;
};

export default function SiteShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const pane = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const arriving = useRef<Animation | null>(null);
  const previews = useRef(new Map<string, HTMLElement>());
  const account = useRef<string | null>(null);
  const pendingRoute = useRef<string | null>(null);
  const motionPreference = useRef<MediaQueryList | null>(null);
  const queuedMove = useRef<{ target: SwipeTab; distance: number } | null>(null);
  const moveFrame = useRef<number | null>(null);

  const clearMove = useCallback(() => {
    if (moveFrame.current !== null) window.cancelAnimationFrame(moveFrame.current);
    moveFrame.current = null;
    queuedMove.current = null;
  }, []);

  const clearDrag = useCallback(() => {
    clearMove();
    const active = drag.current;
    drag.current = null;
    active?.animations.forEach(animation => animation.cancel());
    window.clearTimeout(active?.timeout);
    viewport.current?.classList.remove(styles.dragging);
    content.current?.style.removeProperty("transform");
    if (pane.current) {
      pane.current.hidden = true;
      pane.current.replaceChildren();
      pane.current.style.removeProperty("transform");
      delete pane.current.dataset.swipeTarget;
    }
  }, [clearMove]);

  useLayoutEffect(() => {
    motionPreference.current = window.matchMedia(motion);
    return clearDrag;
  }, [clearDrag]);

  const setAccount = useCallback((id: string | null) => {
    if (account.current === id) return;
    account.current = id;
    previews.current.clear();
    pendingRoute.current = null;
    clearDrag();
  }, [clearDrag]);

  const remember = useCallback(() => {
    if (!content.current || !window.matchMedia(mobileNav).matches || motionPreference.current?.matches) return;
    const snapshot = snapshotTab(content.current);
    if (!snapshot) return;
    const cache = previews.current;
    cache.delete(pathname);
    cache.set(pathname, snapshot);
    if (cache.size > 4) cache.delete(cache.keys().next().value!);
  }, [pathname]);

  const paintDrag = useCallback((target: SwipeTab, distance: number) => {
    const frame = viewport.current, page = content.current, preview = pane.current;
    if (!frame || !page || !preview || pendingRoute.current || motionPreference.current?.matches) return;
    let active = drag.current;
    if (!active || active.target.href !== target.href || active.phase !== "drag") {
      clearDrag();
      arriving.current?.cancel();
      const bounds = frame.getBoundingClientRect();
      active = { target, dx: 0, width: bounds.width, phase: "drag", animations: [] };
      if (!active.width) return;
      drag.current = active;
      preview.style.top = `${Math.max(0, -bounds.top)}px`;
      preview.style.height = `${window.innerHeight - Math.max(0, bounds.top)}px`;
      preview.replaceChildren(tabPreview(previews.current.get(target.href), target.href, target.label));
      preview.dataset.swipeTarget = target.href;
      frame.classList.add(styles.dragging);
      preview.hidden = false;
    }
    const dx = Math.sign(distance) * Math.min(Math.abs(distance), active.width);
    active.dx = dx;
    page.style.transform = translate(dx);
    preview.style.transform = translate(dx - Math.sign(dx) * active.width);
  }, [clearDrag]);

  // A phone can send multiple touch events between paints. Use only the latest coordinates.
  const move = useCallback((target: SwipeTab, distance: number) => {
    if (pendingRoute.current || motionPreference.current?.matches) return;
    queuedMove.current = { target, distance };
    if (moveFrame.current !== null) return;
    moveFrame.current = window.requestAnimationFrame(() => {
      const next = queuedMove.current;
      moveFrame.current = null;
      queuedMove.current = null;
      if (next) paintDrag(next.target, next.distance);
    });
  }, [paintDrag]);

  const settle = useCallback((commit: boolean) => {
    const page = content.current, preview = pane.current, active = drag.current;
    if (!page || !preview || !active || active.phase !== "drag") return;
    if (!page.animate || !preview.animate) {
      clearDrag();
      return;
    }
    active.phase = commit ? "commit" : "return";
    const offset = Math.sign(active.dx) * active.width;
    const end = commit ? offset : 0;
    active.animations = [
      page.animate([{ transform: translate(active.dx) }, { transform: translate(end) }], slide),
      preview.animate([{ transform: translate(active.dx - offset) }, { transform: translate(end - offset) }], slide),
    ];
    // If navigation is delayed, keep the preview briefly without trapping the user.
    active.timeout = window.setTimeout(() => {
      if (drag.current !== active) return;
      if (commit) pendingRoute.current = null;
      clearDrag();
    }, commit ? 2500 : slide.duration);
  }, [clearDrag]);

  const open = useCallback((target: SwipeTab, dx: number) => {
    if (pendingRoute.current) return;
    clearMove();
    paintDrag(target, dx);
    remember();
    pendingRoute.current = target.href;
    if (drag.current) settle(true);
    else pendingRoute.current = null;
    router.push(target.href);
  }, [clearMove, paintDrag, remember, router, settle]);

  const cancel = useCallback(() => {
    clearMove();
    settle(false);
  }, [clearMove, settle]);
  const swipe = useMemo<SwipeControls>(
    () => ({ drag: move, cancel, open, remember, setAccount }),
    [move, cancel, open, remember, setAccount],
  );

  useLayoutEffect(() => {
    const frame = viewport.current, page = content.current;
    const offset = pendingRoute.current === pathname && frame && pane.current && !pane.current.hidden
      ? pane.current.getBoundingClientRect().left - frame.getBoundingClientRect().left
      : 0;
    pendingRoute.current = null;
    if (pathname === "/login") previews.current.clear();
    clearDrag();
    if (!page || !frame || Math.abs(offset) < 1 || motionPreference.current?.matches || !page.animate) return;
    frame.classList.add(styles.dragging);
    const animation = page.animate([{ transform: translate(offset) }, { transform: translate(0) }], {
      ...slide, fill: "none",
    });
    arriving.current = animation;
    animation.onfinish = () => {
      if (arriving.current === animation) {
        arriving.current = null;
        frame.classList.remove(styles.dragging);
      }
    };
    return () => {
      animation.onfinish = null;
      animation.cancel();
      if (arriving.current === animation) arriving.current = null;
      frame.classList.remove(styles.dragging);
    };
  }, [pathname, clearDrag]);

  return <>
    <SiteNav pathname={pathname} swipe={swipe} />
    <div className="site-content" ref={viewport}>
      <div className="site-swipe-content" ref={content}>{children}</div>
      <div ref={pane} className={styles.preview} data-swipe-preview aria-hidden="true" inert hidden />
    </div>
  </>;
}
