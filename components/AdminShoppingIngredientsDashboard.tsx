"use client";

import { FormEvent, useEffect, useState } from "react";
import AdminSectionHeader from "@/components/AdminSectionHeader";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { compareAlphabetically } from "@/lib/alphabetical";
import { showToast } from "@/lib/toast";

type Category = "dairy" | "meat" | "bakery" | "produce" | "other";
type Ingredient = { ingredient_key: string; ingredient_name: string; category: Category };
const categories: { id: Category; label: string }[] = [
  { id: "dairy", label: "Milchprodukte" },
  { id: "meat", label: "Fleisch" },
  { id: "bakery", label: "Backwaren" },
  { id: "produce", label: "Obst und Gemüse" },
  { id: "other", label: "Sonstige" },
];
type Draft = { name: string; category: Category };

async function responseError(response: Response) {
  const body = await response.json().catch(() => ({}));
  return body.error ?? body.message ?? "Unbekannter Fehler.";
}

export default function AdminShoppingIngredientsDashboard({ adminEmail }: { adminEmail: string }) {
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState<Category>("other");
  const [busy, setBusy] = useState<string | null>(null);
  const confirm = useConfirm();

  async function load() {
    const response = await fetch("/api/admin/ingredients");
    if (!response.ok) { showToast(await responseError(response), "error"); return; }
    const rows = (await response.json()).ingredients as Ingredient[];
    setIngredients([...rows].sort((a, b) => compareAlphabetically(a.ingredient_name, b.ingredient_name)));
  }
  useEffect(() => { void load(); }, []);

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newName.trim() || busy) return;
    setBusy("new");
    const response = await fetch("/api/admin/ingredients", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: newName, category: newCategory }) });
    if (!response.ok) showToast(await responseError(response), "error");
    else { setNewName(""); showToast("Zutat zum Grundset hinzugefügt."); await load(); }
    setBusy(null);
  }

  async function save(ingredient: Ingredient) {
    const draft = drafts[ingredient.ingredient_key] ?? { name: ingredient.ingredient_name, category: ingredient.category };
    if (!draft.name.trim() || busy) return;
    setBusy(ingredient.ingredient_key);
    const response = await fetch(`/api/admin/ingredients?key=${encodeURIComponent(ingredient.ingredient_key)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft) });
    if (!response.ok) showToast(await responseError(response), "error");
    else { showToast("Grundzutat aktualisiert."); setDrafts(current => { const next = { ...current }; delete next[ingredient.ingredient_key]; return next; }); await load(); }
    setBusy(null);
  }

  async function remove(ingredient: Ingredient) {
    if (!await confirm({ title: "Zutat aus dem Grundset löschen?", message: `„${ingredient.ingredient_name}“ wird aus den Vorschlägen entfernt. Persönliche Favoriten und Einkaufslisten bleiben bestehen.` })) return;
    setBusy(ingredient.ingredient_key);
    const response = await fetch(`/api/admin/ingredients?key=${encodeURIComponent(ingredient.ingredient_key)}`, { method: "DELETE" });
    if (!response.ok) showToast(await responseError(response), "error");
    else { showToast("Zutat aus dem Grundset entfernt."); await load(); }
    setBusy(null);
  }

  function updateDraft(ingredient: Ingredient, changes: Partial<Draft>) {
    setDrafts(current => ({ ...current, [ingredient.ingredient_key]: { ...(current[ingredient.ingredient_key] ?? { name: ingredient.ingredient_name, category: ingredient.category }), ...changes } }));
  }

  return <main className="container admin-page">
    <AdminSectionHeader adminEmail={adminEmail} title="Grundset Zutaten" description="Pflege die Standardzutaten und ihre Standardgruppen für die Einkaufsliste." />
    <section className="card admin-management-card">
      <div className="admin-section-title"><div><span className="eyebrow">EINKAUFSLISTE</span><h2>Grundset ergänzen</h2><p className="muted">Persönliche Kategorieänderungen der Nutzer bleiben davon unberührt.</p></div><span className="admin-count">{ingredients.length}</span></div>
      <form className="admin-shopping-ingredient-create" onSubmit={add}>
        <input required maxLength={120} placeholder="Zutatenname ohne Menge" aria-label="Neue Zutat" value={newName} onChange={event => setNewName(event.target.value)} />
        <select aria-label="Standardkategorie" value={newCategory} onChange={event => setNewCategory(event.target.value as Category)}>{categories.map(category => <option key={category.id} value={category.id}>{category.label}</option>)}</select>
        <button className="btn" disabled={busy !== null}>{busy === "new" ? "Wird ergänzt…" : "+ Zutat ergänzen"}</button>
      </form>
      <ul className="list admin-shopping-ingredient-list">{ingredients.map(ingredient => {
        const draft = drafts[ingredient.ingredient_key] ?? { name: ingredient.ingredient_name, category: ingredient.category };
        return <li key={ingredient.ingredient_key}>
          <input aria-label={`${ingredient.ingredient_name} umbenennen`} maxLength={120} value={draft.name} onChange={event => updateDraft(ingredient, { name: event.target.value })} />
          <select aria-label={`Standardkategorie für ${ingredient.ingredient_name}`} value={draft.category} onChange={event => updateDraft(ingredient, { category: event.target.value as Category })}>{categories.map(category => <option key={category.id} value={category.id}>{category.label}</option>)}</select>
          <div className="row"><button className="btn secondary" disabled={busy !== null} onClick={() => void save(ingredient)}>Speichern</button><button className="btn danger" disabled={busy !== null} onClick={() => void remove(ingredient)}>Löschen</button></div>
        </li>;
      })}</ul>
      {!ingredients.length && <div className="admin-empty"><strong>Noch keine Grundzutaten</strong><span>Ergänze oben die ersten Zutaten.</span></div>}
    </section>
  </main>;
}
