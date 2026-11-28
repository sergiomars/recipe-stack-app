-- Per-user favorite ingredients, intentionally stored without quantities.
create table if not exists public.favorite_ingredients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  created_at timestamptz not null default now()
);

alter table public.favorite_ingredients enable row level security;
grant select, insert, delete on public.favorite_ingredients to authenticated;

drop policy if exists "users read own favorite ingredients" on public.favorite_ingredients;
drop policy if exists "users add own favorite ingredients" on public.favorite_ingredients;
drop policy if exists "users remove own favorite ingredients" on public.favorite_ingredients;

create policy "users read own favorite ingredients" on public.favorite_ingredients
  for select to authenticated using (user_id = (select auth.uid()));
create policy "users add own favorite ingredients" on public.favorite_ingredients
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "users remove own favorite ingredients" on public.favorite_ingredients
  for delete to authenticated using (user_id = (select auth.uid()));

create unique index if not exists favorite_ingredients_user_name_idx
  on public.favorite_ingredients (user_id, lower(trim(name)));
