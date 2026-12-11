import { shoppingIngredientKey } from "./shopping-ingredient-suggestions";

export type ShoppingCategory = "dairy" | "meat" | "bakery" | "produce" | "other";
export type ShoppingCategoryLookup = Partial<Record<string, ShoppingCategory>>;

export const shoppingCategories: { id: ShoppingCategory; label: string }[] = [
  { id: "dairy", label: "Milchprodukte" },
  { id: "meat", label: "Fleisch" },
  { id: "bakery", label: "Backwaren" },
  { id: "produce", label: "Obst und Gemüse" },
  { id: "other", label: "Sonstige (keine Zuordnung)" },
];

export function shoppingCategoryFor(
  name: string, defaults: ShoppingCategoryLookup, overrides: ShoppingCategoryLookup,
): ShoppingCategory {
  const key = shoppingIngredientKey(name);
  return overrides[key] ?? defaults[key] ?? "other";
}
