"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase";
import AuthGate from "@/components/AuthGate";
import { relationArray } from "@/lib/relations";
import { showToast } from "@/lib/toast";
import { addShoppingItems } from "@/lib/shopping-items";
import { compareAlphabetically } from "@/lib/alphabetical";
import { RECIPE_BASE_SERVINGS, scaleIngredientAmount } from "@/lib/recipe-portions";
import AddToShopping from "@/components/AddToShopping";

type Ingredient = { recipe_id: string; name: string; amount: string | null; unit: string | null };
type CategoryLink = { category: { name: string; kind: string } | { name: string; kind: string }[] | null };
type Item = { id: number; position: number; servings: number; recipe: { id: string; title: string; categories: CategoryLink[]; ingredients: Ingredient[] } };
type StackRow = { id: number; position: number; servings: number | null; recipe: Omit<Item["recipe"], "ingredients"> };
type MealPlan = { recipe_id: string; plan_date: string; meal_type: "morning" | "lunch" | "evening" };
const mealLabels = { morning: "Morgens", lunch: "Mittags", evening: "Abends" };

function todayKey() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
}
function mealDateLabel(date: string) {
  return new Intl.DateTimeFormat("de-CH", { weekday: "short", day: "numeric", month: "short" }).format(new Date(`${date}T12:00:00`));
}
function ingredientAmount(ingredient: Ingredient, servings: number) {
  return [scaleIngredientAmount(ingredient.amount, servings), ingredient.unit, ingredient.name].filter(Boolean).join(" ");
}

