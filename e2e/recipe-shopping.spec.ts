import { type Page, expect, test } from "@playwright/test";

const user = {
  id: "00000000-0000-4000-8000-000000000111",
  email: "playwright@example.test",
  aud: "authenticated",
  role: "authenticated",
  app_metadata: {},
  user_metadata: {},
};

function mockSession() {
  // Synthetic local session. Only the mock Supabase server accepts it.
  const encode = (data: unknown) => Buffer.from(JSON.stringify(data)).toString("base64url");
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  return "base64-" + encode({
    access_token: encode({ alg: "HS256", typ: "JWT" }) + "." + encode({ sub: user.id, exp: expiresAt, role: user.role }) + ".c2ln",
    refresh_token: "local-test-refresh",
    expires_at: expiresAt,
    expires_in: 3600,
    token_type: "bearer",
    user,
  });
}

test.beforeEach(async ({ context, request, baseURL }) => {
  await expect(await request.post("http://127.0.0.1:3121/__test/reset")).toBeOK();
  await context.addCookies([{ name: "sb-127-auth-token", value: mockSession(), url: baseURL! }]);
});

const cases = [
  { recipeId: "00000000-0000-4000-8000-000000000101", title: "Omeletten", name: "Eier",
    initial: "3 Eier", increased: "4 Eier", afterTwoDecreases: "2 Eier" },
  { recipeId: "00000000-0000-4000-8000-000000000102", title: "Zitronenkuchen", name: "Zucker",
    initial: "350 g Zucker", increased: "450 g Zucker", afterTwoDecreases: "250 g Zucker" },
];

