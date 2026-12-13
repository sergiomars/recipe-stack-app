import assert from "node:assert/strict";
import { createServer } from "node:http";
import { before, after, beforeEach, test } from "node:test";
import { addShoppingItems, addShoppingSuggestion } from "../lib/shopping-items";

type Row = { id: number; name: string; amount: string | null; unit: string | null; checked: boolean; source_recipe_id: string | null };
type Request = { method: string | undefined; path: string; query: URLSearchParams; body: unknown };

let rows: Row[] = [];
let requests: Request[] = [];
let fail: ((request: Request) => boolean) | undefined;
let history: unknown = [{ name: "Avocado", count: 2 }];

function row(id: number, name: string, amount: string | null, unit: string | null = null): Row {
  return { id, name, amount, unit, checked: true, source_recipe_id: null };
}

const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const originalKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const server = createServer(async (req, res) => {
  const url = new URL(req.url!, "http://localhost");
  const parts: Buffer[] = [];
  for await (const part of req) parts.push(part);
  const raw = Buffer.concat(parts).toString();
  const request = { method: req.method, path: url.pathname, query: url.searchParams, body: raw ? JSON.parse(raw) : null };
  requests.push(request);
  res.setHeader("Content-Type", "application/json");
  if (fail?.(request)) {
    res.writeHead(500).end(JSON.stringify({ message: "Simulierter Datenbankfehler" }));
  } else if (url.pathname === "/rest/v1/rpc/recent_shopping_ingredients") {
    res.end(JSON.stringify(history));
  } else if (url.pathname === "/rest/v1/shopping_items" && req.method === "GET") {
    res.end(JSON.stringify(rows));
  } else if (url.pathname === "/rest/v1/shopping_items" && ["PATCH", "DELETE", "POST"].includes(req.method!)) {
    res.writeHead(204).end();
  } else {
    res.writeHead(404).end(JSON.stringify({ message: "Unbekannter Pfad" }));
  }
});

before(async () => {
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  assert(address && typeof address !== "string");
  process.env.NEXT_PUBLIC_SUPABASE_URL = `http://127.0.0.1:${address.port}`;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "local-test-key";
});

after(async () => {
  if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  else process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
  if (originalKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalKey;
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});

beforeEach(() => {
  requests = [];
  rows = [];
  fail = undefined;
  history = [{ name: "Avocado", count: 2 }];
});

test("ignores empty entries without calling Supabase", async () => {
  assert.deepEqual(await addShoppingItems([{ name: "   " }]), { added: 0, merged: 0, recentIngredients: null });
  assert.equal(requests.length, 0);
});

test("tapping a suggestion raises 2 Avocado to 3 and leaves gram entries untouched", async () => {
  rows = [row(1, "Avocado", "2"), row(2, "Avocado", "250", "g")];
  const result = await addShoppingSuggestion("Avocado");
  assert.deepEqual(result, { added: 0, merged: 1, recentIngredients: history });
  assert.deepEqual(requests.map(r => r.method), ["GET", "PATCH", "POST"]);
  assert.equal(requests[1].query.get("id"), "eq.1");
  assert.deepEqual(requests[1].body, { amount: "3", checked: false, source_recipe_id: null });
  assert.deepEqual(requests[2].body, { p_added_names: ["Avocado"] });
});

test("merges matching gram entries and leaves different units in their own rows", async () => {
  rows = [row(1, "Zucker", "350", "g"), row(2, "zucker", "25", "G")];
  const result = await addShoppingItems([
    { name: "zucker", amount: "0,5", unit: "g" },
    { name: " Zucker ", amount: "4.5", unit: "g" },
    { name: "Zucker", amount: 2, unit: "TL" },
  ]);
  assert.equal(result.added, 1);
  assert.deepEqual(requests.map(r => r.method), ["GET", "PATCH", "DELETE", "POST", "POST"]);
  assert.equal(requests[1].query.get("id"), "eq.1");
  assert.deepEqual(requests[1].body, { amount: "380", checked: false, source_recipe_id: null });
  assert.equal(requests[2].query.get("id"), "in.(2)");
  assert.deepEqual(requests[3].body, [{ name: "Zucker", amount: "2", unit: "TL" }]);
  assert.deepEqual(requests[4].body, { p_added_names: ["zucker", "Zucker", "Zucker"] });
});

test("records recipe source and normalizes the count when merging a legacy recipe entry", async () => {
  rows = [{ ...row(4, "3 Eier", null), source_recipe_id: "omeletten" }];
  await addShoppingSuggestion("Eier");
  assert.deepEqual(requests[1].body, { name: "Eier", amount: "4", checked: false, source_recipe_id: "omeletten" });
});

test("caps the history request at the last 100 entries and keeps a successful add if history fails", async () => {
  fail = r => r.path.endsWith("/recent_shopping_ingredients");
  const entries = Array.from({ length: 102 }, (_, i) => ({ name: ` Zutat   ${i} ` }));
  const result = await addShoppingItems(entries);
  assert.deepEqual(result, { added: 102, merged: 0, recentIngredients: null });
  assert.equal(requests.length, 3);
  assert.deepEqual(requests[2].body, { p_added_names: entries.slice(-100).map(entry => entry.name.trim().replace(/\s+/g, " ")) });
});

test("reports failed shopping writes without recording those items in history", async () => {
  fail = r => r.path.endsWith("/shopping_items") && r.method === "POST";
  await assert.rejects(addShoppingItems([{ name: "Avocado" }]), /Simulierter Datenbankfehler/);
  assert.deepEqual(requests.map(r => r.method), ["GET", "POST"]);
});
