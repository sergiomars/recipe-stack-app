"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AdminSectionHeader from "@/components/AdminSectionHeader";
import { showToast } from "@/lib/toast";
import { compareAlphabetically } from "@/lib/alphabetical";

type Recipe = { id: string; title: string; created_by_name: string | null; is_published: boolean };
async function responseError(response: Response) {
  const body = await response.json().catch(() => ({}));
  return body.error ?? body.message ?? "Unbekannter Fehler.";
}

export default function AdminRecipePublicationsDashboard({ adminEmail }: { adminEmail: string }) {
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function load() {
    const response = await fetch("/api/admin/recipe-publications");
    if (!response.ok) { showToast(await responseError(response), "error"); return; }
    const body = await response.json();
    setRecipes([...(body.recipes as Recipe[])].sort((a, b) => compareAlphabetically(a.title, b.title)));
  }
  useEffect(() => { void load(); }, []);

  async function toggle(recipe: Recipe) {
    if (busyId) return;
    setBusyId(recipe.id);
    const response = await fetch(`/api/admin/recipe-publications?id=${encodeURIComponent(recipe.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPublished: !recipe.is_published }),
    });
    if (!response.ok) showToast(await responseError(response), "error");
    else {
      setRecipes(current => current.map(item => item.id === recipe.id ? { ...item, is_published: !recipe.is_published } : item));
      showToast(recipe.is_published ? "Rezept aus dem Grundset entfernt." : "Rezept für alle freigegeben.");
    }
    setBusyId(null);
  }

  const publishedCount = recipes.filter(recipe => recipe.is_published).length;
  return <main className="container admin-page">
    <AdminSectionHeader adminEmail={adminEmail} title="Rezeptfreigaben" description="Bestimme, welche von Nutzern erstellten Rezepte für alle in der Rezeptbibliothek erscheinen." />
    <section className="card admin-management-card">
      <div className="admin-section-title"><div><span className="eyebrow">ÖFFENTLICHES GRUNDSET</span><h2>Nutzerrezepte</h2><p className="muted">{publishedCount} von {recipes.length} Rezepten sind für alle freigegeben.</p></div><span className="admin-count">{recipes.length}</span></div>
      {recipes.length ? <ul className="list admin-recipe-publication-list">{recipes.map(recipe => <li key={recipe.id}>
        <div className="admin-recipe-summary"><strong>{recipe.title}</strong><small className="muted">Erstellt von: {recipe.created_by_name || "Name nicht hinterlegt"}</small><span className={`recipe-publication-status${recipe.is_published ? " is-published" : ""}`}>{recipe.is_published ? "Im öffentlichen Grundset" : "Nur für Ersteller sichtbar"}</span></div>
        <div className="row"><button className={recipe.is_published ? "btn secondary" : "btn"} disabled={busyId !== null} onClick={() => void toggle(recipe)}>{busyId === recipe.id ? "Speichere…" : recipe.is_published ? "Freigabe zurückziehen" : "Für alle freigeben"}</button></div>
      </li>)}</ul> : <div className="admin-empty"><strong>Noch keine Nutzerrezepte</strong><span>Hier erscheinen Rezepte, sobald Nutzer welche erstellen.</span></div>}
    </section>
    <div className="admin-related-link"><span>Alle Rezepte bearbeiten?</span><Link href="/admin/recipes">Zur Rezeptverwaltung →</Link></div>
  </main>;
}
