import sharp from "sharp";
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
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

export async function PUT(request: Request, { params }: Params) {
  if (request.headers.get("content-type") !== "image/jpeg") {
    return NextResponse.json({ error: "Ein JPEG-Foto ist erforderlich." }, { status: 415 });
  }
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response(null, { status: 401 });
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
