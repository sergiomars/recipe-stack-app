"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase";
import AuthGate from "@/components/AuthGate";
import { showToast } from "@/lib/toast";
import { addShoppingItems } from "@/lib/shopping-items";
import { compareAlphabetically } from "@/lib/alphabetical";

type Item = { id: number; name: string; amount: string | null; unit: string | null; checked: boolean };
type PendingToggle = { id: number; checked: boolean; previousChecked: boolean };
type FavoriteIngredient = { name: string };

function queueKey(userId: string) { return `shopping-toggle-queue:${userId}`; }
function readQueue(userId: string): PendingToggle[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(queueKey(userId)) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(item => item && Number.isInteger(item.id) && typeof item.checked === "boolean" && typeof item.previousChecked === "boolean") : [];
  } catch { return []; }
}
function writeQueue(userId: string, queue: PendingToggle[]) {
  try { localStorage.setItem(queueKey(userId), JSON.stringify(queue)); }
  catch { showToast("Offline-Änderung konnte auf diesem Gerät nicht gespeichert werden.", "error"); }
}
function removeFromQueue(userId: string, itemId?: number) {
  if (itemId === undefined) { localStorage.removeItem(queueKey(userId)); return; }
  writeQueue(userId, readQueue(userId).filter(item => item.id !== itemId));
}
function normalize(name: string) { return name.trim().replace(/\s+/g, " ").toLocaleLowerCase("de-CH"); }
function isNetworkError(error: { message?: string }) {
  return !navigator.onLine || /fetch|network|offline|load failed|connection/i.test(error.message ?? "");
}

