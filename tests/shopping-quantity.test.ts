import assert from "node:assert/strict";
import { test } from "node:test";
import { parseShoppingInput, shoppingAmountValue, shoppingQuantity, stepShoppingAmount } from "../lib/shopping-quantity";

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