export default function Stack() {
  const supabase = useMemo(() => createClient(), []);
  const [items, setItems] = useState<Item[]>([]);
  const [mealPlans, setMealPlans] = useState<MealPlan[]>([]);
  const [busy, setBusy] = useState(false);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  async function load() {
    const { data, error } = await supabase.from("recipe_stack")
      .select("id,position,servings,recipe:recipes!inner(id,title,categories:recipe_category_links(category:recipe_categories(name,kind)))")
      .order("position");
    if (error) { showToast(`Menüs konnten nicht geladen werden: ${error.message}`, "error"); return; }
    const rows = (data ?? []) as unknown as StackRow[];
    const recipeIds = rows.map(item => item.recipe.id);
    if (!recipeIds.length) { setItems([]); setMealPlans([]); return; }
    const [{ data: ingredients, error: ingredientsError }, { data: plans, error: plansError }] = await Promise.all([
      supabase.from("recipe_ingredients").select("recipe_id,name,amount,unit").in("recipe_id", recipeIds),
      supabase.from("calendar_meals").select("recipe_id,plan_date,meal_type").in("recipe_id", recipeIds).gte("plan_date", todayKey()).order("plan_date"),
    ]);
    if (ingredientsError) { showToast(`Rezeptzutaten konnten nicht geladen werden: ${ingredientsError.message}`, "error"); return; }
    if (plansError) { showToast(`Kalenderzuweisungen konnten nicht geladen werden: ${plansError.message}`, "error"); return; }
    const ingredientsByRecipe = new Map<string, Ingredient[]>();
    for (const ingredient of (ingredients ?? []) as Ingredient[]) ingredientsByRecipe.set(ingredient.recipe_id, [...(ingredientsByRecipe.get(ingredient.recipe_id) ?? []), ingredient]);
    setItems(rows.map(item => ({ ...item, servings: item.servings ?? RECIPE_BASE_SERVINGS, recipe: { ...item.recipe, ingredients: ingredientsByRecipe.get(item.recipe.id) ?? [] } }))
      .sort((a, b) => compareAlphabetically(a.recipe.title, b.recipe.title)));
    setMealPlans((plans ?? []) as MealPlan[]);
  }

  useEffect(() => { void load(); }, []);

  async function remove(id: number) {
    const { error } = await supabase.from("recipe_stack").delete().eq("id", id);
    if (error) { showToast(`Rezept konnte nicht entfernt werden: ${error.message}`, "error"); return; }
    showToast("Rezept aus deinen Menüs und zukünftigen Kalenderzuweisungen entfernt.");
    await load();
  }

  async function adjustServings(item: Item, change: -1 | 1) {
    if (updatingId !== null) return;
    const servings = Math.max(1, Math.min(99, item.servings + change));
    if (servings === item.servings) return;
    setUpdatingId(item.id);
    setItems(current => current.map(entry => entry.id === item.id ? { ...entry, servings } : entry));
    const { error } = await supabase.from("recipe_stack").update({ servings }).eq("id", item.id);
    if (error) {
      setItems(current => current.map(entry => entry.id === item.id ? { ...entry, servings: item.servings } : entry));
      showToast(`Personenzahl konnte nicht gespeichert werden: ${error.message}`, "error");
    }
    setUpdatingId(null);
  }

  async function addStackToShopping() {
    if (!items.length) { showToast("Plane zuerst Rezepte in deinen Menüs ein.", "info"); return; }
    setBusy(true);
    const entries = items.flatMap(item => item.recipe.ingredients.map(ingredient => ({
      name: ingredient.name,
      amount: scaleIngredientAmount(ingredient.amount, item.servings),
      unit: ingredient.unit,
      source_recipe_id: item.recipe.id,
    })));
    if (!entries.length) { showToast("Für die geplanten Rezepte sind keine Zutaten hinterlegt.", "info"); setBusy(false); return; }
    try {
      const result = await addShoppingItems(entries);
      showToast(`${result.added} Zutaten hinzugefügt${result.merged ? `, ${result.merged} Mengen zusammengeführt` : ""}.`);
    } catch (error) {
      showToast(`Zutaten konnten nicht hinzugefügt werden: ${error instanceof Error ? error.message : "Unbekannter Fehler."}`, "error");
    }
    setBusy(false);
  }

  return <AuthGate><main className="container">
    <h1>Deine Menüs</h1><p className="muted">Passe die Personenzahl pro Menü an. Die Rezeptvorlage bleibt auf 4 Personen ausgelegt.</p>
    <div className="row"><button className="btn" onClick={addStackToShopping} disabled={busy || !items.length}>{busy ? "Wird hinzugefügt…" : "Alle Zutaten zum Einkauf hinzufügen"}</button><Link className="btn secondary" href="/shopping">Einkaufsliste öffnen</Link></div>
    <div className="space" /><div className="grid">{items.map((item, index) => {
      const plans = mealPlans.filter(plan => plan.recipe_id === item.recipe.id);
      const categories = item.recipe.categories.flatMap(link => relationArray(link.category));
      const ingredients = [...item.recipe.ingredients].sort((a, b) => compareAlphabetically(a.name, b.name));
      return <article className="card menu-recipe-card" key={item.id}>
        <div className="menu-recipe-header"><span className="badge">#{index + 1}</span><div className="menu-recipe-heading-copy"><h3><Link href={`/recipes/${item.recipe.id}`}>{item.recipe.title}</Link></h3>
          {!!categories.length && <div className="menu-recipe-tags">{categories.map((category, categoryIndex) => <span className="menu-recipe-tag" key={`${category.kind}-${categoryIndex}`}><small>{category.kind === "type" ? "Art" : "Herkunft"}</small>{category.name}</span>)}</div>}
        </div></div>
        <div className="menu-servings-control"><div className="menu-servings-copy"><span>Personen</span><strong>{item.servings}</strong></div><div className="row"><button className="icon-button" onClick={() => void adjustServings(item, -1)} disabled={updatingId === item.id || item.servings <= 1} aria-label="Personenzahl verringern" title="Personenzahl verringern">−</button><button className="icon-button" onClick={() => void adjustServings(item, 1)} disabled={updatingId === item.id || item.servings >= 99} aria-label="Personenzahl erhöhen" title="Personenzahl erhöhen">+</button></div></div>
        {ingredients.length > 0 && <details className="menu-scaled-ingredients"><summary><strong>Zutaten</strong><span>{ingredients.length} · für {item.servings} {item.servings === 1 ? "Person" : "Personen"}</span></summary><ul>{ingredients.map((ingredient, ingredientIndex) => <li key={`${ingredient.recipe_id}-${ingredientIndex}`}>{ingredientAmount(ingredient, item.servings)}</li>)}</ul></details>}
        {plans.length > 0 && <div className="stack-calendar-plans"><span>Im Kalender</span><div>{plans.map(plan => <span className="stack-calendar-plan" key={`${plan.plan_date}-${plan.meal_type}`}>{mealDateLabel(plan.plan_date)} · {mealLabels[plan.meal_type]}</span>)}</div></div>}
        <div className="stack-actions"><AddToShopping recipeId={item.recipe.id} servings={item.servings} /><button className="btn secondary" onClick={() => void remove(item.id)}>Aus Menüs entfernen</button></div>
      </article>;
    })}</div>
    {!items.length && <div className="card">Noch keine Menüs geplant. Öffne ein Rezept und plane es ein.</div>}
  </main></AuthGate>;
}
