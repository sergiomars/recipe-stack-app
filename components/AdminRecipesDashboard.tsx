"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AdminSectionHeader from "@/components/AdminSectionHeader";
import AdminRecipePhotoImport from "@/components/AdminRecipePhotoImport";
import { relationArray } from "@/lib/relations";
import { showToast } from "@/lib/toast";
import { compareAlphabetically } from "@/lib/alphabetical";
import { useConfirm } from "@/components/ConfirmDialogProvider";

import { getAdminRecipeError, type AdminRecipeSummary } from "@/lib/admin-recipe-editor";

export default function AdminRecipesDashboard({ adminEmail }: { adminEmail: string }) {
  const [recipes, setRecipes] = useState<AdminRecipeSummary[]>([]);
  const [busy, setBusy] = useState(false);
  const confirm = useConfirm();

  async function loadData() {
    const response = await fetch("/api/admin/recipes").catch(() => null);
    if (!response?.ok) {
      showToast(response ? await getAdminRecipeError(response) : "Rezepte konnten nicht geladen werden.", "error");
      return;
    }
    setRecipes(((await response.json()).recipes as AdminRecipeSummary[]).sort((a, b) => compareAlphabetically(a.title, b.title)));
  }
  useEffect(() => { loadData(); }, []);

  async function deleteRecipe(recipe: AdminRecipeSummary) {
    if (!await confirm({ title: "Rezept löschen?", message: `„${recipe.title}“ endgültig löschen? Dieses Rezept wird auch aus den Menüs und Favoriten entfernt.` })) return;
    setBusy(true);
    const response = await fetch(`/api/admin/recipes/${recipe.id}`, { method: "DELETE" });
    if (!response.ok) showToast(await getAdminRecipeError(response), "error");
    else { showToast("Rezept gelöscht."); await loadData(); }
    setBusy(false);
  }

  return <main className="container admin-page">
    <AdminSectionHeader adminEmail={adminEmail} title="Rezepte verwalten" description="Rezeptdetails, Zutaten, Zubereitung, Rezeptarten und Herkünfte bearbeiten." />
    <AdminRecipePhotoImport recipes={recipes} disabled={!recipes.length} />
    <section className="card admin-management-card">
      <div className="admin-section-title"><div><span className="eyebrow">REZEPTBIBLIOTHEK</span><h2>Alle Rezepte</h2><p className="muted">Wähle ein Rezept, um es zu bearbeiten oder zu löschen.</p></div><span className="admin-count">{recipes.length}</span></div>
      {recipes.length ? <ul className="list admin-recipe-list">{recipes.map(recipe => {
        const classifications = recipe.categories.flatMap(link => relationArray(link.category));
        const names = [classifications.find(category=>category.kind==="type")?.name, classifications.find(category=>category.kind==="origin")?.name].filter(Boolean);
        return <li key={recipe.id}>
          <div className="admin-recipe-summary"><strong>{recipe.title}</strong><small className="muted">Erstellt von: {recipe.created_by_name || (recipe.created_by ? "Name nicht hinterlegt" : "Import / System")}</small><small className="muted">{names.join(" · ") || "Ohne Rezeptart oder Herkunft"}</small>{recipe.created_by && <span className={`recipe-publication-status${recipe.is_published ? " is-published" : ""}`}>{recipe.is_published ? "Öffentlich" : "Privat"}</span>}</div>
          <div className="row"><Link className="btn secondary" href={`/admin/recipes/${recipe.id}/edit`} prefetch={false}>Bearbeiten</Link><button className="btn danger" disabled={busy} onClick={() => deleteRecipe(recipe)}>Löschen</button></div>
        </li>;
      })}</ul> : <div className="admin-empty"><strong>Keine Rezepte gefunden</strong><span>Die Rezeptbibliothek ist momentan leer.</span></div>}
    </section>
    <div className="admin-related-link"><span>Rezeptfreigaben und Kategorien pflegen?</span><Link href="/admin/recipe-publications">Rezeptfreigaben →</Link><Link href="/admin/recipe-types">Rezeptarten →</Link><Link href="/admin/recipe-origins">Rezept-Herkünfte →</Link></div>
  </main>;
}
