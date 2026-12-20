"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import RecipePhotoField from "@/components/RecipePhotoField";
import { createClient } from "@/lib/supabase";
import { recipePhotoUrl, storeRecipePhoto } from "@/lib/recipe-photo";
import { relationArray } from "@/lib/relations";
import { showToast } from "@/lib/toast";
import { compareAlphabetically } from "@/lib/alphabetical";
import { getAdminRecipeError, type AdminRecipe, type AdminRecipeCategory } from "@/lib/admin-recipe-editor";

export default function AdminRecipeEditor({ recipe, categories }: { recipe: AdminRecipe; categories: AdminRecipeCategory[] }) {
  const router = useRouter();
  const [ingredientText, setIngredientText] = useState(() => [...recipe.ingredients]
    .sort((a, b) => compareAlphabetically(a.name, b.name))
    .map(item => [item.amount, item.unit, item.name].filter(Boolean).join(" ")).join("\n"));
  const [stepText, setStepText] = useState(() => [...recipe.steps]
    .sort((a, b) => a.step_number - b.step_number).map(step => step.description).join("\n"));
  const assigned = recipe.categories.flatMap(link => relationArray(link.category));
  const [selectedTypeIds, setSelectedTypeIds] = useState(() => assigned.filter(category => category.kind === "type").map(category => category.id));
  const [selectedOriginId, setSelectedOriginId] = useState(() => assigned.find(category => category.kind === "origin")?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<Blob | null>();
  const [photoRevision, setPhotoRevision] = useState<string>();
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const publicRecipeId = recipe.is_published ? recipe.id : undefined;

  useEffect(() => {
    if (!publicRecipeId) return;
    const abort = new AbortController();
    createClient().from("recipe_photos").select("revision").eq("recipe_id", publicRecipeId)
      .abortSignal(abort.signal).maybeSingle().then(({ data }) => {
        if (!abort.signal.aborted) setPhotoRevision(data?.revision);
      });
    return () => abort.abort();
  }, [publicRecipeId]);

  async function saveRecipe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || processingPhoto) return;
    const formData = new FormData(event.currentTarget);
    const ingredients = ingredientText.split("\n").map(line => line.trim()).filter(Boolean).map(line => {
      const match = line.match(/^(\d+(?:[.,]\d+)?)(?:\s+(\S+))?\s+(.+)$/);
      return match ? { amount: match[1], unit: match[2] ?? "", name: match[3] } : { amount: "", unit: "", name: line };
    });
    const steps = stepText.trim() ? [stepText.trim()] : [];
    setBusy(true);
    const response = await fetch(`/api/admin/recipes/${recipe.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: formData.get("title"), description: formData.get("description"), ingredients, steps, categoryIds: [...selectedTypeIds, selectedOriginId].filter(Boolean) }) }).catch(() => null);
    if (!response?.ok) {
      showToast(response ? await getAdminRecipeError(response) : "Rezept konnte nicht gespeichert werden.", "error");
      setBusy(false);
      return;
    }
    try {
      if (recipe.is_published) await storeRecipePhoto(recipe.id, photo);
    } catch {
      showToast("Rezept gespeichert, aber die Fotoänderung ist fehlgeschlagen. Versuch es nochmals.", "error");
      setBusy(false);
      return;
    }
    showToast("Rezept gespeichert.");
    router.replace("/admin/recipes");
  }

  return <main className="container admin-page">
    <Link className="custom-list-back" href="/admin/recipes">← Zurück zur Rezeptverwaltung</Link>
    <section className="card own-recipe-editor-card">
      <span className="badge">Adminbereich</span>
      <h1>Rezept bearbeiten</h1>
      <p className="muted">Die Sichtbarkeit steuerst du weiterhin über die Rezeptfreigaben.</p>
      <form className="form own-recipe-editor-form" onSubmit={saveRecipe}>
        <label htmlFor="title">Titel</label><input id="title" name="title" required defaultValue={recipe.title}/>
        <label>Rezeptarten (Mehrfachauswahl)</label><div className="category-options">{categories.filter(category=>category.kind==="type").map(category=><label className="category-option" key={category.id}><input type="checkbox" checked={selectedTypeIds.includes(category.id)} onChange={event=>setSelectedTypeIds(current=>event.target.checked?[...current,category.id]:current.filter(id=>id!==category.id))}/>{category.name}</label>)}</div>
        <label htmlFor="admin-recipe-origin">Rezept-Herkunft</label><select id="admin-recipe-origin" value={selectedOriginId} onChange={event=>setSelectedOriginId(event.target.value)}><option value="">Keine ausgewählt</option>{categories.filter(category=>category.kind==="origin").map(category=><option key={category.id} value={category.id}>{category.name}</option>)}</select>
        <label htmlFor="description">Beschreibung</label><textarea id="description" name="description" defaultValue={recipe.description ?? ""}/>
        {recipe.is_published && <RecipePhotoField
          existing={photoRevision ? recipePhotoUrl(recipe.id, photoRevision) : undefined}
          photo={photo} onChange={setPhoto} onProcessing={setProcessingPhoto} disabled={busy || processingPhoto} />}
        <label htmlFor="ingredients">Zutaten für 4 Personen <span className="muted">(eine Zutat pro Zeile)</span></label><p className="muted recipe-serving-note">Die gespeicherten Rezeptmengen bleiben immer auf 4 Personen bezogen.</p><textarea id="ingredients" rows={7} value={ingredientText} onChange={event => setIngredientText(event.target.value)}/>
        <label htmlFor="steps">Zubereitung</label><p className="muted">Überschriften mit <code>## Abschnitt</code>, Absätze durch Leerzeilen trennen, nummerierte Schritte mit <code>1. Schritt</code> oder Aufzählungen mit <code>- Punkt</code> schreiben.</p><textarea id="steps" rows={10} value={stepText} onChange={event => setStepText(event.target.value)}/>
        <div className="row"><button className="btn" disabled={busy || processingPhoto}>{busy ? "Speichere…" : "Änderungen speichern"}</button><Link className="btn secondary" href="/admin/recipes">Abbrechen</Link></div>
      </form>
    </section>
  </main>;
}
