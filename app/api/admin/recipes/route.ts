import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-api";

export async function GET() {
  const { context, response } = await requireAdminApi();
  if (!context) return response;
  const { data, error } = await context.service
    .from("recipes")
    .select("id,title,created_by,created_by_name,is_published,categories:recipe_category_links(category:recipe_categories(id,name,kind))")
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ recipes: data });
}
