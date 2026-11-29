"use client";

import Link from "next/link";
import { useState } from "react";
import { createClient } from "@/lib/supabase";
import { showToast } from "@/lib/toast";

export type HiddenRecipe = { id: string; title: string; description: string | null };

export default function HiddenRecipesList({ initialRecipes }: { initialRecipes: HiddenRecipe[] }) {
  const [recipes, setRecipes] = useState(initialRecipes);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function unhide(recipe: HiddenRecipe) {
    setBusyId(recipe.id);
    const { error } = await createClient().from("recipe_hidden_by_users").delete().eq("recipe_id", recipe.id);
    if (error) showToast(`Rezept konnte nicht eingeblendet werden: ${error.message}`, "error");
    else {
      setRecipes(current => current.filter(item => item.id !== recipe.id));
      showToast(`„${recipe.title}“ ist wieder in deiner Übersicht.`);
    }
    setBusyId(null);
  }

  return recipes.length ? <ul className="list hidden-recipes-list">{recipes.map(recipe => <li key={recipe.id}>
    <div className="hidden-recipe-copy"><Link href={`/recipes/${recipe.id}`}><strong>{recipe.title}</strong></Link>{recipe.description && <small className="muted">{recipe.description}</small>}</div>
    <button className="btn secondary" disabled={busyId !== null} onClick={() => unhide(recipe)}>{busyId === recipe.id ? "Wird eingeblendet…" : "Wieder einblenden"}</button>
  </li>)}</ul> : <div className="admin-empty"><strong>Keine ausgeblendeten Rezepte</strong><span>Rezepte, die du ausblendest, erscheinen hier.</span></div>;
}
