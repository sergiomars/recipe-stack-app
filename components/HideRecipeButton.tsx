"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";
import { showToast } from "@/lib/toast";

export default function HideRecipeButton({ recipeId, initiallyHidden }: { recipeId: string; initiallyHidden: boolean }) {
  const [hidden, setHidden] = useState(initiallyHidden);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function hide() {
    if (busy) return;
    setBusy(true);
    const { error } = await createClient().from("recipe_hidden_by_users").insert({ recipe_id: recipeId });
    if (error) {
      showToast(`Rezept konnte nicht ausgeblendet werden: ${error.message}`, "error");
      setBusy(false);
      return;
    }
    setHidden(true);
    showToast("Rezept aus deiner Übersicht ausgeblendet.");
    router.replace("/recipes");
    router.refresh();
  }

  if (hidden) return <Link className="recipe-hidden-status" href="/recipes/hidden">Ausgeblendet · verwalten</Link>;
  return <button className="btn secondary" onClick={hide} disabled={busy} title="Aus der Rezeptübersicht ausblenden">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 5.2A10.9 10.9 0 0 1 12 5c5 0 8.5 4.1 9.5 7-.4 1.1-1.2 2.3-2.3 3.4M6.2 6.2C3.9 7.7 2.8 10 2.5 12c.5 1.5 1.5 3.1 3.3 4.5A9.7 9.7 0 0 0 12 19c1 0 1.9-.1 2.8-.4"/></svg>
    {busy ? "Wird ausgeblendet…" : "Ausblenden"}
  </button>;
}
