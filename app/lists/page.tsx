"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import AuthGate from "@/components/AuthGate";
import { createClient } from "@/lib/supabase";
import { showToast } from "@/lib/toast";
import { compareAlphabetically } from "@/lib/alphabetical";
import { useConfirm } from "@/components/ConfirmDialogProvider";

type CustomList = { id: string; name: string; created_at: string };

export default function ListsPage() {
  const [lists, setLists] = useState<CustomList[]>([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const confirm = useConfirm();
  const supabase = createClient();

  async function load() {
    const { data, error } = await supabase.from("custom_lists").select("id,name,created_at");
    if (error) { showToast(`Listen konnten nicht geladen werden: ${error.message}`, "error"); return; }
    setLists([...(data ?? [])].sort((a,b)=>compareAlphabetically(a.name,b.name)));
  }
  useEffect(() => { load(); }, []);

  async function createList(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName || busy) return;
    setBusy(true);
    const { error } = await supabase.from("custom_lists").insert({ name: cleanName });
    if (error) showToast(`Liste konnte nicht erstellt werden: ${error.message}`, "error");
    else { setName(""); showToast(`Liste „${cleanName}“ erstellt.`); await load(); }
    setBusy(false);
  }

  async function deleteList(list: CustomList) {
    if (!await confirm({ title: "Liste löschen?", message: `„${list.name}“ und alle Einträge werden endgültig gelöscht.` })) return;
    const { error } = await supabase.from("custom_lists").delete().eq("id", list.id);
    if (error) showToast(`Liste konnte nicht gelöscht werden: ${error.message}`, "error");
    else { showToast("Liste gelöscht."); await load(); }
  }

  return <AuthGate><main className="container custom-lists-page">
    <header className="custom-lists-heading"><div><span className="eyebrow"><span className="eyebrow-dot"/> DEINE SAMMLUNGEN</span><h1>Listen</h1><p className="muted">Erstelle eigene Listen für Geschenke, Packen, Ideen und alles, was du im Blick behalten möchtest.</p></div></header>
    <section className="card custom-list-create-card"><div><h2>Neue Liste</h2><p className="muted">Gib deiner Liste einen Namen und sammle darin deine Einträge.</p></div>
      <form className="custom-list-create-form" onSubmit={createList}><input aria-label="Listenname" maxLength={80} required placeholder="z. B. Geschenkideen" value={name} onChange={event => setName(event.target.value)} /><button className="btn" disabled={busy}>{busy ? "Wird erstellt…" : "Liste erstellen"}</button></form>
    </section>
    <section className="custom-list-section"><div className="section-heading"><div><h2>Deine Listen</h2><p>{lists.length ? `${lists.length} ${lists.length === 1 ? "Liste" : "Listen"}` : "Deine persönlichen Sammlungen an einem Ort."}</p></div></div>
      {lists.length ? <div className="custom-list-grid">{lists.map((list, index) => <article className="custom-list-card" key={list.id}>
        <Link href={`/lists/${list.id}`} className="custom-list-card-main"><span className="custom-list-card-icon" aria-hidden="true">☷</span><span className="custom-list-card-copy"><strong>{list.name}</strong><small>Geöffnet {new Date(list.created_at).toLocaleDateString("de-CH")}</small></span><span className="custom-list-card-arrow" aria-hidden="true">→</span></Link>
        <button className="custom-list-delete" onClick={() => deleteList(list)} aria-label={`${list.name} löschen`} title="Liste löschen">×</button>
      </article>)}</div> : <div className="admin-empty custom-list-empty"><strong>Hier ist noch Platz für deine Listen</strong><span>Erstelle zum Beispiel eine Geschenk- oder Packliste.</span></div>}
    </section>
  </main></AuthGate>;
}
