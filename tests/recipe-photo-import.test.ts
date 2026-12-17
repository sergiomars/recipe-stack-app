import assert from "node:assert/strict";
import test from "node:test";
import { parsePhotoImport } from "../lib/recipe-photo-import";

const entry = { id: "00000000-0000-4000-8000-000000000101", title: "Crêpes d’été", jpeg: "/9j/QUJD/9k=" };
const parse = (photos: unknown[]) => parsePhotoImport(JSON.stringify({ version: 1, photos }));

test("Fotoimport liest ID, Rezeptname und JPEG aus der Importdatei", () => {
  const [photo] = parse([entry]);
  assert.equal(photo.id, entry.id);
  assert.equal(photo.title, entry.title);
  assert.deepEqual(photo.jpeg, Uint8Array.from(Buffer.from(entry.jpeg, "base64")));
});

test("Fotoimport lehnt Duplikate, ungültige Fotos und zu viele Einträge vor dem Import ab", () => {
  assert.throws(() => parse([entry, entry]), /doppelt/);
  assert.throws(() => parse([entry, { ...entry, id: "unbekannt" }]), /ungültig/);
  assert.throws(() => parse([{ ...entry, jpeg: "AAAAAAA=" }]), /ungültig/);
  assert.throws(() => parse([null]), /ungültig/);
  assert.throws(() => parse(Array(101).fill(entry)), /1 bis 100/);
  assert.throws(() => parsePhotoImport(JSON.stringify({ version: 2, photos: [entry] })), /Daheim-Format/);
});
