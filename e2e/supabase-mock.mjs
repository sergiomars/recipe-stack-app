import { createServer } from "node:http";

const recipes = {
  "00000000-0000-4000-8000-000000000101": {
    title: "Omeletten",
    ingredient: { name: "3 Eier", amount: null, unit: null },
  },
  "00000000-0000-4000-8000-000000000102": {
    title: "Zitronenkuchen",
    ingredient: { name: "Zucker", amount: "350", unit: "g" },
  },
};
const user = {
  id: "00000000-0000-4000-8000-000000000111",
  email: "playwright@example.test",
  aud: "authenticated",
  role: "authenticated",
  user_metadata: {},
  app_metadata: {},
  created_at: "2026-01-01T00:00:00.000Z",
};
const emptyTables = new Set([
  "recipe_favorites", "recipe_hidden_by_users", "recipe_category_links", "recipe_steps",
  "favorite_ingredients", "shopping_ingredient_categories", "shopping_ingredient_category_overrides",
  "recipe_stack", "calendar_meals", "calendar_events", "recipe_categories",
]);
let rows = [];
const ownRecipes = new Map();
const photos = new Map();
let nextId = 1;
let adminMode = false;
let photoTableMissing = false;
let heldLists = null;
let heldHomeAuth = null;
let dashboardMenus = false;
let extraRecipes = false;

function releaseLists() {
  heldLists?.release();
  heldLists = null;
}

