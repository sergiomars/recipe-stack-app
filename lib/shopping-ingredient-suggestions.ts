import { compareAlphabetically } from "./alphabetical";

export type RecentShoppingIngredient = { name: string; use_count: number };

export function shoppingIngredientKey(name: string) {
  return name.trim().replace(/\s+/g, " ").toLocaleLowerCase("de-CH").normalize("NFC");
}

export function matchShoppingIngredients(
  query: string,
  defaults: string[],
  favorites: string[],
  recent: RecentShoppingIngredient[],
) {
  const search = shoppingIngredientKey(query);
  if (!search) return [];

  const options = new Map<string, { name: string; count: number }>();
  for (const name of [...defaults, ...favorites]) {
    const key = shoppingIngredientKey(name);
    if (key.includes(search)) options.set(key, { name: name.trim(), count: 0 });
  }
  for (const { name, use_count } of recent) {
    const key = shoppingIngredientKey(name);
    if (!key.includes(search)) continue;
    const existing = options.get(key);
    options.set(key, {
      name: existing?.name ?? name,
      count: Math.max(existing?.count ?? 0, use_count),
    });
  }

  return [...options.entries()]
    .sort(([aKey, a], [bKey, b]) =>
      b.count - a.count ||
      Number(bKey.startsWith(search)) - Number(aKey.startsWith(search)) ||
      compareAlphabetically(a.name, b.name))
    .slice(0, 10)
    .map(([, option]) => option.name);
}
