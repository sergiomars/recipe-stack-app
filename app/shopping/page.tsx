"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase";
import { useRouter } from "next/navigation";
import { loadWithVerifiedUser } from "@/lib/parallel-user-read";
import { showToast } from "@/lib/toast";
import { addShoppingItems, addShoppingSuggestion, recentShoppingIngredients as loadRecentShoppingIngredients } from "@/lib/shopping-items";
import { matchShoppingIngredients, shoppingIngredientKey as ingredientKey, type RecentShoppingIngredient } from "@/lib/shopping-ingredient-suggestions";
import { parseShoppingInput, shoppingAmountValue, storedShoppingQuantity, stepShoppingAmount } from "@/lib/shopping-quantity";
import { compareAlphabetically } from "@/lib/alphabetical";

import { shoppingCategories, shoppingCategoryFor, type ShoppingCategory } from "@/lib/shopping-categories";

type Item = { id: number; name: string; amount: string | null; unit: string | null; checked: boolean; source_recipe_id?: string | null };
type IngredientCategoryRow = { ingredient_key: string; ingredient_name: string; category: ShoppingCategory };
type IngredientCategoryOverride = { ingredient_key: string; category: ShoppingCategory };
type PendingToggle = { id: number; checked: boolean; previousChecked: boolean };
type FavoriteIngredient = { id: string; name: string };
type ItemEdit = { name: string; amount: string; unit: string };