for (const { recipeId, title, name, initial, increased, afterTwoDecreases } of cases) {
  test(title + ": Zutaten zum Einkauf hinzufügen und die Menge ändern", async ({ page }) => {
    await page.goto("/recipes/" + recipeId);
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await expect(page.getByText(initial, { exact: true })).toBeVisible();
    const shop = page.getByRole("button", { name: "Zutaten einkaufen", exact: true });
    await expect(shop).toHaveCSS("background-image", /linear-gradient/);
    await expect(page.getByRole("button", { name: "+ Einplanen", exact: true })).toHaveCSS("background-image", "none");
    await shop.tap();
    await expect(page.getByText("Zutaten zur Einkaufsliste hinzugefügt.", { exact: true })).toBeVisible();

    await page.getByRole("link", { name: "Einkauf", exact: true }).tap();
    await expect(page.getByRole("heading", { name: "Einkaufsliste" })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: initial, exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Menge von " + name + " erhöhen" }).tap();
    await expect(page.getByRole("checkbox", { name: increased, exact: true })).toBeVisible();
    const minus = page.getByRole("button", { name: "Menge von " + name + " verringern" });
    await minus.tap();
    await expect(page.getByRole("checkbox", { name: initial, exact: true })).toBeVisible();
    await minus.tap();
    await expect(page.getByRole("checkbox", { name: afterTwoDecreases, exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByRole("checkbox", { name: afterTwoDecreases, exact: true })).toBeVisible();
  });
}

test("In Menüs bleiben Einkauf und Kalender sichtbar, aber keine Tags", async ({ page, baseURL }) => {
  const recipeId = "00000000-0000-4000-8000-000000000102";
  await page.route(/\/rest\/v1\/recipe_stack\?/, route => {
    expect(new URL(route.request().url()).searchParams.get("select")).not.toContain("recipe_categories");
    return route.fulfill({
      headers: { "access-control-allow-origin": baseURL! },
      json: [{
        id: 1, position: 1, servings: 8,
        recipe: { id: recipeId, title: "Zitronenkuchen", categories: [
          { category: { name: "Dessert", kind: "type" } },
          { category: { name: "Schweiz", kind: "origin" } },
        ] },
      }],
    });
  });
  await page.route(/\/rest\/v1\/calendar_meals\?/, route => route.fulfill({
    headers: { "access-control-allow-origin": baseURL! },
    json: [{ recipe_id: recipeId, plan_date: "2099-12-15", meal_type: "evening" }],
  }));
  await page.goto("/stack");
  const card = page.locator(".menu-recipe-card").filter({ hasText: "Zitronenkuchen" });
  const shop = card.getByRole("button", { name: "Zutaten einkaufen", exact: true });
  await expect(card.getByRole("heading", { name: "Zitronenkuchen" })).toBeVisible();
  await expect(card.getByText("Dessert", { exact: true })).toHaveCount(0);
  await expect(card.getByText("Schweiz", { exact: true })).toHaveCount(0);
  await expect(card.getByText("#1", { exact: true })).toHaveCount(0);
  await expect(card.getByText("Im Kalender", { exact: true })).toBeVisible();
  await expect(card.getByText(/Abends/)).toBeVisible();
  await expect(card.getByRole("button", { name: "Personenzahl erhöhen" })).toBeEnabled();
  await expect(shop).toHaveCSS("background-image", /linear-gradient/);
  await expect(card.getByRole("button", { name: "Aus Menüs entfernen", exact: true })).toHaveCSS("background-image", "none");

  await shop.tap();
  await expect(page.getByText("Zutaten zur Einkaufsliste hinzugefügt.", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Einkauf", exact: true }).tap();
  await expect(page.getByRole("checkbox", { name: "700 g Zucker", exact: true })).toBeVisible();
});

test("zeigt Einkaufseinträge und Mengenbedienung, bevor Kategorien und Favoriten geladen sind", async ({ page, baseURL }) => {
  let release = () => {};
  const lookupsReady = new Promise<void>(resolve => { release = resolve; });
  const headers = { "access-control-allow-origin": baseURL! };
  const started = { categories: false, favorites: false };
  await page.route(/\/rest\/v1\/shopping_ingredient_categories\?/, async route => {
    started.categories = true;
    await lookupsReady;
    await route.fulfill({ headers, json: [{ ingredient_key: "eier", ingredient_name: "Eier", category: "dairy" }] });
  });
  await page.route(/\/rest\/v1\/favorite_ingredients\?/, async route => {
    started.favorites = true;
    await lookupsReady;
    await route.fulfill({ headers, json: [{ id: "demo-favorite", name: "Eier" }] });
  });

  try {
    await page.goto("/recipes/00000000-0000-4000-8000-000000000101");
    await page.getByRole("button", { name: "Zutaten einkaufen" }).tap();
    await expect(page.getByText("Zutaten zur Einkaufsliste hinzugefügt.", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Einkauf", exact: true }).tap();
    await expect.poll(() => started).toEqual({ categories: true, favorites: true });
    await expect(page.getByRole("checkbox", { name: "3 Eier", exact: true })).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Kategorie für Eier" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Eier ohne Menge zu Lieblingszutaten hinzufügen" })).toBeDisabled();

    await page.getByRole("button", { name: "Menge von Eier erhöhen" }).tap();
    await expect(page.getByRole("checkbox", { name: "4 Eier", exact: true })).toBeVisible();
    release();

    await expect(page.getByRole("heading", { name: "Milchprodukte", exact: true })).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Kategorie für Eier" })).toHaveValue("dairy");
    await expect(page.getByRole("button", { name: "Eier aus Lieblingszutaten entfernen" })).toBeEnabled();
    await expect(page.getByRole("checkbox", { name: "4 Eier", exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("checkbox", { name: "4 Eier", exact: true })).toBeVisible();
  } finally {
    release();
  }
});

test("die Startseite zeigt Dashboard und fertige Karten, auch wenn Listen noch laden", async ({ page, request, context }) => {
  const mock = "http://127.0.0.1:3121";
  await expect(await request.post(mock + "/__test/hold-lists")).toBeOK();

  try {
    // The document never finishes loading while the server-side list query is held.
    await page.goto("/", { waitUntil: "commit" });
    await expect.poll(async () => (await (await request.get(mock + "/__test/hold-lists")).json()).started).toBe(true);
    await expect(page.getByRole("heading", { name: "Willkommen daheim!" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Rezepte entdecken" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Zur Einkaufsliste" })).toBeVisible();
    await expect(page.getByText("Deine Einkaufsliste ist noch leer.")).toBeVisible();
    await expect(page.getByText("Keine anstehenden Termine.")).toBeVisible();
    const lists = page.getByRole("region", { name: "Deine Listen" });
    await expect(lists.getByRole("status")).toHaveText("Wird geladen …");
    await expect(lists.getByRole("link", { name: "Packliste" })).toHaveCount(0);

    await expect(await request.post(mock + "/__test/release-lists")).toBeOK();
    await expect(lists.getByRole("link", { name: "Packliste" })).toBeVisible();
    await expect(lists.getByRole("status")).toHaveCount(0);
    await expect(page.getByText("Deine Einkaufsliste ist noch leer.")).toBeVisible();

    await context.clearCookies();
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Der Alltag läuft. Daheim auch." })).toBeVisible();
    await expect(page.getByRole("region", { name: "Deine Listen" })).toHaveCount(0);
  } finally {
    await request.post(mock + "/__test/release-lists");
  }
});


async function chooseRecipePhoto(page: Page, color: string, width = 40) {
  const base64 = await page.evaluate(({ color, width }) => {
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = width * 3 / 4;
    const context = canvas.getContext("2d")!;
    context.fillStyle = color;
    context.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png").split(",")[1];
  }, { color, width });
  await page.getByLabel("Rezeptfoto (optional)").setInputFiles({
    name: "rezept.png", mimeType: "image/png", buffer: Buffer.from(base64, "base64"),
  });
  await expect(page.getByRole("img", { name: "Vorschau des Rezeptfotos" })).toBeVisible();
}

test("eigenes Rezeptfoto hochladen, privat halten, ersetzen und entfernen", async ({ page, playwright, baseURL }) => {
  await page.goto("/recipes/new");
  await page.getByPlaceholder("z.B. Spaghetti Carbonara").fill("Testrezept mit Foto");
  await chooseRecipePhoto(page, "green");
  await page.getByRole("button", { name: "Rezept speichern" }).tap();
  const photo = page.getByRole("img", { name: "Rezeptfoto: Testrezept mit Foto" });
  await expect(photo).toBeVisible();
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(40);
  const firstUrl = (await photo.getAttribute("src"))!;
  await page.goto("/recipes");
  const privateCard = page.locator(".recipe-card").filter({ has: page.getByRole("heading", { name: "Testrezept mit Foto" }) });
  const privateThumbnail = privateCard.locator("img");
  await expect(privateThumbnail).toBeVisible();
  const thumbnailUrl = (await privateThumbnail.getAttribute("src"))!;
  await privateThumbnail.tap();
  await expect(photo).toBeVisible();
  const guest = await playwright.request.newContext({ baseURL });
  try {
    expect((await guest.get(thumbnailUrl)).status()).toBe(404);
    const denied = await guest.get(firstUrl);
    expect(denied.status()).toBe(404);
    expect(denied.headers()["cache-control"]).toContain("no-store");
  } finally {
    await guest.dispose();
  }

  await page.getByRole("link", { name: "Bearbeiten", exact: true }).tap();
  await expect(page.getByRole("img", { name: "Vorschau des Rezeptfotos" })).toBeVisible();
  await chooseRecipePhoto(page, "blue");
  await page.getByRole("button", { name: "Änderungen speichern" }).tap();
  await expect(photo).toBeVisible();
  await expect(photo).not.toHaveAttribute("src", firstUrl);

  await page.getByRole("link", { name: "Bearbeiten", exact: true }).tap();
  await page.getByRole("button", { name: "Foto entfernen" }).tap();
  await page.getByRole("button", { name: "Änderungen speichern" }).tap();
  await expect(page.getByRole("heading", { name: "Testrezept mit Foto" })).toBeVisible();
  await expect(photo).toHaveCount(0);
});


test("Admins pflegen Fotos öffentlicher Sammlungsrezepte; Gäste können sie sehen", async ({ page, request, playwright, baseURL }) => {
  const toggle = "http://127.0.0.1:3121/__test/admin";
  await expect(await request.post(toggle, { data: { enabled: true } })).toBeOK();
  await page.goto("/admin/recipes");
  const recipe = page.locator("li").filter({ hasText: "Omeletten" });
  await recipe.getByRole("button", { name: "Bearbeiten" }).tap();
  await chooseRecipePhoto(page, "orange");
  await page.getByRole("button", { name: "Änderungen speichern" }).tap();
  await expect(page.getByRole("textbox", { name: "Titel", exact: true })).toHaveCount(0);

  const recipeUrl = "/recipes/00000000-0000-4000-8000-000000000101";
  const guest = await playwright.request.newContext({ baseURL });
  try {
    await expect(await guest.get("/api" + recipeUrl + "/photo")).toBeOK();
    await expect(await request.post(toggle, { data: { enabled: false } })).toBeOK();
    expect((await page.request.delete("/api" + recipeUrl + "/photo")).status()).toBe(404);
    await expect(await guest.get("/api" + recipeUrl + "/photo")).toBeOK();
  } finally {
    await guest.dispose();
  }

  await expect(await request.post(toggle, { data: { enabled: true } })).toBeOK();
  await recipe.getByRole("button", { name: "Bearbeiten" }).tap();
  await expect(page.getByRole("img", { name: "Vorschau des Rezeptfotos" })).toBeVisible();
  await page.getByRole("button", { name: "Foto entfernen" }).tap();
  await page.getByRole("button", { name: "Änderungen speichern" }).tap();
  await expect(page.getByRole("textbox", { name: "Titel", exact: true })).toHaveCount(0);
  await page.goto(recipeUrl);
  await expect(page.getByRole("heading", { name: "Omeletten", exact: true })).toBeVisible();
  expect((await page.request.get("/api" + recipeUrl + "/photo")).status()).toBe(404);
});

test("Desktop-Raster gibt Menü- und Rezeptkarten Platz für Text und Aktionen", async ({ browser, baseURL, request }) => {
  await expect(await request.post("http://127.0.0.1:3121/__test/dashboard-menus")).toBeOK();
  const desktop = await browser.newPage({ baseURL, isMobile: false, hasTouch: false, viewport: { width: 1024, height: 900 } });
  try {
    await desktop.context().addCookies([{ name: "sb-127-auth-token", value: mockSession(), url: baseURL! }]);
    for (const path of ["/stack", "/recipes"]) {
      await desktop.goto(path);
      const grid = desktop.locator(".recipe-overview-grid").last();
      const card = grid.locator("article").filter({ has: desktop.getByRole("heading", { name: "Zitronenkuchen" }) });
      await expect(card).toBeVisible();
      for (const [width, columns] of [[768, 1], [900, 2], [1024, 2], [1280, 3], [1536, 3]]) {
        await desktop.setViewportSize({ width, height: 900 });
        await expect.poll(() => grid.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(" ").length)).toBe(columns);
        const box = (await card.boundingBox())!;
        expect(box.width).toBeGreaterThanOrEqual(390);
        expect(await card.evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(Math.ceil(box.width));
        await expect(card.getByRole("heading", { name: "Zitronenkuchen" })).toBeVisible();
        const action = card.getByRole("button", { name: path === "/stack" ? "Zutaten einkaufen" : "+ Einplanen", exact: true });
        await expect(action).toBeVisible();
        expect(await action.evaluate(el => {
          const label = document.createRange();
          label.selectNodeContents(el);
          return label.getClientRects().length;
        })).toBe(1);
      }
    }
  } finally {
    await desktop.close();
  }
});

test("Menü- und Rezeptkarten nutzen die volle Kartenhöhe für Fotos und Platzhalter", async ({ page, context, request }) => {
  await expect(await request.post("http://127.0.0.1:3121/__test/admin", { data: { enabled: true } })).toBeOK();
  await page.goto("/admin/recipes");
  await page.locator("li").filter({ hasText: "Omeletten" }).getByRole("button", { name: "Bearbeiten" }).tap();
  await chooseRecipePhoto(page, "orange", 640);
  await page.getByRole("button", { name: "Änderungen speichern" }).tap();
  await expect(page.getByRole("textbox", { name: "Titel", exact: true })).toHaveCount(0);
  await expect(await request.post("http://127.0.0.1:3121/__test/dashboard-menus")).toBeOK();
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 840 });
    await page.goto("/");
    const menus = page.locator('section[aria-labelledby="dashboard-menu-title"]');
    const menu = menus.getByRole("link", { name: "Omeletten", exact: true });
    const thumbnail = menu.locator("img");
    await expect(thumbnail).toBeVisible();
    await expect(thumbnail).toHaveAttribute("src", /&size=icon$/);
    await expect.poll(() => thumbnail.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(48);
    const imageBox = (await thumbnail.boundingBox())!;
    const titleBox = (await menu.getByText("Omeletten", { exact: true }).boundingBox())!;
    expect(imageBox.width).toBe(24);
    expect(imageBox.x + imageBox.width).toBeLessThan(titleBox.x);
    const noPhotoMenu = menus.getByRole("link", { name: "Zitronenkuchen", exact: true });
    await expect(noPhotoMenu.locator("svg")).toBeVisible();
    await expect(noPhotoMenu.locator("img")).toHaveCount(0);
  }
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 840 });
    await page.goto("/stack");
    const withPhoto = page.locator(".menu-recipe-card").filter({ has: page.getByRole("heading", { name: "Omeletten" }) });
    const withoutPhoto = page.locator(".menu-recipe-card").filter({ has: page.getByRole("heading", { name: "Zitronenkuchen" }) });
    await expect(withPhoto.locator(".recipe-card-photo img")).toBeVisible();
    await expect.poll(() => withPhoto.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(320);
    await expect(withoutPhoto.locator(".recipe-card-photo-placeholder svg")).toBeVisible();
    for (const card of [withPhoto, withoutPhoto]) {
      const panel = (await card.locator(".recipe-card-photo").boundingBox())!;
      const body = (await card.locator(".recipe-card-body").boundingBox())!;
      const row = (await card.boundingBox())!;
      expect(panel.x + panel.width).toBeLessThanOrEqual(body.x);
      expect(panel.width).toBeCloseTo(Math.min(148, Math.max(84, (row.width - 2) * 0.34)), 0);
      expect(Math.abs(row.height - panel.height)).toBeLessThanOrEqual(2);
      expect(await card.evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(Math.ceil(row.width));
      await expect(card.getByRole("button", { name: "Zutaten einkaufen", exact: true })).toBeVisible();
    }
  }
  await context.clearCookies();

  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 840 });
    await page.goto("/recipes");
    const title = page.getByRole("heading", { name: "Omeletten" });
    const card = page.locator(".recipe-card").filter({ has: title });
    const thumb = card.locator("img");
    await expect(thumb).toBeVisible();
    await expect(thumb).toHaveAttribute("loading", "lazy");
    await expect.poll(() => thumb.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(320);
    const imageBox = (await thumb.boundingBox())!;
    const titleBox = (await title.boundingBox())!;
    expect(imageBox.x + imageBox.width).toBeLessThan(titleBox.x);
    const cardBox = (await card.boundingBox())!;
    expect(imageBox.width).toBeGreaterThan(80);
    expect(imageBox.width).toBeLessThan(cardBox.width / 2);
    expect(imageBox.x - cardBox.x).toBeLessThanOrEqual(2);
    expect(imageBox.y - cardBox.y).toBeLessThanOrEqual(2);
    expect(Math.abs(cardBox.height - imageBox.height)).toBeLessThanOrEqual(2);
    const descBox = (await card.locator(".recipe-card-link").boundingBox())!;
    expect(descBox.x).toBeGreaterThan(imageBox.x + imageBox.width);
    expect(await card.evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(Math.ceil(cardBox.width));
    const noPhoto = page.locator(".recipe-card").filter({ has: page.getByRole("heading", { name: "Zitronenkuchen" }) });
    await expect(noPhoto).toBeVisible();
    await expect(noPhoto.locator("img")).toHaveCount(0);
    const placeholder = noPhoto.locator(".recipe-card-photo-placeholder");
    await expect(placeholder.locator("svg")).toBeVisible();
    const placeholderBox = (await placeholder.boundingBox())!;
    const noPhotoBox = (await noPhoto.boundingBox())!;
    expect(placeholderBox.width).toBe(imageBox.width);
    expect(Math.abs(placeholderBox.height - noPhotoBox.height)).toBeLessThanOrEqual(2);
  }

  // Deploying the list change before the SQL migration must not break recipes.
  await expect(await request.post("http://127.0.0.1:3121/__test/photo-table-missing")).toBeOK();
  await page.goto("/recipes");
  await expect(page.getByRole("heading", { name: "Omeletten" })).toBeVisible();
  await expect(page.locator(".recipe-card img")).toHaveCount(0);
  await expect(page.locator(".recipe-card-photo-placeholder")).toHaveCount(2);
});

test("Sammelimport ergänzt nur fehlende Fotos öffentlicher Rezepte", async ({ page, request }) => {
  const existing = cases[0];
  const added = cases[1];
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto("/recipes/new");
  await page.getByPlaceholder("z.B. Spaghetti Carbonara").fill("Privates Rezept");
  await page.getByRole("button", { name: "Rezept speichern" }).tap();
  await expect(page.getByRole("heading", { name: "Privates Rezept", exact: true })).toBeVisible();
  const privateId = new URL(page.url()).pathname.split("/").at(-1)!;
  const jpeg = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 40; canvas.height = 30;
    return canvas.toDataURL("image/jpeg").split(",")[1];
  });
  const endpoint = (id: string, title: string) => `/api/recipes/${id}/photo?${new URLSearchParams({ title })}`;
  const payload = { headers: { "Content-Type": "image/jpeg" }, data: Buffer.from(jpeg, "base64") };
  expect((await page.request.post(endpoint(added.recipeId, added.title), payload)).status()).toBe(403);

  await expect(await request.post("http://127.0.0.1:3121/__test/admin", { data: { enabled: true } })).toBeOK();
  await expect(await page.request.put(endpoint(existing.recipeId, existing.title), payload)).toBeOK();
  expect((await page.request.post(endpoint(privateId, "Privates Rezept"), payload)).status()).toBe(404);
  expect((await page.request.post(endpoint(added.recipeId, "Falscher Titel"), payload)).status()).toBe(404);

  await page.goto("/recipes");
  const original = await page.getByRole("heading", { name: existing.title, exact: true })
    .locator("xpath=ancestor::article").locator("img").getAttribute("src");
  await page.goto("/admin/recipes");
  await page.getByText("Rezeptfotos gesammelt importieren", { exact: true }).tap();
  const photos = [
    { id: existing.recipeId, title: existing.title, jpeg },
    { id: added.recipeId, title: added.title, jpeg },
    { id: privateId, title: "Privates Rezept", jpeg },
  ];
  const input = page.getByLabel("Daheim-Importdatei (.json)", { exact: true });
  const selectManifest = () => input.setInputFiles({
    name: "rezeptfotos.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ version: 1, photos })),
  });
  await selectManifest();
  await page.getByRole("button", { name: "2 Bilder importieren", exact: true }).tap();
  await expect(page.getByRole("status").filter({ hasText: "1 gespeichert · 2 übersprungen · 0 fehlgeschlagen" })).toBeVisible();

  await input.setInputFiles([]);
  await selectManifest();
  await page.getByRole("button", { name: "2 Bilder importieren", exact: true }).tap();
  await expect(page.getByRole("status").filter({ hasText: "0 gespeichert · 3 übersprungen · 0 fehlgeschlagen" })).toBeVisible();
  expect((await page.request.get(endpoint(privateId, "Privates Rezept"))).status()).toBe(404);

  await page.goto("/recipes");
  const recipeImage = (title: string) => page.getByRole("heading", { name: title, exact: true }).locator("xpath=ancestor::article").locator("img");
  await expect(recipeImage(existing.title)).toHaveAttribute("src", original!);
  await expect.poll(() => recipeImage(added.title).evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(40);
});

test("Rezeptliste lädt weit entfernte Fotos erst beim Scrollen", async ({ page, request }) => {
  await page.setViewportSize({ width: 320, height: 650 });
  await expect(await request.post("http://127.0.0.1:3121/__test/admin", { data: { enabled: true } })).toBeOK();
  await expect(await request.post("http://127.0.0.1:3121/__test/extra-recipes")).toBeOK();
  await page.goto("/admin/recipes");
  await page.locator(".admin-recipe-list li").filter({ hasText: "Zitronenkuchen" }).getByRole("button", { name: "Bearbeiten" }).tap();
  await chooseRecipePhoto(page, "orange", 640);
  await page.getByRole("button", { name: "Änderungen speichern" }).tap();
  await expect(page.getByRole("textbox", { name: "Titel", exact: true })).toHaveCount(0);

  const thumbnailPath = "/api/recipes/" + cases[1].recipeId + "/photo";
  let thumbnailRequests = 0;
  page.on("request", req => {
    if (new URL(req.url()).pathname === thumbnailPath) thumbnailRequests++;
  });
  await page.goto("/recipes");
  const target = page.locator(".recipe-card").filter({ has: page.getByRole("heading", { name: "Zitronenkuchen", exact: true }) });
  await expect(target).not.toBeInViewport();
  await expect(target.locator(".recipe-card-photo-placeholder")).toHaveCount(1);
  await expect(target.locator("img")).toHaveCount(0);
  expect(thumbnailRequests).toBe(0);
  await target.scrollIntoViewIfNeeded();
  await expect.poll(() => target.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(320);
  expect(thumbnailRequests).toBe(1);
});

async function swipe(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
  beforeRelease?: () => Promise<void>,
) {
  const session = await page.context().newCDPSession(page);
  try {
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });
    for (let i = 1; i <= 6; i++) {
      const x = from.x + (to.x - from.x) * i / 6;
      const y = from.y + (to.y - from.y) * i / 6;
      await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] });
    }
    await beforeRelease?.();
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally {
    await session.detach();
  }
}

