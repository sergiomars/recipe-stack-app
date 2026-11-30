import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdminApi } from "@/lib/admin-api";

export async function GET(request: NextRequest) {
  const { context, response } = await requireAdminApi();
  if (!context) return response;
  const { data, error } = await context.service.from("recipe_categories").select("id,name,kind").order("name");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const kind = new URL(request.url).searchParams.get("kind");
  return NextResponse.json({ categories: kind ? data.filter(item => item.kind === kind) : data });
}

export async function POST(request: NextRequest) {
  const { context, response } = await requireAdminApi();
  if (!context) return response;
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const kind = body?.kind === "type" ? "type" : body?.kind === "origin" ? "origin" : null;
  if (!kind) return NextResponse.json({ error: "Rezeptart oder Herkunft fehlt." }, { status: 400 });
  if (!name || name.length > 50) return NextResponse.json({ error: "Der Name muss 1 bis 50 Zeichen lang sein." }, { status: 400 });
  const { data, error } = await context.service.from("recipe_categories").insert({ name, kind }).select("id,name,kind").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ category: data });
}

export async function DELETE(request: NextRequest) {
  const { context, response } = await requireAdminApi();
  if (!context) return response;
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID fehlt." }, { status: 400 });
  const { error } = await context.service.from("recipe_categories").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  revalidatePath("/recipes");
  revalidatePath("/stack");
  return NextResponse.json({ message: "Eintrag gelöscht." });
}
