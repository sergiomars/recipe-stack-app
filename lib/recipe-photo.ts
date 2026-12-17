export const RECIPE_PHOTO_MAX_BYTES = 450_000;
export const RECIPE_PHOTO_MAX_EDGE = 1200;
export const RECIPE_PHOTO_MAX_INPUT = 20 * 1024 * 1024;

export function recipePhotoSize(width: number, height: number) {
  const scale = Math.min(1, RECIPE_PHOTO_MAX_EDGE / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function isRecipeJpeg(bytes: Uint8Array) {
  return bytes.length >= 5 && bytes.length <= RECIPE_PHOTO_MAX_BYTES &&
    bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff &&
    bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9;
}

export function recipePhotoUrl(id: string, revision: string, size?: "thumbnail" | "icon") {
  return `/api/recipes/${encodeURIComponent(id)}/photo?v=${encodeURIComponent(revision)}${size ? "&size=" + size : ""}`;
}

export async function storeRecipePhoto(id: string, photo: Blob | null | undefined) {
  if (photo === undefined) return;
  const response = await fetch(`/api/recipes/${encodeURIComponent(id)}/photo`, photo
    ? { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body: photo }
    : { method: "DELETE" });
  if (!response.ok) throw new Error("Das Rezeptfoto konnte nicht gespeichert werden.");
}