async function centerY(target: ReturnType<Page["locator"]>) {
  const box = await target.boundingBox();
  if (!box) throw new Error("Swipe target is not visible");
  return box.y + box.height / 2;
}

test("Beim Ziehen folgt die Seitenkante dem Finger, dann öffnet sich der nächste Tab", async ({ page }) => {
  await page.goto("/shopping");
  const navigation = page.getByRole("navigation", { name: "Hauptnavigation" });
  await expect(navigation.getByRole("link", { name: "Einkauf", exact: true })).toHaveAttribute("aria-current", "page");
  const preview = page.locator("[data-swipe-preview]");
  const content = page.locator(".site-swipe-content");
  const shopping = page.getByRole("heading", { name: "Einkaufsliste" });
  let y = await centerY(shopping);
  await swipe(page, { x: 310, y }, { x: 185, y }, async () => {
    await expect(page).toHaveURL(/\/shopping$/);
    await expect(preview).toHaveAttribute("data-swipe-target", "/lists");
    await expect(preview).toContainText("Listen");
    await expect(preview.locator("[data-swipe-skeleton]")).toHaveCount(3);
    await expect(preview).toHaveAttribute("inert", "");
    await expect.poll(() => content.evaluate(el => el.getBoundingClientRect().left)).toBeCloseTo(-125);
    const paneX = await preview.evaluate(el => el.getBoundingClientRect().left);
    expect(paneX).toBeCloseTo(await page.evaluate(() => document.documentElement.clientWidth) - 125);
  });
  await expect(page).toHaveURL(/\/lists$/);
  await expect(preview).toBeHidden();
  const lists = page.getByRole("heading", { name: "Listen", exact: true });
  await expect(lists).toBeVisible();
  y = await centerY(lists);
  await swipe(page, { x: 75, y }, { x: 200, y }, async () => {
    await expect(page).toHaveURL(/\/lists$/);
    await expect(preview).toHaveAttribute("data-swipe-target", "/shopping");
    await expect(preview).toContainText("Zutaten aus Rezepten oder manuell ergänzte Besorgungen.");
    await expect(preview.locator("[data-swipe-skeleton]")).toHaveCount(0);
    await expect.poll(() => content.evaluate(el => el.getBoundingClientRect().left)).toBeCloseTo(125);
  });
  await expect(page).toHaveURL(/\/shopping$/);
  await expect(page.locator(".site-content")).toHaveCSS("overflow-x", "visible");
  await navigation.getByRole("link", { name: "Menüs", exact: true }).tap();
  await expect(page).toHaveURL(/\/stack$/);
  await expect(preview).toBeHidden();
});

