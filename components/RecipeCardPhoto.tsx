"use client";

import Link from "next/link";
import { useState } from "react";
import { recipePhotoUrl } from "@/lib/recipe-photo";

export default function RecipeCardPhoto({ id, title, revision }: { id: string; title: string; revision?: string }) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const src = revision ? recipePhotoUrl(id, revision, "thumbnail") : undefined;
  return <Link href={`/recipes/${id}`} className="recipe-card-photo" aria-label={`Rezept öffnen: ${title}`} prefetch={false}>
    {src && src !== failedSrc
      ? <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailedSrc(src)} />
      : <span className="recipe-card-photo-placeholder" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 4.75h10.5A3.5 3.5 0 0 1 19 8.25v11H8.5A3.5 3.5 0 0 1 5 15.75v-11Z"/>
          <path d="M5 15.5A3.5 3.5 0 0 1 8.5 12H19M9 8h6"/>
        </svg>
      </span>}
  </Link>;
}
