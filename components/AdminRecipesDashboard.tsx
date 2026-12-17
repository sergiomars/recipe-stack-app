"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import AdminSectionHeader from "@/components/AdminSectionHeader";
import AdminRecipePhotoImport from "@/components/AdminRecipePhotoImport";
import RecipePhotoField from "@/components/RecipePhotoField";
import { createClient } from "@/lib/supabase";
import { recipePhotoUrl, storeRecipePhoto } from "@/lib/recipe-photo";
import { relationArray } from "@/lib/relations";
import { showToast } from "@/lib/toast";
import { compareAlphabetically } from "@/lib/alphabetical";
import { useConfirm } from "@/components/ConfirmDialogProvider";

type Category = { id: string; name: string; kind: "type" | "origin" };
type Recipe = {
  id: string; title: string; description: string | null; created_by: string | null; created_by_name: string | null; is_published: boolean;
  categories: { category: Category | Category[] | null }[];
  ingredients: { id: number; name: string; amount: string | null; unit: string | null }[];
  steps: { id: number; step_number: number; description: string }[];
};
async function getError(response: Response) {
  const body = await response.json().catch(() => ({}));
  return body.error ?? body.message ?? "Unbekannter Fehler.";
}

export default function AdminRecipesDashboard({ adminEmail, adminUserId }: { adminEmail: string; adminUserId: string }) {
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [editing, setEditing] = useState<Recipe | null>(null);
  const [ingredientText, setIngredientText] = useState("");
  const [stepText, setStepText] = useState("");
  const [selectedTypeIds, setSelectedTypeIds] = useState<string[]>([]);
  const [selectedOriginId, setSelectedOriginId] = useState("");
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<Blob | null>();
  const [photoRevision, setPhotoRevision] = useState<string>();
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const publicRecipeId = editing?.is_published ? editing.id : undefined;
  const confirm = useConfirm();

  useEffect(() => {
    if (!publicRecipeId) return;
    const abort = new AbortController();
    createClient().from("recipe_photos").select("revision").eq("recipe_id", publicRecipeId)
      .abortSignal(abort.signal).maybeSingle().then(({ data }) => {
        if (!abort.signal.aborted) setPhotoRevision(data?.revision);
      });
    return () => abort.abort();
  }, [publicRecipeId]);

  async function loadData() {
    const [recipeResponse, categoryResponse] = await Promise.all([fetch("/api/admin/recipes"), fetch("/api/admin/categories")]);
    if (!recipeResponse.ok) { showToast(await getError(recipeResponse), "error"); return; }
    if (!categoryResponse.ok) { showToast(await getError(categoryResponse), "error"); return; }
    setRecipes(((await recipeResponse.json()).recipes as Recipe[]).sort((a,b)=>compareAlphabetically(a.title,b.title)));
    setCategories(((await categoryResponse.json()).categories as Category[]).sort((a,b)=>compareAlphabetically(a.name,b.name)));
  }
  useEffect(() => { loadData(); }, []);

  function startEditing(recipe: Recipe) {
    if (editing?.id !== recipe.id) {
      setPhoto(undefined);
      setPhotoRevision(undefined);
    }
    setEditing(recipe);
    setIngredientText([...recipe.ingredients].sort((a,b)=>compareAlphabetically(a.name,b.name)).map(item => [item.amount, item.unit, item.name].filter(Boolean).join(" ")).join("\n"));
    setStepText([...recipe.steps].sort((a, b) => a.step_number - b.step_number).map(step => step.description).join("\n"));
    const assigned = recipe.categories.flatMap(link => relationArray(link.category));
    setSelectedTypeIds(assigned.filter(category => category.kind === "type").map(category => category.id));
    setSelectedOriginId(assigned.find(category => category.kind === "origin")?.id ?? "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveRecipe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || busy || processingPhoto) return;
    const formData = new FormData(event.currentTarget);
    const ingredients = ingredientText.split("\n").map(line => line.trim()).filter(Boolean).map(line => {
      const match = line.match(/^(\d+(?:[.,]\d+)?)(?:\s+(\S+))?\s+(.+)$/);
      return match ? { amount: match[1], unit: match[2] ?? "", name: match[3] } : { amount: "", unit: "", name: line };
    });
    const steps = stepText.trim() ? [stepText.trim()] : [];
    setBusy(true);
    const response = await fetch(`/api/admin/recipes/${editing.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: formData.get("title"), description: formData.get("description"), ingredients, steps, categoryIds: [...selectedTypeIds, selectedOriginId].filter(Boolean) }) }).catch(() => null);
    if (!response?.ok) {
      showToast(response ? await getError(response) : "Rezept konnte nicht gespeichert werden.", "error");
      setBusy(false);
      return;
    }
    try {
      if (editing.is_published) await storeRecipePhoto(editing.id, photo);
    } catch {
      showToast("Rezept gespeichert, aber die Fotoänderung ist fehlgeschlagen. Versuch es nochmals.", "error");
      setBusy(false);
      return;
    }
    showToast("Rezept gespeichert.");
    setEditing(null);
    setBusy(false);
    await loadData();
  }

  async function deleteRecipe(recipe: Recipe) {
    if (!await confirm({ title: "Rezept löschen?", message: `„${recipe.title}“ endgültig löschen? Dieses Rezept wird auch aus den Menüs und Favoriten entfernt.` })) return;
    setBusy(true);
    const response = await fetch(`/api/admin/recipes/${recipe.id}`, { method: "DELETE" });
    if (!response.ok) showToast(await getError(response), "error");
    else { showToast("Rezept gelöscht."); if (editing?.id === recipe.id) setEditing(null); await loadData(); }
    setBusy(false);
  }

  return <main className="container admin-page">
    <AdminSectionHeader adminEmail={adminEmail} title="Rezepte verwalten" description="Rezeptdetails, Zutaten, Zubereitung, Rezeptarten und Herkünfte bearbeiten." />
    {editing && <section className="card admin-edit-card"><div className="admin-section-title"><div><span className="eyebrow">BEARBEITEN</span><h2>{editing.title}</h2><p className="muted">Änderungen werden gespeichert; die Sichtbarkeit steuerst du über Rezeptfreigaben.</p></div></div>
      <form key={editing.id} className="form admin-recipe-form" onSubmit={saveRecipe}>
        <label htmlFor="title">Titel</label><input id="title" name="title" required defaultValue={editing.title}/>
        <label>Rezeptarten (Mehrfachauswahl)</label><div className="category-options">{categories.filter(category=>category.kind==="type").map(category=><label className="category-option" key={category.id}><input type="checkbox" checked={selectedTypeIds.includes(category.id)} onChange={event=>setSelectedTypeIds(current=>event.target.checked?[...current,category.id]:current.filter(id=>id!==category.id))}/>{category.name}</label>)}</div>
        <label htmlFor="admin-recipe-origin">Rezept-Herkunft</label><select id="admin-recipe-origin" value={selectedOriginId} onChange={event=>setSelectedOriginId(event.target.value)}><option value="">Keine ausgewählt</option>{categories.filter(category=>category.kind==="origin").map(category=><option key={category.id} value={category.id}>{category.name}</option>)}</select>
        <label htmlFor="description">Beschreibung</label><textarea id="description" name="description" defaultValue={editing.description ?? ""}/>
        {editing.is_published && <RecipePhotoField
          existing={photoRevision ? recipePhotoUrl(editing.id, photoRevision) : undefined}
          photo={photo} onChange={setPhoto} onProcessing={setProcessingPhoto} disabled={busy || processingPhoto} />}
        <label htmlFor="ingredients">Zutaten für 4 Personen <span className="muted">(eine Zutat pro Zeile)</span></label><p className="muted recipe-serving-note">Die gespeicherten Rezeptmengen bleiben immer auf 4 Personen bezogen.</p><textarea id="ingredients" rows={7} value={ingredientText} onChange={event => setIngredientText(event.target.value)}/>
        <label htmlFor="steps">Zubereitung</label><p className="muted">Überschriften mit <code>## Abschnitt</code>, Absätze durch Leerzeilen trennen, nummerierte Schritte mit <code>1. Schritt</code> oder Aufzählungen mit <code>- Punkt</code> schreiben.</p><textarea id="steps" rows={10} value={stepText} onChange={event => setStepText(event.target.value)}/>
        <div className="row"><button className="btn" disabled={busy || processingPhoto}>{busy ? "Speichere…" : "Änderungen speichern"}</button><button type="button" className="btn secondary" disabled={busy || processingPhoto} onClick={() => setEditing(null)}>Abbrechen</button></div>
      </form>
    </section>}
    <AdminRecipePhotoImport recipes={recipes.filter(recipe => recipe.is_published)} disabled={!!editing || !recipes.length} />
    <AdminRecipePhotoImport
      scope="own-private"
      recipes={recipes.filter(recipe => !recipe.is_published && recipe.created_by === adminUserId)}
      disabled={!!editing || !recipes.length}
    />
    <section className="card admin-management-card">
      <div className="admin-section-title"><div><span className="eyebrow">REZEPTBIBLIOTHEK</span><h2>Alle Rezepte</h2><p className="muted">Wähle ein Rezept, um es zu bearbeiten oder zu löschen.</p></div><span className="admin-count">{recipes.length}</span></div>
      {recipes.length ? <ul className="list admin-recipe-list">{recipes.map(recipe => {
        const classifications = recipe.categories.flatMap(link => relationArray(link.category));
        const names = [classifications.find(category=>category.kind==="type")?.name, classifications.find(category=>category.kind==="origin")?.name].filter(Boolean);
        return <li key={recipe.id}>
          <div className="admin-recipe-summary"><strong>{recipe.title}</strong><small className="muted">Erstellt von: {recipe.created_by_name || (recipe.created_by ? "Name nicht hinterlegt" : "Import / System")}</small><small className="muted">{names.join(" · ") || "Ohne Rezeptart oder Herkunft"}</small>{recipe.created_by && <span className={`recipe-publication-status${recipe.is_published ? " is-published" : ""}`}>{recipe.is_published ? "Öffentlich" : "Privat"}</span>}</div>
          <div className="row"><button className="btn secondary" disabled={busy || processingPhoto} onClick={() => startEditing(recipe)}>Bearbeiten</button><button className="btn danger" disabled={busy || processingPhoto} onClick={() => deleteRecipe(recipe)}>Löschen</button></div>
        </li>;
      })}</ul> : <div className="admin-empty"><strong>Keine Rezepte gefunden</strong><span>Die Rezeptbibliothek ist momentan leer.</span></div>}
    </section>
    <div className="admin-related-link"><span>Rezeptfreigaben und Kategorien pflegen?</span><Link href="/admin/recipe-publications">Rezeptfreigaben →</Link><Link href="/admin/recipe-types">Rezeptarten →</Link><Link href="/admin/recipe-origins">Rezept-Herkünfte →</Link></div>
  </main>;
}