test("Schnelle Touch-Ereignisse werden bis zum nächsten Bild zusammengefasst", async ({ page }) => {
  await page.goto("/shopping");
  await expect(page.getByRole("link", { name: "Einkauf", exact: true })).toHaveAttribute("aria-current", "page");
  const title = page.getByRole("heading", { name: "Einkaufsliste" });
  const immediately = await title.evaluate(el => {
    const target = el;
    const content = target.closest<HTMLElement>(".site-swipe-content")!;
    const y = target.getBoundingClientRect().top + 8;
    for (const [name, x] of [["touchstart", 310], ["touchmove", 275], ["touchmove", 250], ["touchmove", 215]] as const) {
      const event = new Event(name, { bubbles: true, cancelable: true });
      Object.defineProperty(event, "touches", { value: [{ identifier: 1, clientX: x, clientY: y }] });
      target.dispatchEvent(event);
    }
    return content.style.transform;
  });
  expect(immediately).toBe("");
  const content = page.locator(".site-swipe-content");
  await expect.poll(() => content.evaluate(el => el.getBoundingClientRect().left)).toBeCloseTo(-95);
  await title.evaluate(el => el.dispatchEvent(new Event("touchcancel", { bubbles: true })));
  await expect(content).toHaveCSS("transform", "none");
  await expect(page.locator("[data-swipe-preview]")).toBeHidden();
  await expect(page).toHaveURL(/\/shopping$/);
});

