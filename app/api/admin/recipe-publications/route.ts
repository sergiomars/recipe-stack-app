import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdminApi } from "@/lib/admin-api";

export async function GET() {
  const { context, response } = await requireAdminApi();
  if (!context) return response;
  const { data, error } = await context.service.from("recipes")
    .select("id,title,created_at,created_by,created_by_name,is_published")
    .not("created_by", "is", null)
    .order("title");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ recipes: data ?? [] });
}

export async function PATCH(request: NextRequest) {
  const { context, response } = await requireAdminApi();
  if (!context) return response;
  const id = new URL(request.url).searchParams.get("id");
  const body = await request.json().catch(() => null);
  if (!id || typeof body?.isPublished !== "boolean") return NextResponse.json({ error: "Rezept oder Freigabestatus fehlt." }, { status: 400 });
  const { data, error } = await context.service.from("recipes")
    .update({ is_published: body.isPublished })
    .eq("id", id)
    .not("created_by", "is", null)
    .select("id,is_published")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (!data) return NextResponse.json({ error: "Nutzerrezept nicht gefunden." }, { status: 404 });
  revalidatePath("/recipes");
  revalidatePath(`/recipes/${id}`);
  revalidatePath("/stack");
  revalidatePath("/calendar");
  return NextResponse.json({ recipe: data });
}
