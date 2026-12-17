# Daheim

Eine kleine Next.js + Supabase App mit:
- Rezepten
- Einkaufsliste (aus Rezepten oder manuell)
- geplante Menüs statt Wochenplan
- persönliche Rezeptfavoriten

## Lokal

1. `npm install`
2. `.env.local.example` nach `.env.local` kopieren
3. Supabase URL + Anon Key eintragen
4. `supabase/schema.sql` im Supabase SQL Editor ausführen
5. `supabase/user-data-auth.sql` und `supabase/recipe-favorites.sql` ausführen
6. `supabase/shopping-ingredient-history.sql` für häufige Zutaten im Einkaufs-Autofill ausführen.
7. `npm run dev`

## Tests

Mit Node.js 24.24.0 (wie in GitHub Actions) nach `npm ci`:

- `npm test` führt die Tests aus.
- `npm run test:coverage` zeigt die Abdeckung für den gesamten Ordner `lib/`,
  inklusive bisher ungetesteter Dateien. Seiten und UI-Komponenten sind nicht
  Teil dieser Messung.

Die Tests verwenden keine Supabase-Zugangsdaten. Die Einkaufstests verwenden
einen lokalen HTTP-Testserver.

Für den mobilen Browsertest zuerst `npx playwright install --only-shell chromium` ausführen,
danach `npm run test:e2e`. Playwright startet einen Produktionsbuild von Next.js
und einen lokalen Supabase-Nachbau. Die Tests importieren Eier und Zucker über
die Rezeptseite, ändern die Mengen mit Plus/Minus und prüfen die Anzeige nach
dem Neuladen. Es werden keine Produktionsdaten verwendet.

Der GitHub-Pflichtcheck **Daheim unit tests** führt beide Test-Suiten bei Pull
Requests nach `master` und bei Pushes auf `master` aus, getrennt vom Vercel-Build.
Der Check behält seinen Namen, damit die bestehende Branch-Regel weiter greift.

## Deployment

GitHub Repository erstellen, pushen und in Vercel importieren. Danach die beiden
Supabase Environment Variables in Vercel hinterlegen.

Für das Einkaufs-Autofill `supabase/shopping-ingredient-history.sql` vor dem
Deployment im Supabase SQL Editor ausführen. Gezählt werden neue erfolgreiche
Hinzufügungen (auch aus Menüs oder Lieblingszutaten); bestehende Listeneinträge
werden nicht nachträglich gezählt. Ohne Migration bleiben die bisherigen
Vorschläge verfügbar.

## Administration

1. Sicherstellen, dass `supabase/schema.sql` und `supabase/user-data-auth.sql` bereits ausgeführt wurden.
2. `supabase/admin-auth.sql` im Supabase SQL Editor ausführen.
3. `supabase/recipe-categories.sql` ausführen, um den Kategorienkatalog anzulegen und vorhandene Kategorien zu übernehmen.
4. Ein normales Konto über `/login` erstellen.
5. Die auskommentierte `insert`-Anweisung am Ende des SQL-Skripts mit der Admin-E-Mail anpassen und ausführen.
6. `SUPABASE_SERVICE_ROLE_KEY` als geheime Umgebungsvariable lokal und in Vercel setzen. Niemals mit `NEXT_PUBLIC_` veröffentlichen.
7. Über `/admin/login` anmelden. Dort lassen sich Nutzer einladen, sperren, entsperren und löschen sowie Kategorien und Rezepte verwalten.

## Rezepte importieren

Führe nach `supabase/recipe-categories.sql` die Datei `supabase/import-recipes.sql` im Supabase SQL Editor aus. Sie importiert 50 europäische und Schweizer Rezepte, ordnet Zutaten, Schritte und Kategorien zu und überspringt Titel, die bereits existieren.

## Hinweis

Das mitgelieferte Schema ist bewusst ein schneller Prototyp und erlaubt öffentlichen
Zugriff. Für eine private App sollten `user_id`-Spalten und echte RLS-Policies
ergänzt werden.

### Rezeptfotos gesammelt importieren

Im Adminbereich unter **Rezepte verwalten → Rezeptfotos gesammelt importieren** lässt sich eine
UTF-8-JSON-Datei mit Version 1 einlesen:

```json
{"version":1,"photos":[{"id":"55739b5b-14d1-4160-ac42-960dd128ed38","title":"Älplermagronen","jpeg":"<JPEG in Base64>"}]}
```

Die Vorschau gleicht Rezept-ID und Titel ab. Nach Bestätigung werden nur fehlende Fotos
passender öffentlicher Rezepte einzeln gespeichert. Bestehende Bilder werden nicht
überschrieben. Ein erneuter Import derselben Datei ist möglich. Limits: 100 Fotos,
8 MiB pro Datei und 450 KB pro JPEG. Die vorhandene Rezeptfoto-Migration genügt. Für eigene private Rezepte gibt es im
Adminbereich eine separate Auswahl. Diese prüft zusätzlich die Eigentümerschaft;
private Rezepte anderer Konten sind auch für Admins ausgeschlossen.
