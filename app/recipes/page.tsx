import Link from "next/link";
import { Suspense } from "react";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { relationArray } from "@/lib/relations";
import FavoriteButton from "@/components/FavoriteButton";
import AddToStack from "@/components/AddToStack";
import { compareAlphabetically } from "@/lib/alphabetical";
import RecipesToolbar from "@/components/RecipesToolbar";
import { readRecipeQuery, recipeTitleMatches } from "@/lib/recipe-search";
import { recipePhotoUrl } from "@/lib/recipe-photo";

export const dynamic = "force-dynamic";

type PhotoRevisions = Promise<Map<string, string>>;

async function RecipeThumbnail({ id, title, revisions }: { id: string; title: string; revisions: PhotoRevisions }) {
  const revision = (await revisions).get(id);
  if (!revision) return null;
  return <Link href={`/recipes/${id}`} className="recipe-card-photo" aria-label={`Rezept öffnen: ${title}`}>
    <img src={recipePhotoUrl(id, revision, "thumbnail")} alt="" loading="lazy" decoding="async" />
  </Link>;
}

function RecipeCard({ recipe, favorite, canFavorite, isOwner, revisions }: { recipe: any; favorite: boolean; canFavorite: boolean; isOwner: boolean; revisions: PhotoRevisions }) {
  const creatorLabel = recipe.created_by && !isOwner ? recipe.created_by_name ? `Erstellt von ${recipe.created_by_name}` : "Community-Rezept" : null;
  return <article className="card recipe-card">
    <Suspense fallback={null}><RecipeThumbnail id={recipe.id} title={recipe.title} revisions={revisions} /></Suspense>
    <div className="recipe-card-body">
      <div className="recipe-card-top">
        <Link href={`/recipes/${recipe.id}`} className="recipe-card-title-link"><h3>{recipe.title}</h3></Link>
        {canFavorite && <FavoriteButton recipeId={recipe.id} initialFavorite={favorite} />}
      </div>
      <Link href={`/recipes/${recipe.id}`} className="recipe-card-link"><p className="muted">{recipe.description || "Keine Beschreibung."}</p></Link>
      {creatorLabel && <p className="recipe-card-author muted">{creatorLabel}</p>}
      <div className="recipe-card-actions"><AddToStack recipeId={recipe.id} />{isOwner && <Link className="btn secondary" href={`/recipes/${recipe.id}/edit`}>Bearbeiten</Link>}</div>
    </div>
  </article>;
}

export default async function RecipesPage({ searchParams }: { searchParams: Promise<{ type?: string | string[]; origin?: string | string[]; visibility?: string; q?: string | string[] }> }) {
  const { type: requestedTypeIds, origin: requestedOriginIds, visibility, q } = await searchParams;
  const recipeQuery = readRecipeQuery(q);
  const supabase = await createSupabaseServerClient();
  // A single metadata query; do not block recipe cards or include any image bytes.
  const revisions: PhotoRevisions = Promise.resolve(supabase.from("recipe_photos").select("recipe_id,revision"))
    .then(({ data }) => new Map((data ?? []).map(row => [row.recipe_id, row.revision])))
    .catch(() => new Map());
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
  const privateRecipesOnly = Boolean(user && visibility === "private");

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
    && (!recipeQuery || recipeTitleMatches(recipe.title, recipeQuery))
    && (!selectedTypeIds.length || recipe.categories?.some((link: any) => relationArray(link.category).some((item: any) => item.kind === "type" && selectedTypeIds.includes(item.id))))
    && (!selectedOriginIds.length || recipe.categories?.some((link: any) => relationArray(link.category).some((item: any) => item.kind === "origin" && selectedOriginIds.includes(item.id))))
    && (!privateRecipesOnly || (recipe.created_by === user?.id && !recipe.is_published))
  );
  const favoriteRecipes = filteredRecipes.filter(recipe => favoriteIds.has(recipe.id)).sort((a, b) => compareAlphabetically(a.title, b.title));
  const otherRecipes = filteredRecipes.filter(recipe => !favoriteIds.has(recipe.id)).sort((a, b) => compareAlphabetically(a.title, b.title));

  return (
    <main className="container">
      {error && <div className="card" role="alert">Rezepte konnten nicht geladen werden: {error.message}</div>}
      {user && <section className="recipe-section">
        <div className="section-heading recipes-section-heading recipes-favorites-heading"><div><h2>Deine Favoriten</h2><p>Deine gespeicherten Lieblingsrezepte.</p></div><RecipesToolbar recipeQuery={recipeQuery} categories={categoryOptions} selectedTypeIds={selectedTypeIds} selectedOriginIds={selectedOriginIds} canCreateRecipe showPrivateRecipesFilter privateRecipesOnly={privateRecipesOnly} /></div>
        {favoritesError && <div className="card" role="alert">Favoriten konnten nicht geladen werden: {favoritesError}</div>}
        {favoriteRecipes.length ? <div className="grid">{favoriteRecipes.map(recipe => <RecipeCard key={recipe.id} recipe={recipe} revisions={revisions} favorite canFavorite isOwner={recipe.created_by === user.id} />)}</div> : <div className="card muted">{recipeQuery ? "Keine passenden Favoriten." : privateRecipesOnly ? "Keine privaten Favoriten gefunden." : selectedTypeIds.length || selectedOriginIds.length ? "Keine Favoriten mit diesen Filtern." : "Noch keine Favoriten. Tippe bei einem Rezept auf ☆, um es hier zu speichern."}</div>}
      </section>}
      <section className="recipe-section">
        <div className={`section-heading recipes-section-heading${user ? " recipes-all-heading" : ""}`}>
          <div><h2>Alle Rezepte</h2></div>
          {!user && <RecipesToolbar recipeQuery={recipeQuery} categories={categoryOptions} selectedTypeIds={selectedTypeIds} selectedOriginIds={selectedOriginIds} canCreateRecipe={false} showPrivateRecipesFilter={false} privateRecipesOnly={false} />}
        </div>
        <div className="grid">{otherRecipes.map(recipe => <RecipeCard key={recipe.id} recipe={recipe} revisions={revisions} favorite={false} canFavorite={Boolean(user)} isOwner={Boolean(user && recipe.created_by === user.id)} />)}</div>
      </section>
      {!error && !filteredRecipes.length && <div className="card">{recipeQuery ? "Keine passenden Rezepte gefunden." : privateRecipesOnly ? "Du hast keine privaten Rezepte." : selectedTypeIds.length || selectedOriginIds.length ? "Keine Rezepte mit diesen Filtern." : user ? <>Noch keine Rezepte. <Link href="/recipes/new"><u>Erstes Rezept anlegen</u></Link></> : "Noch keine Rezepte vorhanden."}</div>}
      {user && <div className="hidden-recipes-entry"><Link href="/recipes/hidden">Ausgeblendete Rezepte verwalten <span aria-hidden="true">→</span></Link></div>}
    </main>
  );
}
