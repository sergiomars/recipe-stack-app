import { parseShoppingInput, shoppingPieceQuantity, storedShoppingQuantity } from "./shopping-quantity";
import { createClient } from "@/lib/supabase";
import type { RecentShoppingIngredient } from "./shopping-ingredient-suggestions";

const HISTORY_LIMIT = 100;
const HISTORY_TIMEOUT_MS = 2_000;

export async function recentShoppingIngredients(
  supabase: ReturnType<typeof createClient>,
  addedNames: string[] = [],
): Promise<RecentShoppingIngredient[] | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), HISTORY_TIMEOUT_MS);
  try {
    const { data, error } = await supabase.rpc("recent_shopping_ingredients", {
      p_added_names: addedNames,
    }).abortSignal(controller.signal);
    if (error) return null;
    return data ?? [];
  } catch {
    // History is optional; do not retry or report a successful add as failed.
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export type ShoppingEntry = {
  name: string;
  amount?: string | number | null;
  unit?: string | null;
  source_recipe_id?: string | null;
};

type ExistingItem = {
  id: number;
  name: string;
  amount: string | null;
  unit: string | null;
  checked: boolean;
  source_recipe_id: string | null;
};

function normalize(value: string | null | undefined) {
  return (value ?? "").trim().replace(/\s+/g, " ").toLocaleLowerCase("de-CH").normalize("NFC");
}

function itemKey(name: string, unit: string | null) {
  return `${normalize(name)}\u0000${normalize(unit)}`;
}

function combineAmounts(left: string | null, right: string | null) {
  const a = left?.trim() ?? "";
  const b = right?.trim() ?? "";
  if (!a) return b || null;
  if (!b) return a;
  const numeric = /^\d+(?:[.,]\d+)?$/;
  if (numeric.test(a) && numeric.test(b)) {
    const sum = Number(a.replace(",", ".")) + Number(b.replace(",", "."));
    return Number(sum.toFixed(3)).toString();
  }
  return `${a} + ${b}`;
}

export function addShoppingItems(entries: ShoppingEntry[]) {
  return saveShoppingItems(entries);
}

export function addShoppingSuggestion(name: string) {
  const entry = parseShoppingInput(name);
  return entry.amount === null
    ? saveShoppingItems([{ ...entry, amount: "1" }], entry.name)
    : saveShoppingItems([entry]);
}

async function saveShoppingItems(entries: ShoppingEntry[], pieceSuggestion?: string) {
  const addedNames: string[] = [];
  const groups = new Map<string, ShoppingEntry>();
  let merged = 0;
  for (const entry of entries) {
    const name = entry.name.trim();
    if (!name) continue;
    addedNames.push(name.replace(/\s+/g, " ").normalize("NFC"));
    const unit = entry.unit?.trim() || null;
    const normalized = { ...entry, name, unit, amount: entry.amount == null ? null : String(entry.amount).trim() || null };
    const key = itemKey(name, unit);
    const existing = groups.get(key);
    if (existing) {
      merged++;
      existing.amount = combineAmounts(existing.amount == null ? null : String(existing.amount), normalized.amount == null ? null : String(normalized.amount));
      existing.source_recipe_id ??= normalized.source_recipe_id;
    } else {
      groups.set(key, normalized);
    }
  }

  if (!groups.size) return { added: 0, merged: 0, recentIngredients: null };
  const supabase = createClient();
  const { data: current, error: readError } = await supabase
    .from("shopping_items")
    .select("id,name,amount,unit,checked,source_recipe_id");
  if (readError) throw new Error(readError.message);

  const existingByKey = new Map<string, { stored: ExistingItem; quantity: ReturnType<typeof storedShoppingQuantity> }[]>();
  for (const item of current ?? []) {
    const quantity = pieceSuggestion !== undefined ? shoppingPieceQuantity(item, pieceSuggestion) : storedShoppingQuantity(item);
    if (!quantity) continue;
    const key = itemKey(quantity.name, pieceSuggestion !== undefined ? null : quantity.unit);
    existingByKey.set(key, [...(existingByKey.get(key) ?? []), { stored: item, quantity }]);
  }

  const inserts: ShoppingEntry[] = [];
  for (const [key, incoming] of groups) {
    const matches = existingByKey.get(key) ?? [];
    if (!matches.length) {
      inserts.push(incoming);
      continue;
    }

    merged++;
    const [keeper, ...duplicates] = matches;
    let amount = keeper.quantity.amount;
    for (const duplicate of duplicates) amount = combineAmounts(amount, duplicate.quantity.amount);
    amount = combineAmounts(amount, incoming.amount == null ? null : String(incoming.amount));
    const { error: updateError } = await supabase.from("shopping_items").update({
      ...(keeper.stored.name === keeper.quantity.name ? {} : { name: keeper.quantity.name }),
      ...(keeper.stored.unit === keeper.quantity.unit ? {} : { unit: keeper.quantity.unit }),
      amount,
      checked: false,
      source_recipe_id: keeper.stored.source_recipe_id ?? incoming.source_recipe_id ?? null,
    }).eq("id", keeper.stored.id);
    if (updateError) throw new Error(updateError.message);

    if (duplicates.length) {
      const { error: deleteError } = await supabase.from("shopping_items").delete().in("id", duplicates.map(item => item.stored.id));
      if (deleteError) throw new Error(deleteError.message);
    }
  }

  if (inserts.length) {
    const { error: insertError } = await supabase.from("shopping_items").insert(inserts);
    if (insertError) throw new Error(insertError.message);
  }
  // One bounded request per successful add action, even when adding a whole menu.
  const recentIngredients = await recentShoppingIngredients(supabase, addedNames.slice(-HISTORY_LIMIT));
  return { added: inserts.length, merged, recentIngredients };
}