async function body(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1:3121");
  const { pathname, searchParams } = url;
  const method = req.method;
  res.setHeader("access-control-allow-origin", "http://127.0.0.1:3120");
  res.setHeader("access-control-allow-methods", "GET, POST, PATCH, DELETE, OPTIONS");
  res.setHeader("access-control-allow-headers", req.headers["access-control-request-headers"] ?? "*");

  function json(data, status = 200) {
    res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(data));
  }
  function noContent() { res.writeHead(204).end(); }

  try {
    if (method === "OPTIONS") return noContent();
    if (method === "GET" && pathname === "/health") return json({ ready: true });
    if (method === "POST" && pathname === "/__test/reset") {
      releaseLists();
      heldHomeAuth?.release();
      heldHomeAuth = null;
      rows = [];
      ownRecipes.clear();
      photos.clear();
      nextId = 1;
      adminMode = false;
      photoTableMissing = false;
      dashboardMenus = false;
      extraRecipes = false;
      return noContent();
    }
    if (method === "POST" && pathname === "/__test/extra-recipes") {
      extraRecipes = true;
      return noContent();
    }
    if (method === "POST" && pathname === "/__test/dashboard-menus") {
      dashboardMenus = true;
      return noContent();
    }
    if (method === "POST" && pathname === "/__test/photo-table-missing") {
      photoTableMissing = true;
      return noContent();
    }
    if (method === "POST" && pathname === "/__test/admin") {
      adminMode = (await body(req)).enabled === true;
      return noContent();
    }
    if (method === "POST" && pathname === "/__test/hold-lists") {
      releaseLists();
      let release;
      const pending = new Promise(resolve => { release = resolve; });
      heldLists = { pending, release, started: false };
      return noContent();
    }
    if (method === "GET" && pathname === "/__test/hold-lists") return json({ started: heldLists?.started ?? false });
    if (method === "POST" && pathname === "/__test/release-lists") {
      releaseLists();
      return noContent();
    }
    if (method === "POST" && pathname === "/__test/hold-home-auth") {
      heldHomeAuth?.release();
      let release;
      const pending = new Promise(resolve => { release = resolve; });
      heldHomeAuth = { pending, release, authRequests: 0, listsStarted: false };
      return noContent();
    }
    if (method === "GET" && pathname === "/__test/hold-home-auth") {
      return json({ authRequests: heldHomeAuth?.authRequests, listsStarted: heldHomeAuth?.listsStarted });
    }
    if (method === "POST" && pathname === "/__test/release-home-auth") {
      heldHomeAuth?.release();
      heldHomeAuth = null;
      return noContent();
    }
    if (method === "GET" && pathname === "/auth/v1/user") {
      const hold = heldHomeAuth;
      // First check is middleware; hold the page's authoritative check.
      if (hold && ++hold.authRequests > 1) await hold.pending;
      return json(user);
    }
    if (method === "POST" && pathname === "/rest/v1/rpc/recent_shopping_ingredients") return json([]);

    const table = pathname.startsWith("/rest/v1/") ? pathname.slice("/rest/v1/".length) : "";
    if (method === "GET" && table === "custom_lists") {
      if (heldHomeAuth) heldHomeAuth.listsStarted = true;
      const hold = heldLists;
      if (hold) {
        hold.started = true;
        await hold.pending;
      }
      return json([{ id: "00000000-0000-4000-8000-000000000201", name: "Packliste" }]);
    }
    if (method === "GET" && table === "recipe_stack" && dashboardMenus) {
      return json(Object.entries(recipes).map(([id, recipe], index) => ({ id: index + 1, position: index + 1, servings: 4, recipe: { id, title: recipe.title } })));
    }
    if (method === "GET" && emptyTables.has(table)) return json([]);
    const viewer = req.headers.authorization?.endsWith(".c2ln") ? user.id : null;
    const service = req.headers.authorization === "Bearer local-playwright-service-key";
    const recipeForPhoto = id => ownRecipes.get(id) ?? (recipes[id] && { created_by: null, is_published: true });
    const canWritePhoto = recipe => Boolean(viewer && recipe && (recipe.created_by === viewer || adminMode && recipe.is_published));
    if (table === "recipe_photos") {
      if (photoTableMissing) return json({ code: "PGRST205", message: "Table not found" }, 404);
      if (method === "GET" && searchParams.get("select") === "recipe_id,revision") {
        const ids = searchParams.get("recipe_id")?.match(/^in\.\((.*)\)$/)?.[1].split(",");
        return json([...photos.values()].filter(photo => {
          if (ids && !ids.includes(photo.recipe_id)) return false;
          const recipe = recipeForPhoto(photo.recipe_id);
          return recipe && (recipe.is_published || recipe.created_by === viewer);
        }).map(({ recipe_id, revision }) => ({ recipe_id, revision })));
      }
      if (method === "POST") {
        const photo = await body(req);
        if (!canWritePhoto(recipeForPhoto(photo.recipe_id))) return json({ code: "42501" }, 403);
        if (photos.has(photo.recipe_id) && !req.headers.prefer?.includes("resolution=merge-duplicates")) {
          return json({ code: "23505", message: "Foto bereits vorhanden" }, 409);
        }
        photos.set(photo.recipe_id, photo);
        return noContent();
      }
      const id = searchParams.get("recipe_id")?.slice(3);
      const owner = recipeForPhoto(id);
      const photo = photos.get(id);
      if (!photo || !owner || !owner.is_published && owner.created_by !== viewer) return json([]);
      if (method === "DELETE") {
        if (!canWritePhoto(owner)) return json([]);
        photos.delete(id);
        return json([{ recipe_id: id }]);
      }
      if (method === "GET") {
        return json([searchParams.get("select") === "jpeg" ? { jpeg: photo.jpeg } : { revision: photo.revision }]);
      }
    }
    if (method === "POST" && table === "recipes") {
      const id = "00000000-0000-4000-8000-000000000209";
      ownRecipes.set(id, { ...await body(req), id });
      return json({ id }, 201);
    }
    if (method === "POST" && ["recipe_ingredients", "recipe_steps", "recipe_category_links"].includes(table)) return noContent();
    if (method === "GET" && table === "admin_users") return json(service && adminMode ? [{ user_id: user.id }] : []);
    if (method === "POST" && table === "rpc/admin_update_recipe") return noContent();
    if (method === "GET" && table === "recipes") {
      const id = searchParams.get("id")?.slice(3);
      if (!id) return json([...Object.entries(recipes).map(([id, recipe]) => ({
        id, title: recipe.title, description: "Playwright-Testrezept", created_by: null,
        is_published: true, ingredients: [{ id: 1, ...recipe.ingredient }], steps: [], categories: [],
      })), ...(extraRecipes ? Array.from({ length: 20 }, (_, index) => ({
        id: "00000000-0000-4000-8000-" + String(index + 300).padStart(12, "0"),
        title: "Platzhalter-Rezept " + index, description: "Testrezept", created_by: null,
        is_published: true, ingredients: [], steps: [], categories: [],
      })) : []), ...[...ownRecipes.values()].filter(recipe => service || recipe.is_published || recipe.created_by === viewer)
        .map(recipe => ({ ingredients: [], steps: [], categories: [], ...recipe }))]);
      const own = ownRecipes.get(id);
      if (searchParams.get("is_published") === "eq.true") {
        const candidate = own ?? (recipes[id] && { ...recipes[id], is_published: true });
        return json(candidate?.is_published && searchParams.get("title") === "eq." + candidate.title ? [{ id }] : []);
      }
      if (service && searchParams.get("select")?.includes("ingredients:recipe_ingredients")) {
        const recipe = recipes[id];
        const result = own ? { ingredients: [], steps: [], categories: [], ...own }
          : recipe ? { id, title: recipe.title, description: "Playwright-Testrezept", created_by: null,
            is_published: true, ingredients: [{ id: 1, ...recipe.ingredient }], steps: [], categories: [] } : null;
        return json(result ? [result] : []);
      }
      if (own) return req.headers.authorization === "Bearer local-playwright-service-key" || viewer === own.created_by || own.is_published
        ? json(req.headers.accept === "application/vnd.pgrst.object+json" ? own : [own]) : json([], 200);
      const recipe = recipes[id];
      return recipe
        ? json({ id, title: recipe.title, description: "Playwright-Testrezept", created_by: null })
        : json({ message: "Unbekanntes Rezept" }, 404);
    }
    if (method === "GET" && table === "recipe_ingredients") {
      const id = searchParams.get("recipe_id")?.slice(3);
      return recipes[id] ? json([{ id: 1, ...recipes[id].ingredient }]) : json([], 200);
    }
    if (table === "shopping_items") {
      if (method === "GET") return json(rows);
      if (method === "POST") {
        const entries = await body(req);
        if (!Array.isArray(entries)) return json({ message: "Zutatenliste erwartet" }, 400);
        rows.push(...entries.map(entry => ({ ...entry, id: nextId++, checked: false, created_at: new Date().toISOString() })));
        return noContent();
      }
      if (method === "PATCH") {
        const id = searchParams.get("id")?.slice(3);
        const row = rows.find(entry => String(entry.id) === id);
        if (!row) return json({ message: "Unbekannter Einkaufseintrag" }, 404);
        Object.assign(row, await body(req));
        return noContent();
      }
    }
    return json({ message: "Nicht simulierter Pfad: " + method + " " + pathname }, 404);
  } catch {
    return json({ message: "Ungültige Testanfrage" }, 400);
  }
}).listen(3121, "127.0.0.1");
