import { redirect, notFound } from "next/navigation";
import AdminRecipeEditor from "@/components/AdminRecipeEditor";
import { getAdminContext } from "@/lib/admin-auth";
import { compareAlphabetically } from "@/lib/alphabetical";
import type { AdminRecipe, AdminRecipeCategory } from "@/lib/admin-recipe-editor";

export default async function AdminEditRecipePage({ params }: { params: Promise<{ id: string }> }) {
  const { user, isAdmin, service } = await getAdminContext();
  if (!user) redirect("/admin/login");
  if (!isAdmin) redirect("/admin/login?error=not-admin");

  const { id } = await params;
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) notFound();

  const [recipe, categories] = await Promise.all([
    service.from("recipes")
      .select("id,title,description,created_by,created_by_name,is_published,ingredients:recipe_ingredients(id,name,amount,unit),steps:recipe_steps(id,step_number,description),categories:recipe_category_links(category:recipe_categories(id,name,kind))")
      .eq("id", id).maybeSingle<AdminRecipe>(),
    service.from("recipe_categories").select("id,name,kind"),
  ]);
  if (recipe.error || categories.error) throw new Error("Rezept konnte nicht geladen werden.");
  if (!recipe.data) notFound();
  const sortedCategories = (categories.data as AdminRecipeCategory[]).sort((a, b) => compareAlphabetically(a.name, b.name));
  return <AdminRecipeEditor key={id} recipe={recipe.data} categories={sortedCategories} adminEmail={user.email ?? "Admin"} />;
}
