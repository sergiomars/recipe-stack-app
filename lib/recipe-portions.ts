export const RECIPE_BASE_SERVINGS = 4;

function formatAmount(value: number) {
  return Number(value.toFixed(3)).toString();
}

export function scaleIngredientAmount(amount: string | null, servings: number) {
  const source = amount?.trim() ?? "";
  if (!source || servings === RECIPE_BASE_SERVINGS) return source || null;
  const factor = servings / RECIPE_BASE_SERVINGS;
  const fraction = source.match(/^(\d+)\s*\/\s*(\d+)(.*)$/);
  if (fraction) {
    const denominator = Number(fraction[2]);
    if (!denominator) return source;
    return `${formatAmount((Number(fraction[1]) / denominator) * factor)}${fraction[3]}`;
  }
  const decimal = source.match(/^(\d+(?:[.,]\d+)?)(.*)$/);
  if (!decimal) return source;
  return `${formatAmount(Number(decimal[1].replace(",", ".")) * factor)}${decimal[2]}`;
}
