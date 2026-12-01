-- Admin-managed default ingredient set plus per-user category overrides.
-- The catalog is shared; only user overrides contain a user_id.
create table if not exists public.shopping_ingredient_categories (
  ingredient_key text primary key,
  ingredient_name text not null,
  category text not null,
  updated_at timestamptz not null default now()
);
alter table public.shopping_ingredient_categories
  drop constraint if exists shopping_ingredient_categories_category_check;
alter table public.shopping_ingredient_categories
  add constraint shopping_ingredient_categories_category_check
  check (category in ('dairy', 'meat', 'bakery', 'produce', 'other'));

drop policy if exists "authenticated read ingredient categories" on public.shopping_ingredient_categories;
drop policy if exists "authenticated add ingredient categories" on public.shopping_ingredient_categories;
drop policy if exists "authenticated update ingredient categories" on public.shopping_ingredient_categories;
drop policy if exists "authenticated delete ingredient categories" on public.shopping_ingredient_categories;
revoke insert, update, delete on public.shopping_ingredient_categories from authenticated;
grant select on public.shopping_ingredient_categories to authenticated;
grant all on public.shopping_ingredient_categories to service_role;
create policy "authenticated read ingredient categories" on public.shopping_ingredient_categories
  for select to authenticated using (not public.is_current_user_suspended());

create table if not exists public.shopping_ingredient_category_overrides (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  ingredient_key text not null,
  category text not null check (category in ('dairy', 'meat', 'bakery', 'produce', 'other')),
  updated_at timestamptz not null default now(),
  primary key (user_id, ingredient_key)
);

alter table public.shopping_ingredient_category_overrides enable row level security;
grant select, insert, update, delete on public.shopping_ingredient_category_overrides to authenticated;
grant all on public.shopping_ingredient_category_overrides to service_role;

drop policy if exists "users read own ingredient category overrides" on public.shopping_ingredient_category_overrides;
drop policy if exists "users add own ingredient category overrides" on public.shopping_ingredient_category_overrides;
drop policy if exists "users update own ingredient category overrides" on public.shopping_ingredient_category_overrides;
drop policy if exists "users delete own ingredient category overrides" on public.shopping_ingredient_category_overrides;
create policy "users read own ingredient category overrides" on public.shopping_ingredient_category_overrides
  for select to authenticated using (user_id = (select auth.uid()) and not public.is_current_user_suspended());
create policy "users add own ingredient category overrides" on public.shopping_ingredient_category_overrides
  for insert to authenticated with check (user_id = (select auth.uid()) and not public.is_current_user_suspended());
create policy "users update own ingredient category overrides" on public.shopping_ingredient_category_overrides
  for update to authenticated using (user_id = (select auth.uid()) and not public.is_current_user_suspended())
  with check (user_id = (select auth.uid()) and not public.is_current_user_suspended());
create policy "users delete own ingredient category overrides" on public.shopping_ingredient_category_overrides
  for delete to authenticated using (user_id = (select auth.uid()) and not public.is_current_user_suspended());

