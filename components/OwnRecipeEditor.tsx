"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import AuthGate from "@/components/AuthGate";
import { createClient } from "@/lib/supabase";
import { compareAlphabetically } from "@/lib/alphabetical";
import { showToast } from "@/lib/toast";
import RecipePhotoField from "@/components/RecipePhotoField";
import { recipePhotoUrl, storeRecipePhoto } from "@/lib/recipe-photo";

type Category = { id: string; name: string; kind: "type" | "origin" };
type RecipeData = { title: string; description: string | null };
type Ingredient = { name: string; amount: string | null; unit: string | null };
type RecipeStep = { step_number: number; description: string };

export default function OwnRecipeEditor({ recipeId }: { recipeId: string }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [recipe, setRecipe] = useState<RecipeData | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [typeIds, setTypeIds] = useState<string[]>([]);
  const [originId, setOriginId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [ingredients, setIngredients] = useState("");
  const [steps, setSteps] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<Blob | null>();
  const [photoRevision, setPhotoRevision] = useState<string>();
  const [processingPhoto, setProcessingPhoto] = useState(false);

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { router.replace("/login"); return; }
    const { data: foundRecipe, error: recipeError } = await supabase.from("recipes").select("id,title,description,created_by").eq("id", recipeId).maybeSingle();
    if (recipeError || !foundRecipe) {
      showToast(recipeError?.message ?? "Rezept nicht gefunden.", "error");
      router.replace("/recipes");
      return;
    }
    if (foundRecipe.created_by !== user.id) {
      showToast("Du kannst nur Rezepte bearbeiten, die du selbst erstellt hast.", "error");
      router.replace(`/recipes/${recipeId}`);
      return;
    }
    const [{ data: categoryData, error: categoryError }, { data: links, error: linksError }, { data: ingredientData, error: ingredientError }, { data: stepData, error: stepError }, { data: existingPhoto }] = await Promise.all([
      supabase.from("recipe_categories").select("id,name,kind"),
      supabase.from("recipe_category_links").select("category_id").eq("recipe_id", recipeId),
      supabase.from("recipe_ingredients").select("name,amount,unit").eq("recipe_id", recipeId),
      supabase.from("recipe_steps").select("step_number,description").eq("recipe_id", recipeId).order("step_number"),
      supabase.from("recipe_photos").select("revision").eq("recipe_id", recipeId).maybeSingle(),
    ]);
    const error = categoryError ?? linksError ?? ingredientError ?? stepError;
    if (error) { showToast(`Rezeptdaten konnten nicht geladen werden: ${error.message}`, "error"); setLoading(false); return; }
    const recipeInfo = { title: foundRecipe.title, description: foundRecipe.description };
    setRecipe(recipeInfo);
    setPhotoRevision(existingPhoto?.revision);
    setTitle(recipeInfo.title);
    setDescription(recipeInfo.description ?? "");
    setCategories([...(categoryData ?? [])].sort((a,b)=>compareAlphabetically(a.name,b.name)));
    const linkedIds = new Set((links ?? []).map(link => link.category_id));
    setTypeIds((categoryData ?? []).filter(category => category.kind === "type" && linkedIds.has(category.id)).map(category => category.id));
    setOriginId((categoryData ?? []).find(category => category.kind === "origin" && linkedIds.has(category.id))?.id ?? "");
    setIngredients([...(ingredientData ?? [])].sort((a,b)=>compareAlphabetically(a.name,b.name)).map((item: Ingredient) => [item.amount, item.unit, item.name].filter(Boolean).join(" ")).join("\n"));
    setSteps([...(stepData ?? [])].sort((a,b)=>(a as RecipeStep).step_number-(b as RecipeStep).step_number).map((step: RecipeStep) => step.description).join("\n"));
    setLoading(false);
  }, [recipeId, router, supabase]);

  useEffect(() => { load(); }, [load]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || processingPhoto) return;
    setBusy(true);
    const ingredientRows = ingredients.split("\n").map(line => line.trim()).filter(Boolean).map(line => {
      const match = line.match(/^(\d+(?:[.,]\d+)?)(?:\s+(\S+))?\s+(.+)$/);
      return match ? { amount: match[1], unit: match[2] ?? "", name: match[3] } : { amount: "", unit: "", name: line };
    });
    const response = await fetch(`/api/recipes/${recipeId}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, description, ingredients: ingredientRows, steps: steps.trim() ? [steps.trim()] : [], categoryIds: [...typeIds, originId].filter(Boolean) }),
    }).catch(() => null);
    if (!response?.ok) {
      const body = await response?.json().catch(() => ({})) ?? {};
      showToast(body.error ?? "Rezept konnte nicht gespeichert werden.", "error");
      setBusy(false);
      return;
    }
    try {
      await storeRecipePhoto(recipeId, photo);
    } catch {
      showToast("Rezept gespeichert, aber die Fotoänderung ist fehlgeschlagen. Versuch es nochmals.", "error");
      setBusy(false);
      return;
    }
    showToast("Rezept gespeichert.");
    router.replace(`/recipes/${recipeId}`);
    router.refresh();
  }

  return <AuthGate><main className="container">
    {loading ? <p className="muted">Rezept wird geladen…</p> : recipe && <>
      <Link href={`/recipes/${recipeId}`} className="custom-list-back">← Zurück zum Rezept</Link>
      <section className="card own-recipe-editor-card"><span className="badge">Von dir erstellt</span><h1>Rezept bearbeiten</h1><p className="muted">Passe Titel, Zutaten und Zubereitung an.</p>
        <form className="form own-recipe-editor-form" onSubmit={save}>
          <label htmlFor="own-recipe-title">Titel</label><input id="own-recipe-title" required value={title} onChange={event=>setTitle(event.target.value)} />
          <label>Rezeptarten (Mehrfachauswahl)</label><div className="category-options">{categories.filter(category=>category.kind==="type").map(category=><label className="category-option" key={category.id}><input type="checkbox" checked={typeIds.includes(category.id)} onChange={event=>setTypeIds(current=>event.target.checked?[...current,category.id]:current.filter(id=>id!==category.id))}/>{category.name}</label>)}</div>
          <label htmlFor="own-recipe-origin">Rezept-Herkunft</label><select id="own-recipe-origin" value={originId} onChange={event=>setOriginId(event.target.value)}><option value="">Keine ausgewählt</option>{categories.filter(category=>category.kind==="origin").map(category=><option key={category.id} value={category.id}>{category.name}</option>)}</select>
          <label htmlFor="own-recipe-description">Beschreibung</label><textarea id="own-recipe-description" value={description} onChange={event=>setDescription(event.target.value)} />
          <RecipePhotoField existing={photoRevision ? recipePhotoUrl(recipeId, photoRevision) : undefined} photo={photo} onChange={setPhoto} onProcessing={setProcessingPhoto} disabled={busy} />
          <label htmlFor="own-recipe-ingredients">Zutaten für 4 Personen <span className="muted">(eine pro Zeile)</span></label><p className="muted recipe-serving-note">Die gespeicherten Rezeptmengen bleiben immer auf 4 Personen bezogen.</p><textarea id="own-recipe-ingredients" rows={8} value={ingredients} onChange={event=>setIngredients(event.target.value)} />
          <label htmlFor="own-recipe-steps">Zubereitung</label><p className="muted">Überschriften mit <code>## Abschnitt</code>, Absätze durch Leerzeilen trennen, nummerierte Schritte mit <code>1. Schritt</code> oder Aufzählungen mit <code>- Punkt</code> schreiben.</p><textarea id="own-recipe-steps" rows={10} value={steps} onChange={event=>setSteps(event.target.value)} />
          <div className="row"><button className="btn" disabled={busy || processingPhoto}>{busy ? "Speichere…" : "Änderungen speichern"}</button><Link className="btn secondary" href={`/recipes/${recipeId}`}>Abbrechen</Link></div>
        </form>
      </section>
    </>}
  </main></AuthGate>;
}
