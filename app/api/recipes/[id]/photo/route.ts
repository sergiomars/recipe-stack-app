import sharp from "sharp";
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { requireAdminApi } from "@/lib/admin-api";
import { isRecipePhotoId, PHOTO_IMPORT_MAX_TITLE } from "@/lib/recipe-photo-import";
import { isRecipeJpeg, RECIPE_PHOTO_MAX_BYTES } from "@/lib/recipe-photo";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("recipe_photos").select("jpeg").eq("recipe_id", id).maybeSingle();
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (typeof data?.jpeg !== "string" || !/^\\x[0-9a-f]+$/i.test(data.jpeg)) {
    return new Response(null, { status: 404, headers });
  }
  const image = Uint8Array.from(Buffer.from(data.jpeg.slice(2), "hex"));
  if (!isRecipeJpeg(image)) return new Response(null, { status: 404, headers });
  const imageHeaders = { ...headers, "Content-Type": "image/jpeg" };
  const size = new URL(request.url).searchParams.get("size");
  if (size === "thumbnail" || size === "icon") {
    try {
      const source = sharp(image, { limitInputPixels: 16_000_000 });
      const thumbnail = await (size === "icon"
        ? source.resize(48, 48, { fit: "cover" })
        : source.resize(320, 420, { fit: "inside", withoutEnlargement: true }))
        .jpeg({ quality: 72 })
        .toBuffer();
      return new Response(Uint8Array.from(thumbnail), { headers: imageHeaders });
    } catch {
      return new Response(null, { status: 404, headers });
    }
  }
  return new Response(image, { headers: imageHeaders });
}

async function readJpeg(request: Request): Promise<Uint8Array | Response> {
  if (request.headers.get("content-type") !== "image/jpeg") {
    return NextResponse.json({ error: "Ein JPEG-Foto ist erforderlich." }, { status: 415 });
  }
  if (Number(request.headers.get("content-length")) > RECIPE_PHOTO_MAX_BYTES) {
    return new Response(null, { status: 413 });
  }
  // Enforce the limit even when a request has no Content-Length.
  const reader = request.body?.getReader();
  if (!reader) return new Response(null, { status: 400 });
  const bytes = new Uint8Array(RECIPE_PHOTO_MAX_BYTES);
  let length = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if (length + value.length > bytes.length) {
      await reader.cancel();
      return new Response(null, { status: 413 });
    }
    bytes.set(value, length);
    length += value.length;
  }
  const jpeg = bytes.subarray(0, length);
  if (!isRecipeJpeg(jpeg)) return new Response(null, { status: 400 });
  return jpeg;
}

export async function POST(request: Request, { params }: Params) {
  const { context, response } = await requireAdminApi();
  if (!context) return response;
  const { id } = await params;
  const query = new URL(request.url).searchParams;
  const title = query.get("title");
  const scope = query.get("scope") ?? "public";
  if (scope !== "public" && scope !== "own-private") return new Response(null, { status: 400 });
  if (!isRecipePhotoId(id) || !title?.trim() || title.length > PHOTO_IMPORT_MAX_TITLE) {
    return new Response(null, { status: 400 });
  }
  const supabase = await createSupabaseServerClient();
  let match = supabase.from("recipes").select("id")
    .eq("id", id).eq("title", title).eq("is_published", scope === "public");
  if (scope === "own-private") {
    if (!context.user) return new Response(null, { status: 401 });
    match = match.eq("created_by", context.user.id);
  }
  const { data: recipe, error: lookupError } = await match.maybeSingle();
  if (lookupError) return new Response(null, { status: 500 });
  if (!recipe) return new Response(null, { status: 404 });

  const jpeg = await readJpeg(request);
  if (jpeg instanceof Response) return jpeg;
  // Decode before storing and remove embedded metadata. Never update an existing row.
  let cleaned: Buffer;
  try {
    cleaned = await sharp(jpeg, { limitInputPixels: 16_000_000 }).autoOrient()
      .resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 82 }).toBuffer();
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!isRecipeJpeg(cleaned)) return new Response(null, { status: 413 });
  const { error } = await supabase.from("recipe_photos")
    .insert({ recipe_id: id, jpeg: `\\x${cleaned.toString("hex")}`, revision: crypto.randomUUID() });
  if (error) {
    return new Response(null, { status: error.code === "23505" ? 409 : error.code === "42501" ? 403 : 500 });
  }
  return new Response(null, { status: 201 });
}

export async function PUT(request: Request, { params }: Params) {
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response(null, { status: 401 });
  const jpeg = await readJpeg(request);
  if (jpeg instanceof Response) return jpeg;
  const { error } = await supabase.from("recipe_photos")
    .upsert({ recipe_id: id, jpeg: `\\x${Buffer.from(jpeg).toString("hex")}`, revision: crypto.randomUUID() });
  if (error) return new Response(null, { status: error.code === "42501" ? 403 : 500 });
  return new Response(null, { status: 204 });
}

export async function DELETE(_request: Request, { params }: Params) {
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response(null, { status: 401 });
  const { data, error } = await supabase.from("recipe_photos").delete().eq("recipe_id", id).select("recipe_id").maybeSingle();
  if (error) return new Response(null, { status: error.code === "42501" ? 403 : 500 });
  return new Response(null, { status: data ? 204 : 404 });
}
