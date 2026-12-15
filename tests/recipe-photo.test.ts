import assert from "node:assert/strict";
import test from "node:test";
import { isRecipeJpeg, recipePhotoSize, RECIPE_PHOTO_MAX_BYTES } from "../lib/recipe-photo";

test("scales recipe photos proportionally and leaves small photos untouched", () => {
  assert.deepEqual(recipePhotoSize(4000, 3000), { width: 1200, height: 900 });
  assert.deepEqual(recipePhotoSize(3000, 4000), { width: 900, height: 1200 });
  assert.deepEqual(recipePhotoSize(40, 30), { width: 40, height: 30 });
});

test("checks the JPEG markers and enforces the upload byte cap", () => {
  assert.equal(isRecipeJpeg(Uint8Array.of(255, 216, 255, 12, 255, 217)), true);
  assert.equal(isRecipeJpeg(Uint8Array.of(137, 80, 78, 71, 255, 217)), false);
  assert.equal(isRecipeJpeg(Uint8Array.of(255, 216, 255, 12, 0, 0)), false);
  const tooBig = new Uint8Array(RECIPE_PHOTO_MAX_BYTES + 1);
  tooBig.set([255, 216, 255]);
  tooBig.set([255, 217], tooBig.length - 2);
  assert.equal(isRecipeJpeg(tooBig), false);
});
