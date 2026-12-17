"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { recipePhotoUrl } from "@/lib/recipe-photo";

const readyCallbacks = new WeakMap<Element, () => void>();
let imageObserver: IntersectionObserver | undefined;

function watchImage(element: Element, onReady: () => void) {
  if (typeof IntersectionObserver === "undefined") {
    onReady();
    return;
  }
  // Native lazy loading can still fetch pictures several screens away.
  // Share one observer and start photos just before the card scrolls into view.
  const observer = imageObserver ??= new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      const ready = readyCallbacks.get(entry.target);
      readyCallbacks.delete(entry.target);
      ready?.();
    }
  }, { rootMargin: "200px 0px" });
  readyCallbacks.set(element, onReady);
  observer.observe(element);
  return () => {
    observer.unobserve(element);
    readyCallbacks.delete(element);
  };
}

export default function RecipeCardPhoto({ id, title, revision }: { id: string; title: string; revision?: string }) {
  const link = useRef<HTMLAnchorElement>(null);
  const [nearViewport, setNearViewport] = useState(false);
  const [failedSrc, setFailedSrc] = useState<string>();
  const src = revision ? recipePhotoUrl(id, revision, "thumbnail") : undefined;
  useEffect(() => {
    if (!src || !link.current || nearViewport) return;
    return watchImage(link.current, () => setNearViewport(true));
  }, [src, nearViewport]);
  return <Link ref={link} href={`/recipes/${id}`} className="recipe-card-photo" aria-label={`Rezept öffnen: ${title}`} prefetch={false}>
    {nearViewport && src && src !== failedSrc
      ? <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailedSrc(src)} />
      : <span className="recipe-card-photo-placeholder" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 4.75h10.5A3.5 3.5 0 0 1 19 8.25v11H8.5A3.5 3.5 0 0 1 5 15.75v-11Z"/>
          <path d="M5 15.5A3.5 3.5 0 0 1 8.5 12H19M9 8h6"/>
        </svg>
      </span>}
  </Link>;
}
