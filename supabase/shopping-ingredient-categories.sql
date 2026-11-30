-- Shared ingredient to shopping category mapping. No user_id: all signed-in
-- users read and maintain the same classifications.
create table if not exists public.shopping_ingredient_categories (
  ingredient_key text primary key,
  ingredient_name text not null,
  category text not null check (category in ('dairy', 'meat', 'bakery', 'produce')),
  updated_at timestamptz not null default now()
);

alter table public.shopping_ingredient_categories enable row level security;
grant select, insert, update, delete on public.shopping_ingredient_categories to authenticated;

drop policy if exists "authenticated read ingredient categories" on public.shopping_ingredient_categories;
drop policy if exists "authenticated add ingredient categories" on public.shopping_ingredient_categories;
drop policy if exists "authenticated update ingredient categories" on public.shopping_ingredient_categories;
drop policy if exists "authenticated delete ingredient categories" on public.shopping_ingredient_categories;

create policy "authenticated read ingredient categories" on public.shopping_ingredient_categories
  for select to authenticated using (not public.is_current_user_suspended());
create policy "authenticated add ingredient categories" on public.shopping_ingredient_categories
  for insert to authenticated with check (not public.is_current_user_suspended());
create policy "authenticated update ingredient categories" on public.shopping_ingredient_categories
  for update to authenticated using (not public.is_current_user_suspended())
  with check (not public.is_current_user_suspended());
create policy "authenticated delete ingredient categories" on public.shopping_ingredient_categories
  for delete to authenticated using (not public.is_current_user_suspended());
