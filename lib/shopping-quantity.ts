import { scaleIngredientAmount } from "./recipe-portions";
import { shoppingIngredientKey } from "./shopping-ingredient-suggestions";

type Quantity = { name: string; amount: string | null; unit: string | null };

const numberPattern = String.raw`\d+(?:[.,]\d+)?`;
const unitPattern = String.raw`(?:kg|g|mg|dl|cl|ml|l|tl|el|stk\.?|stück|prise[n]?|packung(?:en)?|päckchen|dose[n]?|bund|becher|flasche[n]?|gramm|kilogramm|liter|milliliter|teelöffel|esslöffel)`;
const quantityPrefix = new RegExp(`^(${numberPattern})\\s*(${unitPattern})\\s+(\\S.*)$`, "iu");
const countPrefix = new RegExp(`^(${numberPattern})\\s+(\\S.*)$`, "u");
const pieceUnit = /^(?:stk\.?|stück)$/iu;
const numericAmount = new RegExp(`^${numberPattern}$`);
const amountWithUnit = new RegExp(`^(${numberPattern})\\s*(${unitPattern})$`, "iu");

export function parseShoppingInput(input: string): Quantity {
  const name = input.trim();
  const match = quantityPrefix.exec(name);
  if (!match) return { name, amount: null, unit: null };
  return { name: match[3], amount: match[1], unit: match[2] };
}

// For recipe imports, a bare leading number is a count only when the
// ingredient does not already have a separate amount or unit.
function recipeQuantity(entry: Quantity): Quantity {
  const quantity = shoppingQuantity(entry);
  if (quantity.amount || quantity.unit) return quantity;
  const match = countPrefix.exec(quantity.name);
  return match && shoppingAmountValue(match[1]) !== null
    ? { name: match[2], amount: match[1], unit: null }
    : quantity;
}

export function recipeShoppingIngredient(entry: Quantity, servings: number, recipeId: string) {
  const quantity = recipeQuantity(entry);
  return { ...quantity, amount: scaleIngredientAmount(quantity.amount, servings), source_recipe_id: recipeId };
}

export function shoppingQuantity({ name, amount, unit }: Quantity): Quantity {
  const cleanAmount = amount?.trim() || null;
  const cleanUnit = unit?.trim() || null;
  if (!cleanAmount && !cleanUnit) return parseShoppingInput(name);
  const match = !cleanUnit && cleanAmount ? amountWithUnit.exec(cleanAmount) : null;
  return { name, amount: match ? match[1] : cleanAmount, unit: match ? match[2] : cleanUnit };
}

export function storedShoppingQuantity(entry: Quantity & { source_recipe_id?: string | null }): Quantity {
  if (!entry.source_recipe_id) return shoppingQuantity(entry);
  const quantity = recipeQuantity(entry);
  if (quantity.unit) return quantity;

  // An older + tap could save an extra amount before an egg count still in
  // the name, e.g. "1 3 Eier". Only recover this recognised case; never
  // reinterpret an existing amount for a number-led product name.
  const extra = shoppingAmountValue(quantity.amount);
  const count = countPrefix.exec(quantity.name.trim());
  if (extra !== null && count && /^(?:ei|eier)$/iu.test(count[2])) {
    const original = shoppingAmountValue(count[1]);
    if (original !== null) return { ...quantity, name: count[2], amount: String(Number((original + extra).toFixed(3))) };
  }
  return quantity;
}

// Only split a bare count if the remaining text exactly matches the selected
// ingredient. This leaves a product name like "7 Up" intact.
export function shoppingPieceQuantity(entry: Quantity & { source_recipe_id?: string | null }, ingredient: string): Quantity | null {
  const quantity = storedShoppingQuantity(entry);
  const key = shoppingIngredientKey(ingredient);
  if (shoppingIngredientKey(quantity.name) === key) {
    if (quantity.unit && !pieceUnit.test(quantity.unit)) return null;
    if (quantity.amount && shoppingAmountValue(quantity.amount) === null) return null;
    return { ...quantity, amount: quantity.amount ?? "1" };
  }
  const match = !quantity.amount && !quantity.unit ? countPrefix.exec(quantity.name) : null;
  return match && shoppingIngredientKey(match[2]) === key && shoppingAmountValue(match[1]) !== null
    ? { name: match[2], amount: match[1], unit: null }
    : null;
}

export function shoppingAmountValue(amount: string | null): number | null {
  if (!amount || !numericAmount.test(amount)) return null;
  const value = Number(amount.replace(",", "."));
  return Number.isFinite(value) ? value : null;
}

export function stepShoppingAmount(amount: string | null, value: number, direction: 1 | -1): string | null {
  const [whole, fraction = ""] = (amount ?? "").split(/[.,]/);
  const integerDigits = whole.replace(/^0+/, "").length;
  const firstFractionDigit = fraction.search(/[1-9]/);
  const exponent = integerDigits ? integerDigits - 1 : firstFractionDigit < 0 ? 0 : -firstFractionDigit - 1;
  const next = value + direction * 10 ** exponent;
  return next <= 0 ? null : Number(next.toFixed(Math.min(100, fraction.length))).toString();
}
