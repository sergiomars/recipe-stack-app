import { isRecipeJpeg, RECIPE_PHOTO_MAX_BYTES } from "./recipe-photo";

export const PHOTO_IMPORT_MAX_FILES = 100;
export const PHOTO_IMPORT_MAX_BYTES = 8 * 1024 * 1024;
export const PHOTO_IMPORT_MAX_TITLE = 300;
export const isRecipePhotoId = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);

export type PhotoImportEntry = { id: string; title: string; jpeg: Uint8Array<ArrayBuffer> };

export function parsePhotoImport(source: string): PhotoImportEntry[] {
  const manifest = JSON.parse(source);
  if (manifest?.version !== 1 || !Array.isArray(manifest.photos) ||
      !manifest.photos.length || manifest.photos.length > PHOTO_IMPORT_MAX_FILES) {
    throw new Error("Die Importdatei muss 1 bis 100 Rezeptfotos im Daheim-Format enthalten.");
  }

  const ids = new Set<string>();
  return manifest.photos.map((entry: { id?: unknown; title?: unknown; jpeg?: unknown } | null, i: number) => {
    const invalid = new Error(`Foto ${i + 1} ist ungültig oder doppelt vorhanden.`);
    if (!entry || !isRecipePhotoId(entry.id) || typeof entry.title !== "string" ||
        !entry.title.trim() || entry.title.length > PHOTO_IMPORT_MAX_TITLE || typeof entry.jpeg !== "string" ||
        entry.jpeg.length > 4 * Math.ceil(RECIPE_PHOTO_MAX_BYTES / 3) ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(entry.jpeg)) throw invalid;

    const id = entry.id.toLowerCase();
    if (ids.has(id)) throw invalid;
    ids.add(id);

    let jpeg: Uint8Array<ArrayBuffer>;
    try { jpeg = Uint8Array.from(atob(entry.jpeg), byte => byte.charCodeAt(0)); }
    catch { throw invalid; }
    if (!isRecipeJpeg(jpeg)) throw invalid;
    return { id, title: entry.title, jpeg };
  });
}
