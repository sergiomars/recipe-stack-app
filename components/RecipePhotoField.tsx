"use client";

import { useEffect, useId, useState } from "react";
import { isRecipeJpeg, recipePhotoSize, RECIPE_PHOTO_MAX_INPUT } from "@/lib/recipe-photo";

async function preparePhoto(file: File) {
  if (file.size > RECIPE_PHOTO_MAX_INPUT) throw new Error("Das Foto darf höchstens 20 MB gross sein.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const { width, height } = recipePhotoSize(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("Foto konnte nicht verarbeitet werden.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    for (const quality of [0.82, 0.68, 0.5, 0.32]) {
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob && isRecipeJpeg(new Uint8Array(await blob.arrayBuffer()))) return blob;
    }
    throw new Error("Das Foto ist zu gross. Wähle ein kleineres Foto.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function RecipePhotoField({ existing, photo, onChange, onProcessing, disabled }: {
  existing?: string;
  photo: Blob | null | undefined;
  onChange: (photo: Blob | null | undefined) => void;
  onProcessing: (processing: boolean) => void;
  disabled: boolean;
}) {
  const id = useId();
  const [preview, setPreview] = useState<string>();
  const [error, setError] = useState("");
  const [processing, setProcessing] = useState(false);
  useEffect(() => {
    if (!photo) { setPreview(undefined); return; }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const visible = photo === undefined ? existing : photo ? preview : undefined;
  return <div className="recipe-photo-field">
    <label htmlFor={id}>Rezeptfoto (optional)</label>
    {visible && <img className="recipe-photo-preview" src={visible} alt="Vorschau des Rezeptfotos" />}
    <input id={id} type="file" accept="image/*" disabled={disabled || processing} aria-describedby={id + "-help"}
      onChange={async event => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (!file) return;
        setProcessing(true); onProcessing(true); setError("");
        try {
          onChange(await preparePhoto(file));
        } catch (cause) {
          setError(cause instanceof Error && cause.message.startsWith("Das Foto")
            ? cause.message : "Dieses Bild konnte nicht geöffnet werden. Versuche es mit JPG oder PNG.");
        } finally {
          setProcessing(false); onProcessing(false);
        }
      }} />
    <p id={id + "-help"} className="muted">Ein Foto, maximal 20 MB. Es wird vor dem Speichern verkleinert.</p>
    {processing && <p role="status">Foto wird vorbereitet …</p>}
    {error && <p role="alert">{error}</p>}
    {(photo || existing && photo !== null) && <button type="button" className="btn secondary" disabled={disabled || processing}
      onClick={() => { onChange(existing ? null : undefined); setError(""); }}>Foto entfernen</button>}
    {existing && photo !== undefined && <button type="button" className="btn secondary" disabled={disabled || processing}
      onClick={() => { onChange(undefined); setError(""); }}>Ursprüngliches Foto behalten</button>}
  </div>;
}
