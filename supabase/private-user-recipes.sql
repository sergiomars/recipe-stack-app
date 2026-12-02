-- User-created recipes are private until an admin publishes them.
alter table public.recipes
  add column if not exists is_published boolean not null default false;

-- Existing imported/system recipes form the public starter library.
update public.recipes
set is_published = true
where created_by is null and created_by_name is null and is_published = false;

drop policy if exists "public read recipes" on public.recipes;
drop policy if exists "read own and published recipes" on public.recipes;
create policy "read own and published recipes" on public.recipes
  for select to anon, authenticated
  using (is_published or created_by = (select auth.uid()));

drop policy if exists "public insert recipes" on public.recipes;
drop policy if exists "authenticated insert recipes" on public.recipes;
drop policy if exists "authenticated insert private recipes" on public.recipes;
create policy "authenticated insert private recipes" on public.recipes
  for insert to authenticated
  with check (created_by = (select auth.uid()) and not is_published and not public.is_current_user_suspended());

-- Recipe content is readable only when its parent recipe is visible.
drop policy if exists "public read ingredients" on public.recipe_ingredients;
drop policy if exists "read visible recipe ingredients" on public.recipe_ingredients;
create policy "read visible recipe ingredients" on public.recipe_ingredients
  for select to anon, authenticated
  using (exists (
    select 1 from public.recipes
    where recipes.id = recipe_ingredients.recipe_id
      and (recipes.is_published or recipes.created_by = (select auth.uid()))
  ));

drop policy if exists "public read steps" on public.recipe_steps;
drop policy if exists "read visible recipe steps" on public.recipe_steps;
create policy "read visible recipe steps" on public.recipe_steps
  for select to anon, authenticated
  using (exists (
    select 1 from public.recipes
    where recipes.id = recipe_steps.recipe_id
      and (recipes.is_published or recipes.created_by = (select auth.uid()))
  ));

drop policy if exists "public read recipe category links" on public.recipe_category_links;
drop policy if exists "read visible recipe category links" on public.recipe_category_links;
create policy "read visible recipe category links" on public.recipe_category_links
  for select to anon, authenticated
  using (exists (
    select 1 from public.recipes
    where recipes.id = recipe_category_links.recipe_id
      and (recipes.is_published or recipes.created_by = (select auth.uid()))
  ));

-- Reapply creator-owned writes after replacing the earlier broad policies.
drop policy if exists "authenticated insert ingredients" on public.recipe_ingredients;
drop policy if exists "public insert ingredients" on public.recipe_ingredients;
create policy "authenticated insert ingredients" on public.recipe_ingredients
  for insert to authenticated with check (not public.is_current_user_suspended() and exists (
    select 1 from public.recipes
    where recipes.id = recipe_ingredients.recipe_id
      and recipes.created_by = (select auth.uid())
      and not recipes.is_published
  ));

drop policy if exists "authenticated insert steps" on public.recipe_steps;
drop policy if exists "public insert steps" on public.recipe_steps;
create policy "authenticated insert steps" on public.recipe_steps
  for insert to authenticated with check (not public.is_current_user_suspended() and exists (
    select 1 from public.recipes
    where recipes.id = recipe_steps.recipe_id
      and recipes.created_by = (select auth.uid())
      and not recipes.is_published
  ));

drop policy if exists "authenticated add recipe category links" on public.recipe_category_links;
drop policy if exists "public add recipe category links" on public.recipe_category_links;
create policy "authenticated add recipe category links" on public.recipe_category_links
  for insert to authenticated with check (not public.is_current_user_suspended() and exists (
    select 1 from public.recipes
    where recipes.id = recipe_category_links.recipe_id
      and recipes.created_by = (select auth.uid())
      and not recipes.is_published
  ));

revoke update on public.recipes from anon, authenticated;
grant select on public.recipes, public.recipe_ingredients, public.recipe_steps, public.recipe_category_links to anon, authenticated;
