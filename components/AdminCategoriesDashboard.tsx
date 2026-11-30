"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import AdminSectionHeader from "@/components/AdminSectionHeader";
import { showToast } from "@/lib/toast";
import { compareAlphabetically } from "@/lib/alphabetical";
import { useConfirm } from "@/components/ConfirmDialogProvider";

type Category = { id: string; name: string; kind: "type" | "origin" };
async function getError(response: Response) {
  const body = await response.json().catch(() => ({}));
  return body.error ?? body.message ?? "Unbekannter Fehler.";
}

export default function AdminCategoriesDashboard({ adminEmail, kind }: { adminEmail: string; kind: "type" | "origin" }) {
  const label = kind === "type" ? "Rezeptarten" : "Rezept-Herkünfte";
  const singular = kind === "type" ? "Rezeptart" : "Rezept-Herkunft";
  const [categories, setCategories] = useState<Category[]>([]);
  const [newCategory, setNewCategory] = useState("");
  const [busy, setBusy] = useState(false);
  const confirm = useConfirm();

  async function loadCategories() {
    const response = await fetch(`/api/admin/categories?kind=${kind}`);
    if (!response.ok) { showToast(await getError(response), "error"); return; }
    setCategories(((await response.json()).categories as Category[]).sort((a,b)=>compareAlphabetically(a.name,b.name)));
  }
  useEffect(() => { loadCategories(); }, []);

  async function addCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true);
    const response = await fetch("/api/admin/categories", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: newCategory, kind }) });
    if (!response.ok) showToast(await getError(response), "error");
    else { setNewCategory(""); showToast(`${singular} erstellt.`); await loadCategories(); }
    setBusy(false);
  }

  async function deleteCategory(category: Category) {
    if (!await confirm({ title: `${singular} löschen?`, message: `„${category.name}“ wird auch aus allen Rezepten entfernt.` })) return;
    setBusy(true);
    const response = await fetch(`/api/admin/categories?id=${encodeURIComponent(category.id)}`, { method: "DELETE" });
    if (!response.ok) showToast(await getError(response), "error");
    else { showToast(`${singular} gelöscht.`); await loadCategories(); }
    setBusy(false);
  }

  return <main className="container admin-page">
    <AdminSectionHeader adminEmail={adminEmail} title={`${label} verwalten`} description={`${label} erstellen und pflegen, um Rezepte einzuordnen.`} />
    <section className="card admin-management-card">
      <div className="admin-section-title"><div><span className="eyebrow">REZEPTSTRUKTUR</span><h2>{label}</h2><p className="muted">Jedes Rezept kann eine {singular.toLowerCase()} erhalten.</p></div><span className="admin-count">{categories.length}</span></div>
      <form className="admin-invite-form" onSubmit={addCategory}>
        <input required maxLength={50} placeholder={`Name der neuen ${singular.toLowerCase()}`} value={newCategory} onChange={event => setNewCategory(event.target.value)} />
        <button className="btn" disabled={busy}>{busy ? "Bitte warten…" : `${singular} erstellen`}</button>
      </form>
      {categories.length ? <ul className="list admin-category-list">{categories.map(category => <li key={category.id}>
        <div className="admin-category-name"><span className="admin-category-mark">◈</span><strong>{category.name}</strong></div>
        <button className="btn danger" disabled={busy} onClick={() => deleteCategory(category)}>Löschen</button>
      </li>)}</ul> : <div className="admin-empty"><strong>Noch keine {label}</strong><span>Erstelle oben eine {singular.toLowerCase()}, um Rezepte einzuordnen.</span></div>}
    </section>
    <div className="admin-related-link"><span>Weitere Rezeptdaten verwalten?</span><Link href={kind === "type" ? "/admin/recipe-origins" : "/admin/recipe-types"}>Zu {kind === "type" ? "Rezept-Herkünften" : "Rezeptarten"} →</Link><Link href="/admin/recipes">Zur Rezeptverwaltung →</Link></div>
  </main>;
}
