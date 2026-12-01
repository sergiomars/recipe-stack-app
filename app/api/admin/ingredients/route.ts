import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-api";

const categories = new Set(["dairy", "meat", "bakery", "produce", "other"]);
function cleanName(value: unknown) { return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : ""; }
function keyFor(name: string) { return name.toLocaleLowerCase("de-CH").normalize("NFC"); }

export async function GET() {
  const { context, response } = await requireAdminApi();
  if (!context) return response;
  const { data, error } = await context.service.from("shopping_ingredient_categories").select("ingredient_key,ingredient_name,category").order("ingredient_name");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ingredients: data ?? [] });
}

export async function POST(request: NextRequest) {
  const { context, response } = await requireAdminApi();
  if (!context) return response;
  const body = await request.json().catch(() => null);
  const name = cleanName(body?.name);
  const category = typeof body?.category === "string" ? body.category : "";
  if (!name || name.length > 120 || !categories.has(category)) return NextResponse.json({ error: "Bitte einen gültigen Namen und eine Kategorie angeben." }, { status: 400 });
  const { data, error } = await context.service.from("shopping_ingredient_categories").insert({ ingredient_key: keyFor(name), ingredient_name: name, category }).select("ingredient_key,ingredient_name,category").single();
  if (error) return NextResponse.json({ error: error.code === "23505" ? "Diese Zutat ist bereits im Grundset." : error.message }, { status: 400 });
  return NextResponse.json({ ingredient: data });
}

export async function PATCH(request: NextRequest) {
  const { context, response } = await requireAdminApi();
  if (!context) return response;
  const oldKey = new URL(request.url).searchParams.get("key");
  const body = await request.json().catch(() => null);
  const name = cleanName(body?.name);
  const category = typeof body?.category === "string" ? body.category : "";
  if (!oldKey || !name || name.length > 120 || !categories.has(category)) return NextResponse.json({ error: "Bitte einen gültigen Namen und eine Kategorie angeben." }, { status: 400 });
  const newKey = keyFor(name);
  const { data: duplicate } = await context.service.from("shopping_ingredient_categories").select("ingredient_key").eq("ingredient_key", newKey).maybeSingle();
  if (duplicate && newKey !== oldKey) return NextResponse.json({ error: "Diese Zutat ist bereits im Grundset." }, { status: 409 });
  const { error } = await context.service.rpc("admin_update_shopping_ingredient", { p_old_key: oldKey, p_new_key: newKey, p_ingredient_name: name, p_category: category });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  const { data, error: readError } = await context.service.from("shopping_ingredient_categories").select("ingredient_key,ingredient_name,category").eq("ingredient_key", newKey).maybeSingle();
  if (readError) return NextResponse.json({ error: readError.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Zutat nicht gefunden." }, { status: 404 });
  return NextResponse.json({ ingredient: data });
}

export async function DELETE(request: NextRequest) {
  const { context, response } = await requireAdminApi();
  if (!context) return response;
  const key = new URL(request.url).searchParams.get("key");
  if (!key) return NextResponse.json({ error: "Zutatenschlüssel fehlt." }, { status: 400 });
  const { error } = await context.service.from("shopping_ingredient_categories").delete().eq("ingredient_key", key);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ message: "Zutat aus dem Grundset entfernt." });
}
