-- Keep recipes publicly readable, but require authentication to create recipes
-- and their ingredient/step rows from the app.
alter table public.recipes
  add column if not exists created_by uuid references auth.users(id) on delete set null;
alter table public.recipes
  alter column created_by set default auth.uid();

drop policy if exists "public insert recipes" on public.recipes;
drop policy if exists "authenticated insert recipes" on public.recipes;
create policy "authenticated insert recipes" on public.recipes
  for insert to authenticated with check (created_by = (select auth.uid()));

drop policy if exists "public insert ingredients" on public.recipe_ingredients;
drop policy if exists "authenticated insert ingredients" on public.recipe_ingredients;
create policy "authenticated insert ingredients" on public.recipe_ingredients
  for insert to authenticated with check (exists (
    select 1 from public.recipes
    where recipes.id = recipe_ingredients.recipe_id
      and recipes.created_by = (select auth.uid())
  ));

drop policy if exists "public insert steps" on public.recipe_steps;
drop policy if exists "authenticated insert steps" on public.recipe_steps;
create policy "authenticated insert steps" on public.recipe_steps
  for insert to authenticated with check (exists (
    select 1 from public.recipes
    where recipes.id = recipe_steps.recipe_id
      and recipes.created_by = (select auth.uid())
  ));

-- Recipe-category links are also part of recipe creation. They were previously
-- insertable through an anonymous policy in recipe-categories.sql.
drop policy if exists "public add recipe category links" on public.recipe_category_links;
drop policy if exists "authenticated add recipe category links" on public.recipe_category_links;
create policy "authenticated add recipe category links" on public.recipe_category_links
  for insert to authenticated with check (exists (
    select 1 from public.recipes
    where recipes.id = recipe_category_links.recipe_id
      and recipes.created_by = (select auth.uid())
  ));

revoke insert on public.recipes, public.recipe_ingredients, public.recipe_steps,
  public.recipe_category_links from anon;
grant insert on public.recipes, public.recipe_ingredients, public.recipe_steps,
  public.recipe_category_links to authenticated;
