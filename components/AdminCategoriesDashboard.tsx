"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import AdminSectionHeader from "@/components/AdminSectionHeader";
import { showToast } from "@/lib/toast";
import { compareAlphabetically } from "@/lib/alphabetical";
import { useConfirm } from "@/components/ConfirmDialogProvider";

type Category = { id: string; name: string };
async function getError(response: Response) {
  const body = await response.json().catch(() => ({}));
  return body.error ?? body.message ?? "Unbekannter Fehler.";
}

export default function AdminCategoriesDashboard({ adminEmail }: { adminEmail: string }) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [newCategory, setNewCategory] = useState("");
  const [busy, setBusy] = useState(false);
  const confirm = useConfirm();

  async function loadCategories() {
    const response = await fetch("/api/admin/categories");
    if (!response.ok) { showToast(await getError(response), "error"); return; }
    setCategories(((await response.json()).categories as Category[]).sort((a,b)=>compareAlphabetically(a.name,b.name)));
  }
  useEffect(() => { loadCategories(); }, []);

  async function addCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true);
    const response = await fetch("/api/admin/categories", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: newCategory }) });
    if (!response.ok) showToast(await getError(response), "error");
    else { setNewCategory(""); showToast("Kategorie erstellt."); await loadCategories(); }
    setBusy(false);
  }

  async function deleteCategory(category: Category) {
    if (!await confirm({ title: "Kategorie löschen?", message: `„${category.name}“ wird auch aus allen Rezepten entfernt.` })) return;
    setBusy(true);
    const response = await fetch(`/api/admin/categories?id=${encodeURIComponent(category.id)}`, { method: "DELETE" });
    if (!response.ok) showToast(await getError(response), "error");
    else { showToast("Kategorie gelöscht."); await loadCategories(); }
    setBusy(false);
  }

  return <main className="container admin-page">
    <AdminSectionHeader adminEmail={adminEmail} title="Kategorien verwalten" description="Kategorien erstellen und pflegen, die Rezepte thematisch ordnen." />
    <section className="card admin-management-card">
      <div className="admin-section-title"><div><span className="eyebrow">REZEPTSTRUKTUR</span><h2>Kategorien</h2><p className="muted">Kategorien können mehreren Rezepten zugewiesen werden.</p></div><span className="admin-count">{categories.length}</span></div>
      <form className="admin-invite-form" onSubmit={addCategory}>
        <input required maxLength={50} placeholder="Name der neuen Kategorie" value={newCategory} onChange={event => setNewCategory(event.target.value)} />
        <button className="btn" disabled={busy}>{busy ? "Bitte warten…" : "Kategorie erstellen"}</button>
      </form>
      {categories.length ? <ul className="list admin-category-list">{categories.map(category => <li key={category.id}>
        <div className="admin-category-name"><span className="admin-category-mark">◈</span><strong>{category.name}</strong></div>
        <button className="btn danger" disabled={busy} onClick={() => deleteCategory(category)}>Löschen</button>
      </li>)}</ul> : <div className="admin-empty"><strong>Noch keine Kategorien</strong><span>Erstelle oben eine Kategorie, um Rezepte zu ordnen.</span></div>}
    </section>
    <div className="admin-related-link"><span>Rezepte direkt bearbeiten?</span><Link href="/admin/recipes">Zur Rezeptverwaltung →</Link></div>
  </main>;
}