test("Ein kurzer Wisch zeigt die Kante, springt aber zurück", async ({ page }) => {
  await page.goto("/shopping");
  await expect(page.getByRole("link", { name: "Einkauf", exact: true })).toHaveAttribute("aria-current", "page");
  const y = await centerY(page.getByRole("heading", { name: "Einkaufsliste" }));
  const preview = page.locator("[data-swipe-preview]");
  await swipe(page, { x: 310, y }, { x: 260, y }, async () => {
    await expect(preview).toBeVisible();
  });
  await expect(preview).toBeHidden();
  await expect(page).toHaveURL(/\/shopping$/);
  await expect(page.locator(".site-swipe-content")).toHaveCSS("transform", "none");
});

test("Bewegung reduzieren lässt den Wechsel aktiv, aber ohne visuelle Verschiebung", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/shopping");
  await expect(page.getByRole("link", { name: "Einkauf", exact: true })).toHaveAttribute("aria-current", "page");
  const y = await centerY(page.getByRole("heading", { name: "Einkaufsliste" }));
  await swipe(page, { x: 310, y }, { x: 75, y }, async () => {
    await expect(page.locator("[data-swipe-preview]")).toBeHidden();
    await expect(page.locator(".site-swipe-content")).toHaveCSS("transform", "none");
  });
  await expect(page).toHaveURL(/\/lists$/);
  await expect(page.getByRole("heading", { name: "Listen", exact: true })).toBeVisible();
});

