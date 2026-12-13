import assert from "node:assert/strict";
import { test } from "node:test";
import { isStructuredPreparation, parsePreparation } from "../lib/recipe-preparation";

test("keeps headings, prose and both kinds of instruction lists in order", () => {
  const text = "## Vorbereitung\n\nGut umrühren.\nDanach ruhen lassen.\n\n1. Schneiden\n2) Braten\n\n- Salz\n* Pfeffer";
  assert.equal(isStructuredPreparation(text), true);
  assert.deepEqual(parsePreparation(text), [
    { type: "heading", text: "Vorbereitung" },
    { type: "paragraph", text: "Gut umrühren. Danach ruhen lassen." },
    { type: "list", ordered: true, items: ["Schneiden", "Braten"] },
    { type: "list", ordered: false, items: ["Salz", "Pfeffer"] },
  ]);
});

test("ignores empty input and handles simple prose without treating its digits as a list", () => {
  assert.deepEqual(parsePreparation("   \n    "), []);
  assert.equal(isStructuredPreparation("2 Minuten rühren."), false);
  assert.deepEqual(parsePreparation("2 Minuten rühren."), [{ type: "paragraph", text: "2 Minuten rühren." }]);
  assert.equal(isStructuredPreparation("# Backen"), true);
  assert.equal(isStructuredPreparation("1) Backen"), true);
});
