"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";
import { showToast } from "@/lib/toast";
import AuthGate from "@/components/AuthGate";
import RecipePhotoField from "@/components/RecipePhotoField";
import { storeRecipePhoto } from "@/lib/recipe-photo";

export default function NewRecipe() {
  const router = useRouter();
  const supabase = createClient();
  const [title,setTitle] = useState("");
  const [description,setDescription] = useState("");
  const [categories,setCategories] = useState<{id:string;name:string;kind:"type"|"origin"}[]>([]);
  const [typeIds,setTypeIds] = useState<string[]>([]);
  const [originId,setOriginId] = useState("");
  const [ingredients,setIngredients] = useState("");
  const [steps,setSteps] = useState("");
  const [busy,setBusy] = useState(false);
  const [photo, setPhoto] = useState<Blob | null>();
  const [processingPhoto, setProcessingPhoto] = useState(false);

  useEffect(() => {
    supabase.from("recipe_categories").select("id,name,kind").order("name").then(({data,error}) => {
      if(error) showToast(`Rezeptarten und Herkünfte konnten nicht geladen werden: ${error.message}`,"error");
      else setCategories(data ?? []);
    });
  }, [supabase]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy || processingPhoto) return;
    setBusy(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { router.replace("/login"); return; }
    const { data: recipe, error } = await supabase
      .from("recipes")
      .insert({title, description, category:null, created_by:user.id, is_published:false})
      .select("id").single();
    if (error || !recipe) { showToast(error?.message ?? "Rezept konnte nicht erstellt werden.","error"); setBusy(false); return; }

    const classificationIds = [...typeIds, originId].filter(Boolean);
    if (classificationIds.length) {
      const {error:categoryError}=await supabase.from("recipe_category_links").insert(classificationIds.map(category_id=>({recipe_id:recipe.id,category_id})));
      if(categoryError){showToast(`Rezept erstellt, Rezeptart oder Herkunft konnten nicht gespeichert werden: ${categoryError.message}`,"error");setBusy(false);return;}
    }

    const ingredientRows = ingredients.split("\n").filter(Boolean).map(line => {
      const m = line.match(/^\\s*([0-9.,]+)?\\s*(\\S+)?\\s+(.+)$/);
      return { recipe_id: recipe.id, amount: m?.[1] ?? null, unit: m?.[2] ?? null, name: m?.[3] ?? line };
    });
    const stepRows = steps.trim() ? [{recipe_id:recipe.id, step_number:1, description:steps.trim()}] : [];
    const {error:ingredientError}=await supabase.from("recipe_ingredients").insert(ingredientRows);
    if(ingredientError){showToast(`Rezept erstellt, Zutaten konnten nicht gespeichert werden: ${ingredientError.message}`,"error");setBusy(false);return;}
    const {error:stepsError}=stepRows.length ? await supabase.from("recipe_steps").insert(stepRows) : {error:null};
    if(stepsError){showToast(`Rezept erstellt, Zubereitung konnte nicht gespeichert werden: ${stepsError.message}`,"error");setBusy(false);return;}
    try {
      if (photo) await storeRecipePhoto(recipe.id, photo);
    } catch {
      showToast("Rezept erstellt. Das Foto konnte nicht gespeichert werden. Du kannst es beim Bearbeiten nochmals wählen.", "error");
      router.push(`/recipes/${recipe.id}/edit`);
      return;
    }
    showToast("Rezept erstellt.");
    router.push(`/recipes/${recipe.id}`);
  }

  return <AuthGate><main className="container">
    <h1>Neues Rezept</h1>
    <form className="form" onSubmit={save}>
      <label>Titel</label><input required value={title} onChange={e=>setTitle(e.target.value)} placeholder="z.B. Spaghetti Carbonara"/>
      <label>Beschreibung</label><textarea value={description} onChange={e=>setDescription(e.target.value)} placeholder="Kurze Beschreibung des Rezepts…" />
      <RecipePhotoField photo={photo} onChange={setPhoto} onProcessing={setProcessingPhoto} disabled={busy} />
      <label>Rezeptarten (Mehrfachauswahl)</label><div className="category-options">{categories.filter(category=>category.kind==="type").map(category=><label className="category-option" key={category.id}><input type="checkbox" checked={typeIds.includes(category.id)} onChange={event=>setTypeIds(current=>event.target.checked?[...current,category.id]:current.filter(id=>id!==category.id))}/>{category.name}</label>)}</div>
      <label htmlFor="recipe-origin">Rezept-Herkunft</label><select id="recipe-origin" value={originId} onChange={event=>setOriginId(event.target.value)}><option value="">Keine ausgewählt</option>{categories.filter(category=>category.kind==="origin").map(category=><option key={category.id} value={category.id}>{category.name}</option>)}</select>
      <label>Zutaten für 4 Personen</label><p className="muted recipe-serving-note">Alle Mengen in diesem Rezept beziehen sich auf 4 Personen. Beim Einplanen in deine Menüs kannst du die Personenzahl anpassen.</p><textarea rows={7} value={ingredients} onChange={e=>setIngredients(e.target.value)} placeholder={"200 g Pasta\n2 Eier\n50 g Parmesan"} />
      <p className="muted">Eine Zutat pro Zeile, z.B. <code>200 g Pasta</code>.</p>
      <label>Zubereitung</label><p className="muted">Überschriften mit <code>## Abschnitt</code>, Absätze durch Leerzeilen trennen, nummerierte Schritte mit <code>1. Schritt</code> oder Aufzählungen mit <code>- Punkt</code> schreiben.</p><textarea rows={10} value={steps} onChange={e=>setSteps(e.target.value)} placeholder={"## Spinatfüllung\n\nZwiebeln andämpfen und Spinat beigeben. Rahm, Eier und Käse verrühren und untermischen.\n\n## Füllen\n\n1. Teig auf ein Blech legen.\n2. Füllung darauf verteilen.\n\n## Backen\n\nCa. 35 Minuten bei 220 °C backen."} />
      <div className="space" />
      <button className="btn" disabled={busy || processingPhoto}>{busy ? "Speichere..." : "Rezept speichern"}</button>
    </form>
  </main></AuthGate>;
}
