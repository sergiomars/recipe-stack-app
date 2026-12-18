"use client";

import { useEffect } from "react";

const mobileNav = "(max-width: 760px), (max-width: 950px) and (hover: none) and (pointer: coarse)";
const edgeInset = 32;
const minDistance = 72;
const axisRatio = 1.5;
const excluded = [
  "a", "button", "input", "textarea", "select", "label", "summary",
  "[contenteditable]:not([contenteditable='false'])",
  "[role='button']", "[role='slider']", "[role='textbox']", "[data-no-tab-swipe]",
].join(", ");

export type SwipeNavigation = (href: string, direction: "next" | "previous") => void;

type Gesture = { id: number; x: number; y: number; started: number };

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
  links: readonly { href: string }[],
  onSwipe: SwipeNavigation,
) {
  useEffect(() => {
    const tab = links.findIndex(({ href }) => href === pathname);
    if (tab < 0) return;
    const mobile = window.matchMedia(mobileNav);
    const passive = { passive: true };
    let gesture: Gesture | null = null;

    function start(event: TouchEvent) {
      gesture = null;
      if (!mobile.matches || event.touches.length !== 1 || interactionOpen() || !canStart(event.target)) return;
      const finger = event.touches[0];
      if (finger.clientX < edgeInset || finger.clientX > document.documentElement.clientWidth - edgeInset) return;
      gesture = { id: finger.identifier, x: finger.clientX, y: finger.clientY, started: performance.now() };
    }

    function move(event: TouchEvent) {
      if (!gesture) return;
      const finger = event.touches[0];
      if (event.touches.length !== 1 || finger.identifier !== gesture.id ||
        (Math.abs(finger.clientY - gesture.y) > 14 && Math.abs(finger.clientX - gesture.x) < Math.abs(finger.clientY - gesture.y) * axisRatio)) {
        gesture = null;
      }
    }

    function end(event: TouchEvent) {
      const active = gesture;
      gesture = null;
      if (!active || event.touches.length || !mobile.matches || interactionOpen() || performance.now() - active.started > 750) return;
      const finger = Array.from(event.changedTouches).find(({ identifier }) => identifier === active.id);
      if (!finger) return;
      const dx = finger.clientX - active.x;
      const dy = finger.clientY - active.y;
      if (Math.abs(dx) < minDistance || Math.abs(dx) < Math.abs(dy) * axisRatio) return;
      const next = links[tab + (dx < 0 ? 1 : -1)];
      if (next) onSwipe(next.href, dx < 0 ? "next" : "previous");
    }

    function cancel() {
      gesture = null;
    }

    // Stay passive so the browser still owns scrolling, zoom and edge gestures.
    document.addEventListener("touchstart", start, passive);
    document.addEventListener("touchmove", move, passive);
    document.addEventListener("touchend", end, passive);
    document.addEventListener("touchcancel", cancel, passive);
    return () => {
      document.removeEventListener("touchstart", start);
      document.removeEventListener("touchmove", move);
      document.removeEventListener("touchend", end);
      document.removeEventListener("touchcancel", cancel);
    };
  }, [links, onSwipe, pathname]);
}
