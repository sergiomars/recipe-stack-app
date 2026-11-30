import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getAdminContext } from "@/lib/admin-auth";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: Params) {
  const context = await getAdminContext();
  if (!context.user) return NextResponse.json({ error: "Anmeldung erforderlich." }, { status: 401 });

  const { id } = await params;
  const { data: recipe, error: recipeError } = await context.service.from("recipes").select("created_by").eq("id", id).maybeSingle();
  if (recipeError) return NextResponse.json({ error: recipeError.message }, { status: 500 });
  if (!recipe) return NextResponse.json({ error: "Rezept nicht gefunden." }, { status: 404 });
  if (!context.isAdmin && recipe.created_by !== context.user.id) {
    return NextResponse.json({ error: "Du kannst nur eigene Rezepte bearbeiten." }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const description = typeof body?.description === "string" ? body.description.trim() : "";
  const categoryIds = Array.isArray(body?.categoryIds)
    ? [...new Set(body.categoryIds.filter((value: unknown) => typeof value === "string"))] as string[]
    : null;
  if (!title || !Array.isArray(body?.ingredients) || !Array.isArray(body?.steps) || !categoryIds || categoryIds.length > 2) {
    return NextResponse.json({ error: "Titel, Zutaten, Zubereitung sowie höchstens eine Rezeptart und eine Herkunft sind erforderlich." }, { status: 400 });
  }
  const ingredients = body.ingredients
    .filter((item: unknown) => item && typeof item === "object" && typeof (item as { name?: unknown }).name === "string" && (item as { name: string }).name.trim())
    .map((item: { name: string; amount?: string; unit?: string }) => ({
      name: item.name.trim(), amount: item.amount?.trim() || "", unit: item.unit?.trim() || "",
    }));
  const steps = body.steps.filter((step: unknown) => typeof step === "string" && step.trim()).map((step: string) => step.trim());

  const { error } = await context.service.rpc("admin_update_recipe", {
    p_recipe_id: id,
    p_title: title,
    p_description: description || null,
    p_ingredients: ingredients,
    p_steps: steps,
    p_category_ids: categoryIds,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  revalidatePath("/recipes");
  revalidatePath(`/recipes/${id}`);
  return NextResponse.json({ message: "Rezept gespeichert." });
}
