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
      <div>{creatorLabel && <span className="badge recipe-author-badge">{creatorLabel}</span>}{isOwner && <span className={`badge recipe-visibility-badge${recipe.is_published ? " is-public" : ""}`}>{recipe.is_published ? "Öffentlich" : "Nur für dich"}</span>}{recipe.categories?.flatMap((link: any) => relationArray(link.category)).sort((a: any, b: any) => a.kind.localeCompare(b.kind)).map((item: any) => <span className="badge" key={`${recipe.id}-${item.id}`}>{item.kind === "type" ? "Art: " : "Herkunft: "}{item.name}</span>)}</div>
      {canFavorite && <FavoriteButton recipeId={recipe.id} initialFavorite={favorite} />}
    </div>
    <Link href={`/recipes/${recipe.id}`} className="recipe-card-link">
      <h3>{recipe.title}</h3>
      <p className="muted">{recipe.description || "Keine Beschreibung."}</p>
    </Link>
    <div className="recipe-card-actions"><AddToStack recipeId={recipe.id} />{isOwner && <Link className="btn secondary" href={`/recipes/${recipe.id}/edit`}>Bearbeiten</Link>}</div>
  </article>;
}

export default async function RecipesPage({ searchParams }: { searchParams: Promise<{ type?: string | string[]; origin?: string | string[]; createdBy?: string }> }) {
  const { type: requestedTypeIds, origin: requestedOriginIds, createdBy } = await searchParams;
  const supabase = await createSupabaseServerClient();
  const [{ data: recipes, error }, { data: { user } }, { data: categories }] = await Promise.all([
    supabase.from("recipes")
      .select("id,title,description,created_by,created_by_name,is_published,categories:recipe_category_links(category:recipe_categories(id,name,kind))")
      .order("created_at", { ascending: false }),
    supabase.auth.getUser(),
    supabase.from("recipe_categories").select("id,name,kind").order("name"),
  ]);
  const categoryOptions = [...(categories ?? [])].sort((a, b) => compareAlphabetically(a.name, b.name));
  const requestedTypes = Array.isArray(requestedTypeIds) ? requestedTypeIds : requestedTypeIds ? [requestedTypeIds] : [];
  const requestedOrigins = Array.isArray(requestedOriginIds) ? requestedOriginIds : requestedOriginIds ? [requestedOriginIds] : [];
  const selectedTypeIds = [...new Set(requestedTypes.filter(id => categoryOptions.some(item => item.id === id && item.kind === "type")))];
  const selectedOriginIds = [...new Set(requestedOrigins.filter(id => categoryOptions.some(item => item.id === id && item.kind === "origin")))];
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
    && (!selectedTypeIds.length || recipe.categories?.some((link: any) => relationArray(link.category).some((item: any) => item.kind === "type" && selectedTypeIds.includes(item.id))))
    && (!selectedOriginIds.length || recipe.categories?.some((link: any) => relationArray(link.category).some((item: any) => item.kind === "origin" && selectedOriginIds.includes(item.id))))
    && (!ownRecipesOnly || recipe.created_by === user?.id)
  );
  const favoriteRecipes = filteredRecipes.filter(recipe => favoriteIds.has(recipe.id)).sort((a, b) => compareAlphabetically(a.title, b.title));
  const otherRecipes = filteredRecipes.filter(recipe => !favoriteIds.has(recipe.id)).sort((a, b) => compareAlphabetically(a.title, b.title));

  return (
    <main className="container">
      {error && <div className="card" role="alert">Rezepte konnten nicht geladen werden: {error.message}</div>}
      {user && <section className="recipe-section">
        <div className="section-heading recipes-section-heading recipes-favorites-heading"><div><h2>Deine Favoriten</h2><p>Deine gespeicherten Lieblingsrezepte.</p></div><RecipesToolbar categories={categoryOptions} selectedTypeIds={selectedTypeIds} selectedOriginIds={selectedOriginIds} canCreateRecipe showOwnRecipesFilter ownRecipesOnly={ownRecipesOnly} /></div>
        {favoritesError && <div className="card" role="alert">Favoriten konnten nicht geladen werden: {favoritesError}</div>}
        {favoriteRecipes.length ? <div className="grid">{favoriteRecipes.map(recipe => <RecipeCard key={recipe.id} recipe={recipe} favorite canFavorite isOwner={recipe.created_by === user.id} />)}</div> : <div className="card muted">{ownRecipesOnly ? "Keine eigenen Favoriten gefunden." : selectedTypeIds.length || selectedOriginIds.length ? "Keine Favoriten mit diesen Filtern." : "Noch keine Favoriten. Tippe bei einem Rezept auf ☆, um es hier zu speichern."}</div>}
      </section>}
      <section className="recipe-section">
        <div className={`section-heading recipes-section-heading${user ? " recipes-all-heading" : ""}`}>
          <div><h2>Alle Rezepte</h2></div>
          {!user && <RecipesToolbar categories={categoryOptions} selectedTypeIds={selectedTypeIds} selectedOriginIds={selectedOriginIds} canCreateRecipe={false} showOwnRecipesFilter={false} ownRecipesOnly={false} />}
        </div>
        <div className="grid">{otherRecipes.map(recipe => <RecipeCard key={recipe.id} recipe={recipe} favorite={false} canFavorite={Boolean(user)} isOwner={Boolean(user && recipe.created_by === user.id)} />)}</div>
      </section>
      {!error && !filteredRecipes.length && <div className="card">{ownRecipesOnly ? "Du hast noch keine Rezepte erstellt." : selectedTypeIds.length || selectedOriginIds.length ? "Keine Rezepte mit diesen Filtern." : user ? <>Noch keine Rezepte. <Link href="/recipes/new"><u>Erstes Rezept anlegen</u></Link></> : "Noch keine Rezepte vorhanden."}</div>}
      {user && <div className="hidden-recipes-entry"><Link href="/recipes/hidden">Ausgeblendete Rezepte verwalten <span aria-hidden="true">→</span></Link></div>}
    </main>
  );
}