export default function Shopping() {
  const [items, setItems] = useState<Item[]>([]);
  const [name, setName] = useState("");
  const [favoriteNames, setFavoriteNames] = useState<Set<string>>(new Set());
  const [userId, setUserId] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const supabase = useMemo(() => createClient(), []);
  const syncing = useRef(false);

  const load = useCallback(async () => {
    if (!userId) return;
    const [{ data, error }, { data: favorites, error: favoriteError }] = await Promise.all([
      supabase.from("shopping_items").select("*"),
      supabase.from("favorite_ingredients").select("name"),
    ]);
    if (error) { showToast(error.message, "error"); return; }
    if (favoriteError) { showToast(`Lieblingszutaten konnten nicht geladen werden: ${favoriteError.message}`, "error"); return; }
    const pending = new Map(readQueue(userId).map(item => [item.id, item.checked]));
    const visibleItems = (data ?? []).map(item => pending.has(item.id) ? { ...item, checked: pending.get(item.id)! } : item);
    setItems(visibleItems.sort((a, b) => compareAlphabetically(a.name, b.name)));
    setFavoriteNames(new Set((favorites ?? []).map((item: FavoriteIngredient) => normalize(item.name))));
  }, [supabase, userId]);

  const syncPending = useCallback(async () => {
    if (!userId || !navigator.onLine || syncing.current) return false;
    syncing.current = true;
    let hadChanges = false;
    while (true) {
      const [pending] = readQueue(userId);
      if (!pending) break;
      const { error } = await supabase.from("shopping_items").update({ checked: pending.checked }).eq("id", pending.id);
      if (error && isNetworkError(error)) break;
      const latest = readQueue(userId);
      const isSameChange = latest.some(item => item.id === pending.id && item.checked === pending.checked);
      if (!error && isSameChange) {
        writeQueue(userId, latest.filter(item => item.id !== pending.id));
        hadChanges = true;
        continue;
      }
      if (error && isSameChange) {
        writeQueue(userId, latest.filter(item => item.id !== pending.id));
        setItems(current => current.map(item => item.id === pending.id ? { ...item, checked: pending.previousChecked } : item));
        showToast(`Änderung konnte nicht gespeichert werden: ${error.message}`, "error");
        continue;
      }
    }
    syncing.current = false;
    if (hadChanges && readQueue(userId).length === 0) return true;
    return false;
  }, [supabase, userId]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, [supabase]);

  useEffect(() => {
    if (!userId) return;
    void load();
    void syncPending();
    const onOnline = () => { void syncPending(); };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [load, syncPending, userId]);

  async function add() {
    if (!name.trim()) return;
    try {
      const result = await addShoppingItems([{ name: name.trim() }]);
      setName("");
      showToast(result.merged ? "Eintrag mit vorhandenem Einkauf zusammengeführt." : "Eintrag zur Einkaufsliste hinzugefügt.");
      await load();
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Eintrag konnte nicht hinzugefügt werden.", "error");
    }
  }

  async function toggle(item: Item) {
    if (!userId) return;
    const queue = readQueue(userId);
    const existing = queue.find(change => change.id === item.id);
    const change: PendingToggle = { id: item.id, checked: !item.checked, previousChecked: existing?.previousChecked ?? item.checked };
    writeQueue(userId, [...queue.filter(entry => entry.id !== item.id), change]);
    setItems(current => current.map(entry => entry.id === item.id ? { ...entry, checked: change.checked } : entry));

    if (!navigator.onLine) {
      showToast("Änderung gespeichert. Sie wird synchronisiert, sobald du wieder online bist.", "info");
      return;
    }
    const synced = await syncPending();
    if (synced) showToast(change.checked ? "Eintrag abgehakt." : "Eintrag wieder offen.", "info");
    else showToast("Änderung vorgemerkt und wird synchronisiert, sobald eine Verbindung besteht.", "info");
  }

  async function remove(id: number) {
    const { error } = await supabase.from("shopping_items").delete().eq("id", id);
    if (error) { showToast(error.message, "error"); return; }
    if (userId) removeFromQueue(userId, id);
    showToast("Eintrag aus der Einkaufsliste entfernt.", "info");
    await load();
  }

  async function clearList() {
    if (!items.length || clearing) return;
    setClearing(true);
    const { error } = await supabase.from("shopping_items").delete().not("id", "is", null);
    if (error) showToast(error.message, "error");
    else {
      if (userId) removeFromQueue(userId);
      setItems([]);
      showToast("Einkaufsliste geleert.", "info");
    }
    setClearing(false);
  }

  return <AuthGate><main className="container">
    <div className="row shopping-page-heading" style={{ justifyContent: "space-between" }}><div><h1>Einkaufsliste</h1><p className="muted">Zutaten aus Rezepten oder manuell ergänzte Besorgungen.</p></div><div className="row shopping-page-actions"><Link className="btn secondary" href="/favorite-ingredients">★ Lieblingszutaten</Link><button className="btn secondary" onClick={clearList} disabled={!items.length || clearing}>{clearing ? "Wird geleert…" : "Einkaufsliste leeren"}</button></div></div>
    <div className="row"><input value={name} onChange={event => setName(event.target.value)} placeholder="Manuell hinzufügen…" onKeyDown={event => event.key === "Enter" && add()} /><button className="btn" onClick={add}>+ Hinzufügen</button></div>
    <div className="space" /><div className="card"><ul className="list">{items.map(item => <li key={item.id}>
      <label style={{ margin: 0, fontWeight: 400, textDecoration: item.checked ? "line-through" : undefined, opacity: item.checked ? 0.55 : 1 }}><input type="checkbox" checked={item.checked} onChange={() => toggle(item)} style={{ width: "auto", marginRight: 8 }} />{[item.amount, item.unit, item.name].filter(Boolean).join(" ")}{favoriteNames.has(normalize(item.name)) && <span className="favorite-on-shopping shopping-favorite-mark">★ Lieblingszutat</span>}</label>
      <button className="btn danger" onClick={() => remove(item.id)} aria-label={`${item.name} löschen`}>×</button>
    </li>)}</ul>{!items.length && <p className="muted">Die Einkaufsliste ist leer. Füge Einträge manuell hinzu oder übernimm Zutaten aus deinen Menüs.</p>}</div>
  </main></AuthGate>;
}
