import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { relationArray } from "@/lib/relations";
import FavoriteButton from "@/components/FavoriteButton";
import AddToStack from "@/components/AddToStack";
import { compareAlphabetically } from "@/lib/alphabetical";
import RecipesToolbar from "@/components/RecipesToolbar";

export const dynamic = "force-dynamic";

function RecipeCard({ recipe, favorite, canFavorite, isOwner }: { recipe: any; favorite: boolean; canFavorite: boolean; isOwner: boolean }) {
  const creatorLabel = recipe.created_by ? isOwner ? "Von dir erstellt" : recipe.created_by_name ? `Erstellt von ${recipe.created_by_name}` : "Community-Rezept" : null;
  return <article className="card recipe-card">
    <div className="recipe-card-top">
      <div>{creatorLabel && <span className="badge recipe-author-badge">{creatorLabel}</span>}{recipe.categories?.flatMap((link: any) => relationArray(link.category)).sort((a: any, b: any) => compareAlphabetically(a.name, b.name)).map((category: any, categoryIndex: number) => <span className="badge" key={`${recipe.id}-${categoryIndex}`}>{category.name}</span>)}</div>
      {canFavorite && <FavoriteButton recipeId={recipe.id} initialFavorite={favorite} />}
    </div>
    <Link href={`/recipes/${recipe.id}`} className="recipe-card-link">
      <h3>{recipe.title}</h3>
      <p className="muted">{recipe.description || "Keine Beschreibung."}</p>
    </Link>
    <div className="recipe-card-actions"><AddToStack recipeId={recipe.id} />{isOwner && <Link className="btn secondary" href={`/recipes/${recipe.id}/edit`}>Bearbeiten</Link>}</div>
  </article>;
}

export default async function RecipesPage({ searchParams }: { searchParams: Promise<{ category?: string | string[]; createdBy?: string }> }) {
  const { category: requestedCategoryIds, createdBy } = await searchParams;
  const supabase = await createSupabaseServerClient();
  const [{ data: recipes, error }, { data: { user } }, { data: categories }] = await Promise.all([
    supabase.from("recipes")
      .select("id,title,description,created_by,created_by_name,categories:recipe_category_links(category:recipe_categories(id,name))")
      .order("created_at", { ascending: false }),
    supabase.auth.getUser(),
    supabase.from("recipe_categories").select("id,name").order("name"),
  ]);
  const categoryOptions = [...(categories ?? [])].sort((a, b) => compareAlphabetically(a.name, b.name));
  const requestedIds = Array.isArray(requestedCategoryIds) ? requestedCategoryIds : requestedCategoryIds ? [requestedCategoryIds] : [];
  const selectedCategoryIds = [...new Set(requestedIds.filter(id => categoryOptions.some(category => category.id === id)))];
  const ownRecipesOnly = Boolean(user && createdBy === "me");

  let favoriteIds = new Set<string>();
  let hiddenRecipeIds = new Set<string>();
  let favoritesError = "";
  if (user) {
    const [{ data: favorites, error: favoriteError }, { data: hidden, error: hiddenError }] = await Promise.all([
      supabase.from("recipe_favorites").select("recipe_id"),
      supabase.from("recipe_hidden_by_users").select("recipe_id"),
    ]);
    if (favoriteError) favoritesError = favoriteError.message;
    else favoriteIds = new Set((favorites ?? []).map(favorite => favorite.recipe_id));
    if (hiddenError) favoritesError ||= hiddenError.message;
    else hiddenRecipeIds = new Set((hidden ?? []).map(item => item.recipe_id));
  }

  const filteredRecipes = (recipes ?? []).filter(recipe =>
    !hiddenRecipeIds.has(recipe.id)
    && (!selectedCategoryIds.length || recipe.categories?.some((link: any) => relationArray(link.category).some((category: any) => selectedCategoryIds.includes(category.id))))
    && (!ownRecipesOnly || recipe.created_by === user?.id)
  );
  const favoriteRecipes = filteredRecipes.filter(recipe => favoriteIds.has(recipe.id)).sort((a, b) => compareAlphabetically(a.title, b.title));
  const otherRecipes = filteredRecipes.filter(recipe => !favoriteIds.has(recipe.id)).sort((a, b) => compareAlphabetically(a.title, b.title));

  return (
    <main className="container">
      {error && <div className="card" role="alert">Rezepte konnten nicht geladen werden: {error.message}</div>}
      {user && <section className="recipe-section">
        <div className="section-heading recipes-section-heading recipes-favorites-heading"><div><h2>Deine Favoriten</h2><p>Deine gespeicherten Lieblingsrezepte.</p></div><RecipesToolbar categories={categoryOptions} selectedCategoryIds={selectedCategoryIds} canCreateRecipe showOwnRecipesFilter ownRecipesOnly={ownRecipesOnly} /></div>
        {favoritesError && <div className="card" role="alert">Favoriten konnten nicht geladen werden: {favoritesError}</div>}
        {favoriteRecipes.length ? <div className="grid">{favoriteRecipes.map(recipe => <RecipeCard key={recipe.id} recipe={recipe} favorite canFavorite isOwner={recipe.created_by === user.id} />)}</div> : <div className="card muted">{ownRecipesOnly ? "Keine eigenen Favoriten gefunden." : selectedCategoryIds.length ? "Keine Favoriten in diesen Kategorien." : "Noch keine Favoriten. Tippe bei einem Rezept auf ☆, um es hier zu speichern."}</div>}
      </section>}
      <section className="recipe-section">
        <div className={`section-heading recipes-section-heading${user ? " recipes-all-heading" : ""}`}>
          <div><h2>Alle Rezepte</h2></div>
          {!user && <RecipesToolbar categories={categoryOptions} selectedCategoryIds={selectedCategoryIds} canCreateRecipe={false} showOwnRecipesFilter={false} ownRecipesOnly={false} />}
        </div>
        <div className="grid">{otherRecipes.map(recipe => <RecipeCard key={recipe.id} recipe={recipe} favorite={false} canFavorite={Boolean(user)} isOwner={Boolean(user && recipe.created_by === user.id)} />)}</div>
      </section>
      {!error && !filteredRecipes.length && <div className="card">{ownRecipesOnly ? "Du hast noch keine Rezepte erstellt." : selectedCategoryIds.length ? "Keine Rezepte in diesen Kategorien." : user ? <>Noch keine Rezepte. <Link href="/recipes/new"><u>Erstes Rezept anlegen</u></Link></> : "Noch keine Rezepte vorhanden."}</div>}
      {user && <div className="hidden-recipes-entry"><Link href="/recipes/hidden">Ausgeblendete Rezepte verwalten <span aria-hidden="true">→</span></Link></div>}
    </main>
  );
}
