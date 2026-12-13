import assert from "node:assert/strict";
import { test } from "node:test";
import { scaleIngredientAmount } from "../lib/recipe-portions";

test("scales amounts up and down for a different number of servings", () => {
  assert.equal(scaleIngredientAmount("350", 8), "700");
  assert.equal(scaleIngredientAmount("3 Eier", 2), "1.5 Eier");
  assert.equal(scaleIngredientAmount("1,5 dl", 2), "0.75 dl");
});

test("scales fractions while preserving their suffix", () => {
  assert.equal(scaleIngredientAmount("  1 / 2 TL  ", 6), "0.75 TL");
  assert.equal(scaleIngredientAmount("1/3 Tasse", 2), "0.167 Tasse");
  assert.equal(scaleIngredientAmount("1/0 TL", 2), "1/0 TL");
});

test("keeps the original amount for four servings and leaves free text intact", () => {
  assert.equal(scaleIngredientAmount(" 1,5 dl ", 4), "1,5 dl");
  assert.equal(scaleIngredientAmount("nach Geschmack", 6), "nach Geschmack");
  assert.equal(scaleIngredientAmount("  ", 4), null);
  assert.equal(scaleIngredientAmount(null, 8), null);
});