create or replace function public.admin_update_shopping_ingredient(
  p_old_key text,
  p_new_key text,
  p_ingredient_name text,
  p_category text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_category not in ('dairy', 'meat', 'bakery', 'produce', 'other') then
    raise exception 'Invalid shopping category';
  end if;
  if p_old_key <> p_new_key and exists (select 1 from public.shopping_ingredient_categories where ingredient_key = p_new_key) then
    raise exception 'Ingredient already exists';
  end if;

  if p_old_key <> p_new_key then
    delete from public.shopping_ingredient_category_overrides old_override
    where old_override.ingredient_key = p_old_key
      and exists (
        select 1 from public.shopping_ingredient_category_overrides new_override
        where new_override.user_id = old_override.user_id and new_override.ingredient_key = p_new_key
      );
    update public.shopping_ingredient_category_overrides
    set ingredient_key = p_new_key
    where ingredient_key = p_old_key;
  end if;

  update public.shopping_ingredient_categories
  set ingredient_key = p_new_key, ingredient_name = p_ingredient_name, category = p_category
  where ingredient_key = p_old_key;
  if not found then raise exception 'Ingredient not found'; end if;
end;
$$;
revoke all on function public.admin_update_shopping_ingredient(text, text, text, text) from public, anon, authenticated;
grant execute on function public.admin_update_shopping_ingredient(text, text, text, text) to service_role;

insert into public.shopping_ingredient_categories (ingredient_key, ingredient_name, category)
select regexp_replace(lower(btrim(ingredient_name)), '\s+', ' ', 'g'), ingredient_name, category
from (values
  ('Kartoffeln', 'produce'),
  ('Zwiebeln', 'produce'),
  ('Knoblauch', 'produce'),
  ('Karotten', 'produce'),
  ('Tomaten', 'produce'),
  ('Cherrytomaten', 'produce'),
  ('Peperoni', 'produce'),
  ('Zucchetti', 'produce'),
  ('Aubergine', 'produce'),
  ('Broccoli', 'produce'),
  ('Blumenkohl', 'produce'),
  ('Spinat', 'produce'),
  ('Lauch', 'produce'),
  ('Frühlingszwiebeln', 'produce'),
  ('Gurke', 'produce'),
  ('Champignons', 'produce'),
  ('Kürbis', 'produce'),
  ('Sellerie', 'produce'),
  ('Ingwer', 'produce'),
  ('Äpfel', 'produce'),
  ('Bananen', 'produce'),
  ('Orangen', 'produce'),
  ('Zitronen', 'produce'),
  ('Limetten', 'produce'),
  ('Beeren', 'produce'),
  ('Trauben', 'produce'),
  ('Birnen', 'produce'),
  ('Avocado', 'produce'),
  ('Pfirsiche', 'produce'),
  ('Pouletbrust', 'meat'),
  ('Hackfleisch Rind', 'meat'),
  ('Hackfleisch gemischt', 'meat'),
  ('Rindfleisch', 'meat'),
  ('Schweinefleisch', 'meat'),
  ('Speck', 'meat'),
  ('Schinken', 'meat'),
  ('Pouletgeschnetzeltes', 'meat'),
  ('Lachs', 'other'),
  ('Thunfisch', 'other'),
  ('Tofu', 'other'),
  ('Tempeh', 'other'),
  ('Milch', 'dairy'),
  ('Butter', 'dairy'),
  ('Rahm', 'dairy'),
  ('Crème fraîche', 'dairy'),
  ('Naturjoghurt', 'dairy'),
  ('Griechischer Joghurt', 'dairy'),
  ('Quark', 'dairy'),
  ('Mascarpone', 'dairy'),
  ('Mozzarella', 'dairy'),
  ('Parmesan', 'dairy'),
  ('Gruyère', 'dairy'),
  ('Feta', 'dairy'),
  ('Reibkäse', 'dairy'),
  ('Eier', 'dairy'),
  ('Mehl', 'other'),
  ('Zucker', 'other'),
  ('Reis', 'other'),
  ('Risottoreis', 'other'),
  ('Spaghetti', 'other'),
  ('Penne', 'other'),
  ('Nudeln', 'other'),
  ('Couscous', 'other'),
  ('Bulgur', 'other'),
  ('Haferflocken', 'other'),
  ('Brot', 'bakery'),
  ('Toastbrot', 'bakery'),
  ('Tortillas', 'bakery'),
  ('Paniermehl', 'other'),
  ('Pelati', 'other'),
  ('Tomatenmark', 'other'),
  ('Passata', 'other'),
  ('Kokosmilch', 'other'),
  ('Kidneybohnen', 'other'),
  ('Kichererbsen', 'other'),
  ('Mais', 'other'),
  ('Linsen', 'other'),
  ('Gemüsebouillon', 'other'),
  ('Oliven', 'other'),
  ('Kapern', 'other'),
  ('Olivenöl', 'other'),
  ('Rapsöl', 'other'),
  ('Sonnenblumenöl', 'other'),
  ('Balsamico', 'other'),
  ('Apfelessig', 'other'),
  ('Sojasauce', 'other'),
  ('Senf', 'other'),
  ('Mayonnaise', 'other'),
  ('Ketchup', 'other'),
  ('Honig', 'other'),
  ('Erdnussbutter', 'other'),
  ('Salz', 'other'),
  ('Pfeffer', 'other'),
  ('Paprikapulver', 'other'),
  ('Curry', 'other'),
  ('Oregano', 'other'),
  ('Basilikum', 'other'),
  ('Zimt', 'other'),
  ('Backpulver', 'other')
) as seed(ingredient_name, category)
on conflict (ingredient_key) do update
set ingredient_name = excluded.ingredient_name, category = excluded.category;
