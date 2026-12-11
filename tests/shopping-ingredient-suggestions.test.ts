import assert from "node:assert/strict";
import { test } from "node:test";
import { matchShoppingIngredients } from "../lib/shopping-ingredient-suggestions";

test("ranks matching history by count and keeps matching favorites and defaults", () => {
  assert.deepEqual(
    matchShoppingIngredients("AVO", ["Avocadoöl", "Tomaten"], ["Avocado", "Avocado-Dip"], [
      { name: "  avocado  ", use_count: 10 },
      { name: "Mini-Avocado", use_count: 3 },
      { name: "Tomaten", use_count: 99 },
    ]),
    ["Avocado", "Mini-Avocado", "Avocado-Dip", "Avocadoöl"],
  );
});

test("deduplicates accent composition, casing and spaces across sources", () => {
  assert.deepEqual(
    matchShoppingIngredients("crème f", ["Crème fraîche"], ["Crème fraîche"], [
      { name: "cre\u0300me  fraîche", use_count: 5 },
    ]),
    ["Crème fraîche"],
  );
});

test("retains prefix priority at equal frequency and caps results at ten", () => {
  const defaults = Array.from({ length: 12 }, (_, index) => "Apfel " + (index + 1));
  const results = matchShoppingIngredients("apfel", [...defaults, "Bio-Apfel"], [], []);
  assert.equal(results.length, 10);
  assert.equal(results[0], "Apfel 1");
  assert.ok(!results.includes("Bio-Apfel"));
  assert.deepEqual(matchShoppingIngredients("   ", defaults, [], []), []);
});
