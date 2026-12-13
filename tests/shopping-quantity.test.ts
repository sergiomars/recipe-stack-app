import assert from "node:assert/strict";
import { test } from "node:test";
import { recipeShoppingIngredient, storedShoppingQuantity, parseShoppingInput, shoppingAmountValue, shoppingQuantity, shoppingPieceQuantity, stepShoppingAmount } from "../lib/shopping-quantity";

test("splits manually typed quantities into name, amount and recognised unit", () => {
  assert.deepEqual(parseShoppingInput(" 350 g Zucker "), { name: "Zucker", amount: "350", unit: "g" });
  assert.deepEqual(parseShoppingInput("350g brauner Zucker"), { name: "brauner Zucker", amount: "350", unit: "g" });
  assert.deepEqual(parseShoppingInput("1,5 kg Äpfel"), { name: "Äpfel", amount: "1,5", unit: "kg" });
  assert.deepEqual(parseShoppingInput("2 Stk. Peperoni"), { name: "Peperoni", amount: "2", unit: "Stk." });
});

test("keeps ambiguous text and ingredient names unchanged", () => {
  for (const name of ["Zucker", "7 Up", "350 Grammzucker", "2–3 g Zucker", "350 g", "350gZucker"]) {
    assert.deepEqual(parseShoppingInput(name), { name, amount: null, unit: null });
  }
});

test("reads legacy entries and respects already structured data", () => {
  const sugar = { name: "Zucker", amount: "350", unit: "g" };
  assert.deepEqual(shoppingQuantity({ name: "350 g Zucker", amount: null, unit: null }), sugar);
  assert.deepEqual(shoppingQuantity({ name: "Zucker", amount: "350 g", unit: null }), sugar);
  assert.deepEqual(shoppingQuantity(sugar), sugar);
  const range = { name: "Zucker", amount: "2–3", unit: "EL" };
  assert.deepEqual(shoppingQuantity(range), range);
  assert.equal(shoppingAmountValue(range.amount), null);
});

test("plus and minus change the first significant digit", () => {
  assert.equal(stepShoppingAmount("350", 350, 1), "450");
  assert.equal(stepShoppingAmount("350", 350, -1), "250");
  assert.equal(stepShoppingAmount("1,5", 1.5, 1), "2.5");
  assert.equal(stepShoppingAmount("0,35", 0.35, -1), "0.25");
  assert.equal(stepShoppingAmount("100", 100, -1), null);
  assert.equal(stepShoppingAmount(null, 0, 1), "1");
});


test("matches both structured and legacy piece quantities when a suggestion is tapped", () => {
  const item = { name: "Avocado", amount: "2", unit: null };
  assert.deepEqual(shoppingPieceQuantity(item, "avocado"), item);
  assert.deepEqual(shoppingPieceQuantity({ name: "2 Avocado", amount: null, unit: null }, "Avocado"), item);
  assert.deepEqual(shoppingPieceQuantity({ ...item, unit: "Stk." }, "Avocado"), { ...item, unit: "Stk." });
  assert.deepEqual(shoppingPieceQuantity({ ...item, amount: null }, "Avocado"), { ...item, amount: "1" });
});

test("keeps weights, nonnumeric amounts and unrelated product names separate", () => {
  assert.equal(shoppingPieceQuantity({ name: "Avocado", amount: "250", unit: "g" }, "Avocado"), null);
  assert.equal(shoppingPieceQuantity({ name: "250 g Avocado", amount: null, unit: null }, "Avocado"), null);
  assert.equal(shoppingPieceQuantity({ name: "Avocado", amount: "nach Bedarf", unit: null }, "Avocado"), null);
  assert.equal(shoppingPieceQuantity({ name: "2 Avocadocreme", amount: null, unit: null }, "Avocado"), null);
  assert.deepEqual(shoppingPieceQuantity({ name: "7 Up", amount: null, unit: null }, "7 Up"), { name: "7 Up", amount: "1", unit: null });
});

test("normalizes unitless recipe counts before scaling or updating the shopping list", () => {
  const recipe = { name: "3 Eier", amount: null, unit: null };
  const expected = { name: "Eier", amount: "3", unit: null };
  assert.deepEqual(recipeShoppingIngredient(recipe, 4, "omeletten"), { ...expected, source_recipe_id: "omeletten" });
  assert.deepEqual(recipeShoppingIngredient(recipe, 8, "omeletten"), { ...expected, amount: "6", source_recipe_id: "omeletten" });
  const existing = storedShoppingQuantity({ ...recipe, source_recipe_id: "omeletten" });
  assert.deepEqual(existing, expected);
  assert.equal(stepShoppingAmount(existing.amount, shoppingAmountValue(existing.amount)!, 1), "4");
  assert.deepEqual(storedShoppingQuantity({ ...recipe, amount: "1", source_recipe_id: "omeletten" }), { ...expected, amount: "4" });
  assert.deepEqual(storedShoppingQuantity(recipe), recipe);
});

test("recipe imports preserve existing units and continue parsing combined measured quantities", () => {
  for (const entry of [
    { name: "Zucker", amount: "350", unit: "g" },
    { name: "Milch", amount: "0,5", unit: "l" },
    { name: "Salz", amount: "2", unit: "TL" },
    { name: "7 Up", amount: "2", unit: null },
  ]) {
    assert.deepEqual(recipeShoppingIngredient(entry, 4, "recipe"), { ...entry, source_recipe_id: "recipe" });
    assert.deepEqual(storedShoppingQuantity({ ...entry, source_recipe_id: "recipe" }), entry);
  }
  assert.deepEqual(recipeShoppingIngredient({ name: "350 g Zucker", amount: null, unit: null }, 8, "recipe"), {
    name: "Zucker", amount: "700", unit: "g", source_recipe_id: "recipe",
  });
});
