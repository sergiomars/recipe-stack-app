"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import AuthGate from "@/components/AuthGate";
import { createClient } from "@/lib/supabase";
import { showToast } from "@/lib/toast";
import { compareAlphabetically } from "@/lib/alphabetical";

type ListItem = { id: string; name: string; checked: boolean; created_at: string };

export default function CustomListDetailPage() {
  const params = useParams<{ id: string }>();
  const listId = params.id;
  const [listName, setListName] = useState("");
  const [items, setItems] = useState<ListItem[]>([]);
  const [name, setName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [busy, setBusy] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingChecked, setDeletingChecked] = useState(false);
  const supabase = useMemo(() => createClient(), []);

  const load = useCallback(async () => {
    const [{ data: list, error: listError }, { data: listItems, error: itemsError }] = await Promise.all([
      supabase.from("custom_lists").select("name").eq("id", listId).maybeSingle(),
      supabase.from("custom_list_items").select("id,name,checked,created_at").eq("list_id", listId),
    ]);
    if (listError || itemsError) { showToast(`Liste konnte nicht geladen werden: ${listError?.message ?? itemsError?.message}`, "error"); return; }
    if (!list) { setListName(""); setItems([]); return; }
    setListName(list.name);
    setItems([...(listItems ?? [])].sort((a,b)=>Number(a.checked)-Number(b.checked)||compareAlphabetically(a.name,b.name)));
  }, [listId, supabase]);

  useEffect(() => { load(); }, [load]);

  async function addItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName || busy) return;
    setBusy(true);
    const { error } = await supabase.from("custom_list_items").insert({ list_id: listId, name: cleanName });
    if (error) showToast(`Eintrag konnte nicht hinzugefügt werden: ${error.message}`, "error");
    else { setName(""); await load(); }
    setBusy(false);
  }

  async function toggleItem(item: ListItem) {
    const { error } = await supabase.from("custom_list_items").update({ checked: !item.checked }).eq("id", item.id);
    if (error) showToast(`Eintrag konnte nicht aktualisiert werden: ${error.message}`, "error");
    else { setItems(current => current.map(entry => entry.id === item.id ? { ...entry, checked: !entry.checked } : entry).sort((a,b)=>Number(a.checked)-Number(b.checked)||compareAlphabetically(a.name,b.name))); }
  }

  async function deleteItem(id: string) {
    const { error } = await supabase.from("custom_list_items").delete().eq("id", id);
    if (error) showToast(`Eintrag konnte nicht gelöscht werden: ${error.message}`, "error");
    else setItems(current => current.filter(item => item.id !== id));
  }

  function startEditing(item: ListItem) {
    setEditingId(item.id);
    setEditName(item.name);
  }

  async function saveItem(event: FormEvent<HTMLFormElement>, item: ListItem) {
    event.preventDefault();
    const cleanName = editName.trim();
    if (!cleanName || savingEdit) return;
    setSavingEdit(true);
    const { error } = await supabase.from("custom_list_items").update({ name: cleanName }).eq("id", item.id);
    if (error) showToast(`Eintrag konnte nicht gespeichert werden: ${error.message}`, "error");
    else {
      setItems(current => current.map(entry => entry.id === item.id ? { ...entry, name: cleanName } : entry).sort((a,b)=>Number(a.checked)-Number(b.checked)||compareAlphabetically(a.name,b.name)));
      setEditingId(null);
      showToast("Eintrag gespeichert.", "info");
    }
    setSavingEdit(false);
  }

  async function deleteCheckedItems() {
    if (deletingChecked) return;
    const checkedIds = items.filter(item => item.checked).map(item => item.id);
    if (!checkedIds.length) return;
    setDeletingChecked(true);
    const { error } = await supabase.from("custom_list_items").delete().in("id", checkedIds);
    if (error) showToast(`Erledigte Einträge konnten nicht gelöscht werden: ${error.message}`, "error");
    else {
      setItems(current => current.filter(item => !checkedIds.includes(item.id)));
      showToast("Alle erledigten Einträge gelöscht.", "info");
    }
    setDeletingChecked(false);
  }

  return <AuthGate><main className="container custom-list-detail-page">
    <Link className="custom-list-back" href="/lists">← Alle Listen</Link>
    <header className="custom-list-detail-heading"><span className="custom-list-card-icon" aria-hidden="true">☷</span><div><span className="eyebrow">DEINE LISTE</span><h1>{listName || "Liste nicht gefunden"}</h1><p className="muted">{items.length} {items.length === 1 ? "Eintrag" : "Einträge"}</p></div></header>
    {listName && <>
      <form className="custom-list-item-form" onSubmit={addItem}><input aria-label="Neuer Eintrag" maxLength={200} required placeholder="Eintrag hinzufügen …" value={name} onChange={event => setName(event.target.value)} /><button className="btn" disabled={busy}>{busy ? "Wird hinzugefügt…" : "+ Hinzufügen"}</button></form>
      <section className="card custom-list-items-card">
        {items.length ? <ul className="list custom-list-items">{items.map(item => <li key={item.id}>
          {editingId === item.id ? <form className="custom-list-entry-edit" onSubmit={event => saveItem(event, item)}><input aria-label="Eintrag bearbeiten" maxLength={200} required autoFocus value={editName} onChange={event => setEditName(event.target.value)} /><div className="row"><button className="icon-button" disabled={savingEdit} aria-label="Änderung speichern" title="Speichern"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg></button><button type="button" className="icon-button" disabled={savingEdit} onClick={() => setEditingId(null)} aria-label="Bearbeitung abbrechen" title="Abbrechen">×</button></div></form> : <>
            <label className={`custom-list-item-label${item.checked ? " is-checked" : ""}`}><input type="checkbox" checked={item.checked} onChange={() => toggleItem(item)} /><span>{item.name}</span></label>
            <div className="custom-list-item-actions"><button className="icon-button custom-list-edit-button" onClick={() => startEditing(item)} aria-label={`${item.name} bearbeiten`} title="Eintrag bearbeiten"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m14 5 5 5M4 20l4.5-.9L19 8.6 15.4 5 4.9 15.5 4 20Z" /></svg></button><button className="custom-list-delete" onClick={() => deleteItem(item.id)} aria-label={`${item.name} löschen`} title="Eintrag löschen">×</button></div>
          </>}
        </li>)}</ul> : <div className="admin-empty"><strong>Die Liste ist noch leer</strong><span>Füge oben den ersten Eintrag hinzu.</span></div>}
        <div className="row" style={{ justifyContent: "flex-end", marginTop: 16 }}><button className="btn secondary" onClick={deleteCheckedItems} disabled={!items.some(item => item.checked) || deletingChecked}>{deletingChecked ? "Wird gelöscht…" : "Alle erledigten löschen"}</button></div>
      </section>
    </>}
  </main></AuthGate>;
}
