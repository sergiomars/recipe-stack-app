import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { compareAlphabetically } from "@/lib/alphabetical";
import HiddenRecipesList, { type HiddenRecipe } from "@/components/HiddenRecipesList";

export const dynamic = "force-dynamic";

export default async function HiddenRecipesPage() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: hidden, error } = await supabase.from("recipe_hidden_by_users").select("recipe_id");
  const ids = (hidden ?? []).map(item => item.recipe_id);
  const { data: recipes, error: recipesError } = ids.length
    ? await supabase.from("recipes").select("id,title,description").in("id", ids)
    : { data: [], error: null };
  const sorted = [...(recipes ?? [])].sort((a, b) => compareAlphabetically(a.title, b.title)) as HiddenRecipe[];

  return <main className="container hidden-recipes-page">
    <Link href="/recipes" className="custom-list-back">← Zur Rezeptübersicht</Link>
    <header className="custom-lists-heading"><span className="eyebrow"><span className="eyebrow-dot"/> DEINE REZEPTSAMMLUNG</span><h1>Ausgeblendete Rezepte</h1><p className="muted">Diese Rezepte sind nur aus deiner Übersicht ausgeblendet. Du kannst sie jederzeit wieder einblenden.</p></header>
    {(error || recipesError) && <div className="card" role="alert">Ausgeblendete Rezepte konnten nicht geladen werden: {(error ?? recipesError)?.message}</div>}
    <section className="card hidden-recipes-card"><HiddenRecipesList initialRecipes={sorted} /></section>
  </main>;
}
