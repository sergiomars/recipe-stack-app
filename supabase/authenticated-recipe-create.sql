-- Keep the public recipe catalog readable, while new user recipes start private.
alter table public.recipes
  add column if not exists created_by uuid references auth.users(id) on delete set null;
alter table public.recipes
  add column if not exists created_by_name text;
alter table public.recipes
  add column if not exists is_published boolean not null default false;
alter table public.recipes
  alter column created_by set default auth.uid();

-- Backfill display names for recipes whose creator was already recorded.
update public.recipes as recipe
set created_by_name = nullif(trim(concat_ws(' ',
  nullif(user_row.raw_user_meta_data->>'first_name', ''),
  nullif(user_row.raw_user_meta_data->>'last_name', '')
)), '')
from auth.users as user_row
where recipe.created_by = user_row.id
  and recipe.created_by_name is null;

create or replace function public.set_recipe_creator_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.created_by is null then
    new.created_by_name := null;
    return new;
  end if;

  select nullif(trim(concat_ws(' ',
    nullif(users.raw_user_meta_data->>'first_name', ''),
    nullif(users.raw_user_meta_data->>'last_name', '')
  )), '')
  into new.created_by_name
  from auth.users as users
  where users.id = new.created_by;

  return new;
end;
$$;

drop trigger if exists set_recipe_creator_name on public.recipes;
create trigger set_recipe_creator_name
before insert on public.recipes
for each row execute function public.set_recipe_creator_name();

drop policy if exists "public insert recipes" on public.recipes;
drop policy if exists "authenticated insert recipes" on public.recipes;
drop policy if exists "authenticated insert private recipes" on public.recipes;
create policy "authenticated insert private recipes" on public.recipes
  for insert to authenticated with check (created_by = (select auth.uid()) and not is_published);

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
