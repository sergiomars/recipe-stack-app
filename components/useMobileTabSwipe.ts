"use client";

import { useEffect } from "react";

export const mobileNav = "(max-width: 760px), (max-width: 950px) and (hover: none) and (pointer: coarse)";
const edgeInset = 32;
const minDistance = 72;
const axisRatio = 1.5;
const excluded = [
  "a.btn", "button", "input", "textarea", "select", "label", "summary",
  "[contenteditable]:not([contenteditable='false'])",
  "[role='button']", "[role='slider']", "[role='textbox']", "[data-no-tab-swipe]",
].join(", ");

export type SwipeTab = { href: string; label: string };
export type SwipeControls = {
  drag: (target: SwipeTab, dx: number) => void;
  cancel: () => void;
  open: (target: SwipeTab, dx: number) => void;
  remember: () => void;
  setAccount: (id: string | null) => void;
};

type Gesture = { id: number; x: number; y: number; dragging: boolean; startedAt: number };

function canStart(target: EventTarget | null) {
  if (!(target instanceof Element) || target.closest(excluded)) return false;
  const content = target.closest(".site-content");
  if (!content) return false;

  for (let element: Element | null = target; element && element !== content; element = element.parentElement) {
    if (element.scrollWidth > element.clientWidth + 1 && /^(auto|scroll)$/.test(getComputedStyle(element).overflowX)) {
      return false;
    }
  }
  return true;
}

function interactionOpen() {
  return document.querySelector("dialog[open], [aria-modal='true'], .account-menu[open]") !== null ||
    !!document.getSelection()?.toString() ||
    (window.visualViewport?.scale ?? 1) > 1.01;
}

export default function useMobileTabSwipe(
  pathname: string,
  links: readonly SwipeTab[],
  swipe: SwipeControls,
) {
  useEffect(() => {
    const tab = links.findIndex(({ href }) => href === pathname);
    if (tab < 0) return;
    const mobile = window.matchMedia(mobileNav);
    const passive = { passive: true };
    let gesture: Gesture | null = null;
    let surface: Element | null = null;

    function targetFor(dx: number) {
      return dx === 0 ? undefined : links[tab + (dx < 0 ? 1 : -1)];
    }

    function cancel() {
      if (gesture?.dragging) swipe.cancel();
      gesture = null;
      surface?.removeEventListener("touchmove", move as EventListener);
      surface = null;
    }

    function start(event: TouchEvent) {
      cancel();
      if (!mobile.matches || event.touches.length !== 1 || interactionOpen() || !canStart(event.target)) return;
      const finger = event.touches[0];
      if (finger.clientX < edgeInset || finger.clientX > document.documentElement.clientWidth - edgeInset) return;
      gesture = { id: finger.identifier, x: finger.clientX, y: finger.clientY, dragging: false, startedAt: event.timeStamp };
      surface = (event.target as Element).closest(".site-content");
      surface?.addEventListener("touchmove", move as EventListener, { passive: false });
    }

    function move(event: TouchEvent) {
      const active = gesture;
      if (!active) return;
      const finger = event.touches[0];
      if (event.touches.length !== 1 || finger.identifier !== active.id || !mobile.matches) return cancel();
      const dx = finger.clientX - active.x;
      const dy = finger.clientY - active.y;
      if (!active.dragging) {
        if (Math.abs(dy) > 14 && Math.abs(dx) < Math.abs(dy) * axisRatio) return cancel();
        if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * axisRatio || !targetFor(dx)) return;
        active.dragging = true;
      }
      // Only claim an intentional horizontal drag; native scrolling and pinching otherwise win.
      if (event.cancelable) event.preventDefault();
      const target = targetFor(dx);
      if (target) swipe.drag(target, dx);
      else swipe.cancel();
    }

    function end(event: TouchEvent) {
      const active = gesture;
      if (!active || event.touches.length || !mobile.matches || interactionOpen()) return cancel();
      const finger = Array.from(event.changedTouches).find(({ identifier }) => identifier === active.id);
      if (!finger) return cancel();
      const dx = finger.clientX - active.x;
      const dy = finger.clientY - active.y;
      const next = targetFor(dx);
      const clearSwipe = next && Math.abs(dx) >= minDistance && Math.abs(dx) >= Math.abs(dy) * axisRatio
        && (active.dragging || event.timeStamp - active.startedAt <= 500);
      // An ordinary link must still tap normally, but not activate after a claimed drag.
      if (event.cancelable && (active.dragging || clearSwipe)) event.preventDefault();
      if (!next || !clearSwipe) return cancel();
      gesture = null;
      surface?.removeEventListener("touchmove", move as EventListener);
      surface = null;
      swipe.open(next, dx);
    }

    document.addEventListener("touchstart", start, passive);
    document.addEventListener("touchend", end, { passive: false });
    document.addEventListener("touchcancel", cancel, passive);
    return () => {
      document.removeEventListener("touchstart", start);
      cancel();
      document.removeEventListener("touchend", end);
      document.removeEventListener("touchcancel", cancel);
    };
  }, [links, pathname, swipe]);
}