function MiniIcon({ name }: { name: "plus" | "minus" | "edit" | "delete" | "save" | "cancel" | "favorite" }) {
  const paths = {
    plus: <><path d="M12 5v14M5 12h14" /></>,
    minus: <path d="M5 12h14" />,
    edit: <><path d="m14 5 5 5M4 20l4.5-.9L19 8.6 15.4 5 4.9 15.5 4 20Z" /></>,
    delete: <><path d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3" /></>,
    save: <><path d="m5 12 4 4L19 6" /></>,
    cancel: <><path d="m6 6 12 12M18 6 6 18" /></>,
    favorite: <path d="m12 3.8 2.55 5.17 5.7.83-4.12 4.02.97 5.68L12 16.82l-5.1 2.68.97-5.68-4.12-4.02 5.7-.83L12 3.8Z" />,
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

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

function startShoppingRead(client: ReturnType<typeof createClient>, userId: string) {
  const result = Promise.resolve(client.from("shopping_items")
    .select("id,name,amount,unit,checked,source_recipe_id").eq("user_id", userId));
  // If verification fails, the read will be discarded.
  void result.catch(() => {});
  return result;
}

export default function Shopping() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [verified, setVerified] = useState<{ userId: string; firstRead: ReturnType<typeof startShoppingRead> | null } | null>(null);
  useEffect(() => {
    let active = true;
    void loadWithVerifiedUser(supabase, userId => startShoppingRead(supabase, userId), true).then(({ user, prefetched }) => {
      if (!active) return;
      if (user) setVerified({ userId: user.id, firstRead: prefetched });
      else router.replace("/login");
    }, () => { if (active) router.replace("/login"); });
    return () => { active = false; };
  }, [router, supabase]);
  if (!verified) return <main className="container"><p className="muted">Anmeldung wird geprüft…</p></main>;
  return <ShoppingList key={verified.userId} {...verified} />;
}

function ShoppingList({ userId, firstRead }: { userId: string; firstRead: ReturnType<typeof startShoppingRead> | null }) {
  const [itemsStatus, setItemsStatus] = useState<"loading" | "ready" | "error">("loading");
  const [favoritesReady, setFavoritesReady] = useState(false);
  const [categoriesReady, setCategoriesReady] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [name, setName] = useState("");
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [favoriteNames, setFavoriteNames] = useState<Set<string>>(new Set());
  const [favoriteIngredientOptions, setFavoriteIngredientOptions] = useState<string[]>([]);
  const [recentIngredients, setRecentIngredients] = useState<RecentShoppingIngredient[]>([]);
  const [defaultIngredientOptions, setDefaultIngredientOptions] = useState<string[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<Record<string, string>>({});
  const [defaultIngredientCategories, setDefaultIngredientCategories] = useState<Record<string, ShoppingCategory>>({});
  const [categoryOverrides, setCategoryOverrides] = useState<Record<string, ShoppingCategory>>({});
  const [editingId, setEditingId] = useState<number | null>(null);
  const [edit, setEdit] = useState<ItemEdit>({ name: "", amount: "", unit: "" });
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [favoriteBusyId, setFavoriteBusyId] = useState<number | null>(null);
  const [clearing, setClearing] = useState(false);
  const [deletingChecked, setDeletingChecked] = useState(false);
  const supabase = useMemo(() => createClient(), []);
  const syncing = useRef(false);
  const recentVersion = useRef(0);
  const adding = useRef(false);

  const itemLoadVersion = useRef(0);
  const initialRead = useRef(firstRead);

  const loadItems = useCallback(async () => {
    const version = ++itemLoadVersion.current;
    const inFlight = initialRead.current;
    initialRead.current = null;
    let result = await (inFlight ?? startShoppingRead(supabase, userId));
    if (inFlight && result.error && version === itemLoadVersion.current) {
      result = await startShoppingRead(supabase, userId);
    }
    const { data, error } = result;
    if (version !== itemLoadVersion.current) return;
    if (error) {
      setItemsStatus("error");
      showToast(error.message, "error");
      return;
    }
    const pending = new Map(readQueue(userId).map(item => [item.id, item.checked]));
    setItems((data ?? []).map(item => pending.has(item.id) ? { ...item, checked: pending.get(item.id)! } : item));
    setItemsStatus("ready");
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
    let active = true;
    void loadItems();
    void syncPending().then(changed => { if (changed && active) void loadItems(); });
    const onOnline = () => { void syncPending(); };
    window.addEventListener("online", onOnline);
    return () => {
      active = false;
      itemLoadVersion.current++;
      window.removeEventListener("online", onOnline);
    };
  }, [loadItems, syncPending]);

  useEffect(() => {
    let active = true;
    async function loadFavorites() {
      const { data: favorites, error } = await supabase.from("favorite_ingredients").select("id,name");
      if (!active) return;
      if (error) { showToast(`Lieblingszutaten konnten nicht geladen werden: ${error.message}`, "error"); return; }
      setFavoriteNames(new Set((favorites ?? []).map((item: FavoriteIngredient) => normalize(item.name))));
      setFavoriteIngredientOptions([...new Map((favorites ?? []).map((item: FavoriteIngredient) => [normalize(item.name), item.name.trim()])).values()].sort(compareAlphabetically));
      setFavoriteIds(Object.fromEntries((favorites ?? []).map((item: FavoriteIngredient) => [normalize(item.name), item.id])));
      setFavoritesReady(true);
    }
    async function loadCategories() {
      // Standard suggestions are useful even if personal category mappings fail.
      const [defaults, overrides] = await Promise.all([
        supabase.from("shopping_ingredient_categories").select("ingredient_key,ingredient_name,category"),
        supabase.from("shopping_ingredient_category_overrides").select("ingredient_key,category"),
      ]);
      if (!active) return;
      if (defaults.error) showToast(`Zutatenkategorien konnten nicht geladen werden: ${defaults.error.message}`, "error");
      else {
        setDefaultIngredientOptions((defaults.data ?? []).map((row: IngredientCategoryRow) => row.ingredient_name).sort(compareAlphabetically));
        setDefaultIngredientCategories(Object.fromEntries((defaults.data ?? []).map((row: IngredientCategoryRow) => [row.ingredient_key, row.category])));
      }
      if (overrides.error) showToast(`Persönliche Zutatenkategorien konnten nicht geladen werden: ${overrides.error.message}`, "error");
      else setCategoryOverrides(Object.fromEntries((overrides.data ?? []).map((row: IngredientCategoryOverride) => [row.ingredient_key, row.category])));
      // Category writes need both mappings to avoid replacing an unknown override.
      setCategoriesReady(!defaults.error && !overrides.error);
    }
    void loadFavorites();
    void loadCategories();
    return () => { active = false; };
  }, [supabase]);

  useEffect(() => {
    setRecentIngredients([]);
    let active = true;
    const version = recentVersion.current;
    void loadRecentShoppingIngredients(supabase).then(recent => {
      if (recent && active && version === recentVersion.current) setRecentIngredients(recent);
    });
    return () => { active = false; };
  }, [supabase, userId]);

  async function add(value: string, fromSuggestion = false) {
    if (!value.trim() || adding.current) return;
    adding.current = true;
    setSuggestionsOpen(false);
    try {
      const result = await (fromSuggestion ? addShoppingSuggestion(value) : addShoppingItems([parseShoppingInput(value)]));
      if (result.recentIngredients) {
        recentVersion.current++;
        setRecentIngredients(result.recentIngredients);
      }
      setName(current => current === name ? "" : current);
      showToast(result.merged ? "Eintrag mit vorhandenem Einkauf zusammengeführt." : "Eintrag zur Einkaufsliste hinzugefügt.");
      await loadItems();
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Eintrag konnte nicht hinzugefügt werden.", "error");
    } finally {
      adding.current = false;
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

  function startEditing(item: Item) {
    setEditingId(item.id);
    setEdit({ name: item.name, amount: item.amount ?? "", unit: item.unit ?? "" });
  }

  async function updateItem(item: Item, changes: Partial<Pick<Item, "name" | "amount" | "unit">>) {
    if (updatingId !== null) return;
    const previous = items.find(entry => entry.id === item.id) ?? item;
    const updated = { ...previous, ...changes };
    setUpdatingId(item.id);
    setItems(current => current.map(entry => entry.id === item.id ? updated : entry).sort((a, b) => compareAlphabetically(a.name, b.name)));
    const { error } = await supabase.from("shopping_items").update(changes).eq("id", item.id);
    if (error) {
      setItems(current => current.map(entry => entry.id === item.id ? previous : entry).sort((a, b) => compareAlphabetically(a.name, b.name)));
      showToast(`Eintrag konnte nicht gespeichert werden: ${error.message}`, "error");
    }
    setUpdatingId(null);
    return !error;
  }

  async function adjustAmount(item: Item, direction: 1 | -1) {
    const value = shoppingAmountValue(item.amount);
    if (item.amount && value === null) {
      showToast("Diese Menge ist nicht numerisch. Bearbeite sie über das Stiftsymbol.", "info");
      return;
    }
    if (direction < 0 && (value ?? 0) <= 0) return;
    const storedItem = items.find(entry => entry.id === item.id);
    const amount = stepShoppingAmount(item.amount, value ?? 0, direction);
    await updateItem(item, {
      amount,
      ...(storedItem?.name === item.name ? {} : { name: item.name }),
      ...(storedItem?.unit === item.unit ? {} : { unit: item.unit }),
    });
  }

  async function saveEdit(item: Item) {
    const cleanName = edit.name.trim();
    if (!cleanName) { showToast("Bitte gib einen Namen ein.", "error"); return; }
    const saved = await updateItem(item, { name: cleanName, amount: edit.amount.trim() || null, unit: edit.unit.trim() || null });
    if (saved) setEditingId(null);
  }

  async function remove(id: number) {
    const { error } = await supabase.from("shopping_items").delete().eq("id", id);
    if (error) { showToast(error.message, "error"); return; }
    if (userId) removeFromQueue(userId, id);
    showToast("Eintrag aus der Einkaufsliste entfernt.", "info");
    await loadItems();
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

  async function clearChecked() {
    if (deletingChecked) return;
    const checkedItems = items.filter(item => item.checked);
    if (!checkedItems.length) return;
    setDeletingChecked(true);
    const ids = checkedItems.map(item => item.id);
    const { error } = await supabase.from("shopping_items").delete().in("id", ids);
    if (error) showToast(`Erledigte Einträge konnten nicht gelöscht werden: ${error.message}`, "error");
    else {
      if (userId) ids.forEach(id => removeFromQueue(userId, id));
      setItems(current => current.filter(item => !ids.includes(item.id)));
      showToast("Alle erledigten Einträge gelöscht.", "info");
    }
    setDeletingChecked(false);
  }

  function categoryFor(name: string): ShoppingCategory {
    return shoppingCategoryFor(name, defaultIngredientCategories, categoryOverrides);
  }

  async function toggleFavorite(item: Item) {
    if (!favoritesReady || favoriteBusyId !== null) return;
    const key = normalize(item.name);
    const existingId = favoriteIds[key];
    setFavoriteBusyId(item.id);
    if (existingId) {
      const { error } = await supabase.from("favorite_ingredients").delete().eq("id", existingId);
      if (error) showToast(`Lieblingszutat konnte nicht entfernt werden: ${error.message}`, "error");
      else {
        setFavoriteIds(current => { const next = { ...current }; delete next[key]; return next; });
        setFavoriteNames(current => { const next = new Set(current); next.delete(key); return next; });
        setFavoriteIngredientOptions(current => current.filter(option => normalize(option) !== key));
        showToast("Lieblingszutat entfernt.", "info");
      }
    } else {
      const cleanName = item.name.trim().replace(/\s+/g, " ");
      const { data, error } = await supabase.from("favorite_ingredients").insert({ name: cleanName }).select("id").single();
      if (error) showToast(`Lieblingszutat konnte nicht gespeichert werden: ${error.message}`, "error");
      else {
        setFavoriteIds(current => ({ ...current, [key]: data.id }));
        setFavoriteNames(current => new Set(current).add(key));
        setFavoriteIngredientOptions(current => [...current.filter(option => normalize(option) !== key), cleanName].sort(compareAlphabetically));
        showToast("Zutat ohne Mengenangabe zu deinen Lieblingszutaten hinzugefügt.");
      }
    }
    setFavoriteBusyId(null);
  }

  async function setIngredientCategory(name: string, category: ShoppingCategory) {
    if (!categoriesReady) return;
    const cleanName = name.trim().replace(/\s+/g, " ");
    const key = ingredientKey(cleanName);
    const previous = categoryOverrides[key];
    const standard = defaultIngredientCategories[key] ?? "other";
    setCategoryOverrides(current => {
      const next = { ...current };
      if (category === standard) delete next[key];
      else next[key] = category;
      return next;
    });
    const result = category === standard
      ? await supabase.from("shopping_ingredient_category_overrides").delete().eq("ingredient_key", key)
      : await supabase.from("shopping_ingredient_category_overrides").upsert({ ingredient_key: key, category }, { onConflict: "user_id,ingredient_key" });
    if (result.error) {
      setCategoryOverrides(current => {
        const next = { ...current };
        if (previous) next[key] = previous; else delete next[key];
        return next;
      });
      showToast(`Zutatenkategorie konnte nicht gespeichert werden: ${result.error.message}`, "error");
    }
  }

  const visibleItems = useMemo(() => items.map(item => ({ ...item, ...storedShoppingQuantity(item) })), [items]);
  const sortedItems = [...visibleItems].sort((a, b) => Number(a.checked) - Number(b.checked) || compareAlphabetically(a.name, b.name));
  const groupedItems = (categoriesReady
    ? shoppingCategories.map(category => ({ ...category, items: sortedItems.filter(item => categoryFor(item.name) === category.id) }))
    : [{ id: "uncategorized", label: "Einkäufe", items: sortedItems }]
  ).filter(group => group.items.length > 0);
  const matchingSuggestions = useMemo(
    () => matchShoppingIngredients(name, defaultIngredientOptions, favoriteIngredientOptions, recentIngredients),
    [name, defaultIngredientOptions, favoriteIngredientOptions, recentIngredients],
  );

  return <main className="container">
    <div className="row shopping-page-heading" style={{ justifyContent: "space-between" }}><div><h1>Einkaufsliste</h1><p className="muted">Zutaten aus Rezepten oder manuell ergänzte Besorgungen.</p></div><div className="row shopping-page-actions"><Link className="btn secondary" href="/favorite-ingredients">★ Lieblingszutaten</Link><button className="btn secondary" onClick={clearList} disabled={!items.length || clearing}>{clearing ? "Wird geleert…" : "Einkaufsliste leeren"}</button></div></div>
    <div className="row shopping-add-row"><div className="shopping-add-input-wrapper"><input role="combobox" aria-autocomplete="list" aria-expanded={suggestionsOpen && matchingSuggestions.length > 0} aria-controls="shopping-ingredient-suggestions" value={name} onFocus={() => setSuggestionsOpen(true)} onBlur={event => { const input = event.currentTarget; window.setTimeout(() => { if (document.activeElement !== input) setSuggestionsOpen(false); }, 120); }} onChange={event => { setName(event.target.value); setSuggestionsOpen(true); }} placeholder="Manuell hinzufügen…" onKeyDown={event => { if (event.key === "Escape") setSuggestionsOpen(false); if (event.key === "Enter") { event.preventDefault(); void add(name); } }} />
      {suggestionsOpen && matchingSuggestions.length > 0 && <div className="shopping-ingredient-suggestions" id="shopping-ingredient-suggestions" role="listbox" aria-label="Passende Zutaten">{matchingSuggestions.map(ingredient => <button type="button" role="option" aria-selected="false" key={ingredientKey(ingredient)} onMouseDown={event => event.preventDefault()} onClick={() => void add(ingredient, true)}>{ingredient}</button>)}</div>}
    </div><button className="btn" onClick={() => void add(name)}>+ Hinzufügen</button></div>
    <div className="space" /><div className="card shopping-items-card">{groupedItems.map(group => <section className="shopping-category-group" key={group.id}>
      <h2 className="shopping-category-heading">{group.label}</h2><ul className="list shopping-items-list">{group.items.map(item => <li key={item.id} className="shopping-item">
      {editingId === item.id ? <>
        <div className="shopping-edit-fields"><input aria-label="Zutatenname" value={edit.name} onChange={event => setEdit(current => ({ ...current, name: event.target.value }))} /><input aria-label="Menge" inputMode="decimal" placeholder="Menge" value={edit.amount} onChange={event => setEdit(current => ({ ...current, amount: event.target.value }))} /><input aria-label="Einheit" placeholder="Einheit" value={edit.unit} onChange={event => setEdit(current => ({ ...current, unit: event.target.value }))} /></div>
        <div className="shopping-item-tools"><button className="icon-button" onClick={() => saveEdit(item)} disabled={updatingId === item.id} aria-label="Änderungen speichern" title="Speichern"><MiniIcon name="save" /></button><button className="icon-button" onClick={() => setEditingId(null)} aria-label="Bearbeitung abbrechen" title="Abbrechen"><MiniIcon name="cancel" /></button></div>
      </> : <>
        <div className="shopping-item-main"><label className={`shopping-item-label${item.checked ? " is-checked" : ""}`}><input type="checkbox" checked={item.checked} onChange={() => toggle(item)} /><span>{[item.amount, item.unit, item.name].filter(Boolean).join(" ")}</span></label>
          <div className="shopping-item-meta">{categoriesReady && <select className="shopping-category-select" value={categoryFor(item.name)} onChange={event => void setIngredientCategory(item.name, event.target.value as ShoppingCategory)} aria-label={`Kategorie für ${item.name}`} title="Zutatengruppe ändern">
            {shoppingCategories.map(category => <option key={category.id} value={category.id}>{category.label}{category.id === "other" ? " (keine Zuordnung)" : ""}</option>)}
          </select>}{favoriteNames.has(normalize(item.name)) && <span className="favorite-on-shopping shopping-favorite-mark">★ Lieblingszutat</span>}</div>
        </div>
        <div className="shopping-item-tools">
          <button className={`icon-button shopping-favorite-button${favoriteNames.has(normalize(item.name)) ? " is-active" : ""}`} onClick={() => void toggleFavorite(item)} disabled={!favoritesReady || favoriteBusyId !== null} aria-label={favoriteNames.has(normalize(item.name)) ? `${item.name} aus Lieblingszutaten entfernen` : `${item.name} ohne Menge zu Lieblingszutaten hinzufügen`} title={favoriteNames.has(normalize(item.name)) ? "Aus Lieblingszutaten entfernen" : "Ohne Menge zu Lieblingszutaten hinzufügen"}><MiniIcon name="favorite" /></button>
          <button className="icon-button" onClick={() => adjustAmount(item, -1)} disabled={updatingId === item.id || (shoppingAmountValue(item.amount) ?? 0) <= 0} aria-label={`Menge von ${item.name} verringern`} title="Menge verringern"><MiniIcon name="minus" /></button>
          <button className="icon-button" onClick={() => adjustAmount(item, 1)} disabled={updatingId === item.id} aria-label={`Menge von ${item.name} erhöhen`} title="Menge erhöhen"><MiniIcon name="plus" /></button>
          <button className="icon-button" onClick={() => startEditing(item)} aria-label={`${item.name} bearbeiten`} title="Bearbeiten"><MiniIcon name="edit" /></button>
          <button className="icon-button is-danger" onClick={() => remove(item.id)} aria-label={`${item.name} löschen`} title="Löschen"><MiniIcon name="delete" /></button>
        </div>
      </>}
      </li>)}</ul></section>)}{itemsStatus === "loading" && <p className="muted" role="status">Einkäufe werden geladen…</p>}{itemsStatus === "error" && <p className="muted" role="alert">Die Einkaufsliste konnte nicht geladen werden. <button className="btn secondary" onClick={() => { setItemsStatus("loading"); void loadItems(); }}>Erneut laden</button></p>}{itemsStatus === "ready" && !items.length && <p className="muted">Die Einkaufsliste ist leer. Füge Einträge manuell hinzu oder übernimm Zutaten aus deinen Menüs.</p>}<div className="row" style={{ justifyContent: "flex-end", marginTop: 16 }}><button className="btn secondary" onClick={clearChecked} disabled={!items.some(item => item.checked) || deletingChecked}>{deletingChecked ? "Wird gelöscht…" : "Alle erledigten löschen"}</button></div></div>
  </main>;
}