test("Ein Wisch darf auf einem Rezeptlink beginnen; Antippen öffnet weiterhin das Rezept", async ({ page }) => {
  await page.goto("/recipes");
  const recipe = page.getByRole("link", { name: "Omeletten", exact: true });
  await expect(recipe).toBeVisible();
  await recipe.scrollIntoViewIfNeeded();
  const box = (await recipe.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await swipe(page, { x, y }, { x: Math.min(x + 145, 370), y });
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/recipes");
  await recipe.tap();
  await expect(page).toHaveURL(new RegExp("/recipes/" + cases[0].recipeId + "$"));
});

test("Ein eindeutig horizontaler Wisch öffnet den Nachbartab auch ohne Zwischenereignis", async ({ page }) => {
  await page.goto("/shopping");
  await expect(page.getByRole("link", { name: "Einkauf", exact: true })).toHaveAttribute("aria-current", "page");
  const prevented = await page.getByRole("heading", { name: "Einkaufsliste" }).evaluate(element => {
    for (const [type, x] of [["touchstart", 290], ["touchend", 150]] as const) {
      const event = new Event(type, { bubbles: true, cancelable: true });
      const finger = { identifier: 1, clientX: x, clientY: 130 };
      Object.defineProperties(event, {
        touches: { value: type === "touchstart" ? [finger] : [] },
        changedTouches: { value: [finger] },
      });
      element.dispatchEvent(event);
      if (type === "touchend") return event.defaultPrevented;
    }
  });
  expect(prevented).toBe(true);
  await expect(page).toHaveURL(/\/lists$/);
});

test("Rand, vertikale Bewegungen, Eingaben und Rezeptdetails wechseln keinen Tab", async ({ page }) => {
  await page.goto("/shopping");
  await expect(page.getByRole("link", { name: "Einkauf", exact: true })).toHaveAttribute("aria-current", "page");
  const y = await centerY(page.getByRole("heading", { name: "Einkaufsliste" }));
  await swipe(page, { x: 370, y }, { x: 125, y });
  await swipe(page, { x: 310, y }, { x: 240, y: y + 230 });
  const input = page.getByRole("combobox");
  const box = await input.boundingBox();
  if (!box) throw new Error("Shopping input is not visible");
  await swipe(page, { x: box.x + box.width - 8, y: box.y + box.height / 2 }, { x: 50, y: box.y + box.height / 2 });
  await expect(page).toHaveURL(/\/shopping$/);

  await page.goto("/recipes/" + cases[0].recipeId);
  const title = page.getByRole("heading", { name: "Omeletten", exact: true });
  await expect(title).toBeVisible();
  const titleY = await centerY(title);
  await swipe(page, { x: 310, y: titleY }, { x: 75, y: titleY });
  await expect(page).toHaveURL(new RegExp("/recipes/" + cases[0].recipeId + "$"));
});

test("Horizontales Scrollen im Wochenkalender wechselt keinen Tab", async ({ page }) => {
  await page.goto("/calendar");
  await expect(page.getByRole("link", { name: "Kalender", exact: true })).toHaveAttribute("aria-current", "page");
  const week = page.getByRole("region", { name: "Wochenkalender" });
  const box = await week.boundingBox();
  if (!box) throw new Error("Calendar grid is not visible");
  const y = box.y + 30;
  await swipe(page, { x: 310, y }, { x: 75, y });
  await expect.poll(() => week.evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
  // Rightward swipe would otherwise navigate to Listen.
  await swipe(page, { x: 75, y }, { x: 310, y });
  await expect(page).toHaveURL(/\/calendar$/);
});

test("Gäste können nur zwischen den sichtbaren Haupttabs wischen", async ({ page, context }) => {
  await context.clearCookies();
  await page.goto("/recipes");
  const recipes = page.getByRole("link", { name: "Rezepte", exact: true });
  await expect(recipes).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("link", { name: "Menüs", exact: true })).toHaveCount(0);
  const y = await centerY(page.getByRole("heading", { name: "Alle Rezepte" }));
  await swipe(page, { x: 310, y }, { x: 75, y });
  await expect(page).toHaveURL(/\/recipes$/);
  await swipe(page, { x: 75, y }, { x: 310, y });
  await expect(page).toHaveURL(/\/$/);
});
