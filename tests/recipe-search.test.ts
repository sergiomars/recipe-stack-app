import assert from "node:assert/strict";
import { test } from "node:test";
import { recipeCardPage, readRecipeQuery, recipeListHref, recipeTitleMatches } from "../lib/recipe-search";

test("matches partial recipe titles regardless of casing, accents and spacing", () => {
  assert.ok(recipeTitleMatches("Crème   brûlée", "  CREME brul "));
  assert.ok(recipeTitleMatches("Kartoffel-Rösti", "rosti"));
  assert.ok(!recipeTitleMatches("Kartoffel-Rösti", "Avocado"));
  assert.ok(!recipeTitleMatches("100 Ideen", "%"));
});

test("search and filters survive each other's changes; clearing only clears the search", () => {
  const filters = { types: ["main", "starter"], origins: ["ch"], privateOnly: true };
  const url = new URL(recipeListHref({ ...filters, query: " Rösti & Ei " }), "https://example.test");
  assert.equal(url.searchParams.get("q"), "Rösti & Ei");
  assert.deepEqual(url.searchParams.getAll("type"), filters.types);
  assert.equal(url.searchParams.get("origin"), "ch");
  assert.equal(url.searchParams.get("visibility"), "private");
  assert.equal(recipeListHref({ ...filters, query: " " }), "/recipes?type=main&type=starter&origin=ch&visibility=private");
  assert.equal(recipeListHref({ types: [], origins: [], privateOnly: false, query: "" }), "/recipes");
});

test("bounds direct query parameters and handles duplicates", () => {
  assert.equal(readRecipeQuery([" Rösti ", "Suppe"]), "Rösti");
  assert.equal(readRecipeQuery("x".repeat(300)).length, 120);
  assert.equal(readRecipeQuery(undefined), "");
});

test("limits rendered cards and keeps search and filters when paging", () => {
  const cards = Array.from({ length: 52 }, (_, id) => id);
  assert.deepEqual(recipeCardPage(cards, undefined).items, cards.slice(0, 16));
  assert.deepEqual(recipeCardPage(cards, "999999").items, cards.slice(48));
  assert.equal(recipeCardPage(cards, ["2", "3"]).page, 1);
  assert.equal(recipeCardPage([], "2").page, 1);
  assert.equal(recipeListHref({ query: "Suppe", types: ["warm"], origins: [], privateOnly: true, page: 2, favoritePage: 3 }),
    "/recipes?q=Suppe&type=warm&visibility=private&page=2&favoriten=3");
});
