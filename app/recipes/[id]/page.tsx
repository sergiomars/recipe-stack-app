import { Suspense } from "react";
import { recipePhotoUrl } from "@/lib/recipe-photo";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import Link from "next/link";
import AddToShopping from "@/components/AddToShopping";
import AddToStack from "@/components/AddToStack";
import FavoriteButton from "@/components/FavoriteButton";
import { relationArray } from "@/lib/relations";
import { compareAlphabetically } from "@/lib/alphabetical";
import HideRecipeButton from "@/components/HideRecipeButton";
import { isStructuredPreparation, parsePreparation } from "@/lib/recipe-preparation";

async function RecipePhoto({ id, title, supabase }: {
  id: string;
  title: string;
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
}) {
  const { data } = await supabase.from("recipe_photos").select("revision").eq("recipe_id", id).maybeSingle();
  return data?.revision ? <img className="recipe-detail-photo" src={recipePhotoUrl(id, data.revision)} alt={`Rezeptfoto: ${title}`} /> : null;
}

export default async function RecipePage({params}:{params:Promise<{id:string}>}) {
  const {id} = await params;
  const supabase=await createSupabaseServerClient();
  const {data:{user}}=await supabase.auth.getUser();
  const {data:recipe}=await supabase.from("recipes").select("*").eq("id",id).single();
  if(!recipe) return <main className="container"><h1>Nicht gefunden</h1></main>;
  const isOwner=Boolean(user&&recipe.created_by===user.id);
  const {data:favorite}=user ? await supabase.from("recipe_favorites").select("recipe_id").eq("recipe_id",id).maybeSingle() : {data:null};
  const {data:hiddenRecipe}=user ? await supabase.from("recipe_hidden_by_users").select("recipe_id").eq("recipe_id",id).maybeSingle() : {data:null};
  const {data:categoryLinks}=await supabase.from("recipe_category_links").select("category:recipe_categories(name,kind)").eq("recipe_id",id);
  const {data:ingredients}=await supabase.from("recipe_ingredients").select("*").eq("recipe_id",id).order("id");
  const {data:steps}=await supabase.from("recipe_steps").select("*").eq("recipe_id",id).order("step_number");
  const categories=(categoryLinks??[]).flatMap(link=>relationArray(link.category));
  const sortedIngredients=[...(ingredients??[])].sort((a,b)=>compareAlphabetically(a.name,b.name));
  const preparationText=(steps??[]).map(step=>step.description).join("\n");
  const structuredPreparation=(steps??[]).length===1&&isStructuredPreparation((steps??[])[0].description);

  return <main className="container recipe-detail-page">
    {recipe.created_by&&<><span className="badge recipe-author-badge">{isOwner?"Von dir erstellt":recipe.created_by_name?`Erstellt von ${recipe.created_by_name}`:"Community-Rezept"}</span>{isOwner&&<span className={`badge recipe-visibility-badge${recipe.is_published?" is-public":""}`}>{recipe.is_published?"Öffentlich":"Nur für dich"}</span>}</>}
    {categories.length ? categories.map((category,index)=><span className="badge" key={index}>{category.kind === "type" ? "Rezeptart: " : "Herkunft: "}{category.name}</span>) : <span className="badge">{recipe.category || "Rezept"}</span>}
    <h1>{recipe.title}</h1><p className="muted">{recipe.description}</p>
    <div className="row"><AddToShopping recipeId={id}/><AddToStack recipeId={id} secondary/>{user && <FavoriteButton recipeId={id} initialFavorite={Boolean(favorite)} />}{isOwner && <Link className="btn secondary" href={`/recipes/${id}/edit`}>Bearbeiten</Link>}{user && <HideRecipeButton recipeId={id} initiallyHidden={Boolean(hiddenRecipe)} />}</div>
    <Suspense fallback={null}><RecipePhoto id={id} title={recipe.title} supabase={supabase} /></Suspense>
    <div className="space"/>
    <div className="grid recipe-detail-grid">
      <section className="card recipe-ingredients-card"><h2>Zutaten für 4 Personen</h2><ul className="list">{sortedIngredients.map(i=><li key={i.id}><span>{i.amount} {i.unit} {i.name}</span></li>)}</ul></section>
      <section className="card recipe-preparation-card"><h2>Zubereitung</h2>{structuredPreparation ? <div className="recipe-preparation">{parsePreparation(preparationText).map((block,index)=>block.type==="heading" ? <h3 key={index}>{block.text}</h3> : block.type==="list" ? block.ordered ? <ol key={index}>{block.items.map((item,itemIndex)=><li key={itemIndex}>{item}</li>)}</ol> : <ul key={index}>{block.items.map((item,itemIndex)=><li key={itemIndex}>{item}</li>)}</ul> : <p key={index}>{block.text}</p>)}</div> : <ol className="recipe-legacy-steps">{(steps??[]).map(s=><li key={s.id}>{s.description}</li>)}</ol>}</section>
    </div>
  </main>;
}
