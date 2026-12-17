"use client";

import { useRef, useState } from "react";
import { parsePhotoImport, PHOTO_IMPORT_MAX_BYTES, type PhotoImportEntry } from "@/lib/recipe-photo-import";

type Recipe = { id: string; title: string; is_published: boolean };
type Result = "Gespeichert" | "Bild bereits vorhanden" | "Rezept nicht mehr öffentlich oder geändert" | "Fehlgeschlagen";

export default function AdminRecipePhotoImport({ recipes, disabled }: { recipes: Recipe[]; disabled: boolean }) {
  const [entries, setEntries] = useState<PhotoImportEntry[]>([]);
  const [results, setResults] = useState<Record<string, Result>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const run = useRef(false);
  const fileSelection = useRef(0);
  const eligible = entries.filter(entry =>
    recipes.some(recipe => recipe.is_published && recipe.id === entry.id && recipe.title === entry.title));
  const eligibleIds = new Set(eligible.map(entry => entry.id));
  const pending = eligible.filter(entry => results[entry.id] !== "Gespeichert" && results[entry.id] !== "Bild bereits vorhanden");
  const completed = Object.values(results);
  const imported = completed.filter(result => result === "Gespeichert").length;
  const skipped = completed.filter(result => result === "Bild bereits vorhanden" || result === "Rezept nicht mehr öffentlich oder geändert").length + entries.length - eligible.length;
  const failed = completed.filter(result => result === "Fehlgeschlagen").length;

  async function choose(file?: File) {
    const selection = ++fileSelection.current;
    setEntries([]);
    setResults({});
    setError("");
    if (!file) return;
    try {
      if (file.size > PHOTO_IMPORT_MAX_BYTES) throw new Error("Die Importdatei darf höchstens 8 MB gross sein.");
      const parsed = parsePhotoImport(await file.text());
      if (selection === fileSelection.current) setEntries(parsed);
    } catch (error) {
      if (selection === fileSelection.current) setError(error instanceof SyntaxError ? "Ungültige JSON-Importdatei." :
        error instanceof Error ? error.message : "Die Importdatei konnte nicht gelesen werden.");
    }
  }

  async function importPhotos() {
    if (run.current || disabled || !pending.length) return;
    run.current = true;
    setBusy(true);
    setError("");
    try {
      for (const { id, title, jpeg } of pending) {
        const query = new URLSearchParams({ title });
        const response = await fetch(`/api/recipes/${id}/photo?${query}`, {
          method: "POST", headers: { "Content-Type": "image/jpeg" }, body: jpeg,
          signal: AbortSignal.timeout(25_000),
        }).catch(() => null);
        if (response?.status === 401 || response?.status === 403) {
          setError("Der Import wurde gestoppt. Prüfe deine Anmeldung und Admin-Berechtigung.");
          break;
        }
        const result: Result = response?.status === 201 ? "Gespeichert"
          : response?.status === 409 ? "Bild bereits vorhanden"
          : response?.status === 404 ? "Rezept nicht mehr öffentlich oder geändert" : "Fehlgeschlagen";
        setResults(previous => ({ ...previous, [id]: result }));
      }
    } finally {
      run.current = false;
      setBusy(false);
    }
  }

  return <details className="card admin-management-card">
    <summary><strong>Rezeptfotos gesammelt importieren</strong></summary>
    <div className="form">
      <p className="muted">Nur fehlende Bilder öffentlicher Rezepte werden ergänzt. Vorhandene Bilder und private Rezepte bleiben unverändert.</p>
      <label htmlFor="recipe-photo-import">Daheim-Importdatei (.json)</label>
      <input id="recipe-photo-import" type="file" accept=".json,application/json" disabled={busy || disabled}
        onChange={event => { void choose(event.target.files?.[0]); }} />
      {error && <p role="alert">{error}</p>}
      {entries.length > 0 && <>
        <p role="status">{imported} gespeichert · {skipped} übersprungen · {failed} fehlgeschlagen</p>
        <details>
          <summary>Zuordnung ansehen ({entries.length} Bilder)</summary>
          <ul className="list">{entries.map(({ id, title }) => <li key={id}>
            <span>{title}</span><span>{results[id] ?? (eligibleIds.has(id) ? "Bereit" : "Kein passendes öffentliches Rezept")}</span>
          </li>)}</ul>
        </details>
        <div className="row"><button className="btn" type="button" disabled={busy || disabled || !pending.length} onClick={importPhotos}>
          {busy ? "Import läuft…" : `${pending.length} ${pending.length === 1 ? "Bild" : "Bilder"} importieren`}
        </button></div>
      </>}
    </div>
  </details>;
}
