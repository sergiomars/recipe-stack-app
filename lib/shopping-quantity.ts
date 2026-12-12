type Quantity = { name: string; amount: string | null; unit: string | null };

const numberPattern = String.raw`\d+(?:[.,]\d+)?`;
const unitPattern = String.raw`(?:kg|g|mg|dl|cl|ml|l|tl|el|stk\.?|stück|prise[n]?|packung(?:en)?|päckchen|dose[n]?|bund|becher|flasche[n]?|gramm|kilogramm|liter|milliliter|teelöffel|esslöffel)`;
const quantityPrefix = new RegExp(`^(${numberPattern})\\s*(${unitPattern})\\s+(\\S.*)$`, "iu");
const numericAmount = new RegExp(`^${numberPattern}$`);
const amountWithUnit = new RegExp(`^(${numberPattern})\\s*(${unitPattern})$`, "iu");

export function parseShoppingInput(input: string): Quantity {
  const name = input.trim();
  const match = quantityPrefix.exec(name);
  if (!match) return { name, amount: null, unit: null };
  return { name: match[3], amount: match[1], unit: match[2] };
}

export function shoppingQuantity({ name, amount, unit }: Quantity): Quantity {
  const cleanAmount = amount?.trim() || null;
  const cleanUnit = unit?.trim() || null;
  if (!cleanAmount && !cleanUnit) return parseShoppingInput(name);
  const match = !cleanUnit && cleanAmount ? amountWithUnit.exec(cleanAmount) : null;
  return { name, amount: match ? match[1] : cleanAmount, unit: match ? match[2] : cleanUnit };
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
