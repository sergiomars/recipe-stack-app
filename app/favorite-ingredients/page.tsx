"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import AuthGate from "@/components/AuthGate";
import { createClient } from "@/lib/supabase";
import { addShoppingItems } from "@/lib/shopping-items";
import { compareAlphabetically } from "@/lib/alphabetical";
import { showToast } from "@/lib/toast";

type FavoriteIngredient = { id: string; name: string };
type ShoppingItem = { name: string };
const normalize = (name: string) => name.trim().replace(/\s+/g, " ").toLocaleLowerCase("de-CH");

export default function FavoriteIngredientsPage() {
  const [favorites, setFavorites] = useState<FavoriteIngredient[]>([]);
  const [shoppingNames, setShoppingNames] = useState<Set<string>>(new Set());
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const supabase = createClient();

  async function load() {
    const [{ data: favoriteData, error: favoriteError }, { data: shoppingData, error: shoppingError }] = await Promise.all([
      supabase.from("favorite_ingredients").select("id,name"),
      supabase.from("shopping_items").select("name"),
    ]);
    if (favoriteError || shoppingError) {
      showToast(`Lieblingszutaten konnten nicht geladen werden: ${favoriteError?.message ?? shoppingError?.message}`, "error");
      return;
    }
    setFavorites([...(favoriteData ?? [])].sort((a, b) => compareAlphabetically(a.name, b.name)));
    setShoppingNames(new Set(((shoppingData ?? []) as ShoppingItem[]).map(item => normalize(item.name))));
  }
  useEffect(() => { load(); }, []);

  async function addFavorite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = name.trim().replace(/\s+/g, " ");
    if (!cleanName || busy) return;
    if (favorites.some(item => normalize(item.name) === normalize(cleanName))) {
      showToast("Diese Zutat ist bereits in deinen Lieblingszutaten.", "info");
      return;
    }
    setBusy("new");
    const { error } = await supabase.from("favorite_ingredients").insert({ name: cleanName });
    if (error) showToast(`Lieblingszutat konnte nicht gespeichert werden: ${error.message}`, "error");
    else { setName(""); showToast("Lieblingszutat gespeichert."); await load(); }
    setBusy(null);
  }

  async function addToShopping(ingredient: FavoriteIngredient) {
    setBusy(ingredient.id);
    try {
      const result = await addShoppingItems([{ name: ingredient.name }]);
      showToast(result.merged ? `${ingredient.name} ist bereits im Einkauf und wurde aktualisiert.` : `${ingredient.name} zum Einkauf hinzugefügt.`);
      await load();
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Zutat konnte nicht hinzugefügt werden.", "error");
    }
    setBusy(null);
  }

  async function removeFavorite(ingredient: FavoriteIngredient) {
    const { error } = await supabase.from("favorite_ingredients").delete().eq("id", ingredient.id);
    if (error) showToast(`Lieblingszutat konnte nicht entfernt werden: ${error.message}`, "error");
    else { showToast("Lieblingszutat entfernt.", "info"); setFavorites(current => current.filter(item => item.id !== ingredient.id)); }
  }

  return <AuthGate><main className="container favorite-ingredients-page">
    <Link href="/shopping" className="custom-list-back">← Zur Einkaufsliste</Link>
    <header className="custom-lists-heading"><span className="eyebrow"><span className="eyebrow-dot"/> IMMER WIEDER GEBRAUCHT</span><h1>Lieblingszutaten</h1><p className="muted">Speichere Zutaten, die du oft brauchst. Lieblingszutaten enthalten bewusst keine Mengenangaben.</p></header>
    <section className="card favorite-ingredient-create-card"><div><h2>Zutat merken</h2><p className="muted">Zum Beispiel Milch, Zitronen oder Haferflocken.</p></div>
      <form className="custom-list-create-form" onSubmit={addFavorite}><input aria-label="Lieblingszutat" maxLength={120} required placeholder="Zutat ohne Menge eingeben" value={name} onChange={event => setName(event.target.value)} /><button className="btn" disabled={busy !== null}>{busy === "new" ? "Wird gespeichert…" : "Als Lieblingszutat speichern"}</button></form>
    </section>
    <section className="custom-list-section"><div className="section-heading"><div><h2>Deine Lieblingszutaten</h2><p>Ohne Mengenangaben · {favorites.length} {favorites.length === 1 ? "Zutat" : "Zutaten"}</p></div></div>
      {favorites.length ? <div className="favorite-ingredient-list card"><ul className="list">{favorites.map(ingredient => {
        const isInShopping = shoppingNames.has(normalize(ingredient.name));
        return <li key={ingredient.id}>
          <div className="favorite-ingredient-name"><span className="favorite-ingredient-star" aria-hidden="true">★</span><strong>{ingredient.name}</strong>{isInShopping && <span className="favorite-on-shopping">Auf der Einkaufsliste</span>}</div>
          <div className="row favorite-ingredient-actions"><button className="btn" disabled={busy !== null || isInShopping} onClick={() => addToShopping(ingredient)}>{busy === ingredient.id ? "Wird hinzugefügt…" : isInShopping ? "Schon im Einkauf" : "+ Einkauf"}</button><button className="icon-button favorite-ingredient-remove" disabled={busy !== null} onClick={() => removeFavorite(ingredient)} aria-label={`${ingredient.name} aus Lieblingszutaten entfernen`} title="Lieblingszutat entfernen">×</button></div>
        </li>;
      })}</ul></div> : <div className="admin-empty"><strong>Noch keine Lieblingszutaten</strong><span>Speichere oben eine Zutat, die du oft einkaufst.</span></div>}
    </section>
  </main></AuthGate>;
}
