-- Per-user recipe visibility preferences. Recipes remain shared and unchanged.
create table if not exists public.recipe_hidden_by_users (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, recipe_id)
);

alter table public.recipe_hidden_by_users enable row level security;
grant select, insert, delete on public.recipe_hidden_by_users to authenticated;

drop policy if exists "users read own hidden recipes" on public.recipe_hidden_by_users;
drop policy if exists "users hide own recipes" on public.recipe_hidden_by_users;
drop policy if exists "users unhide own recipes" on public.recipe_hidden_by_users;

create policy "users read own hidden recipes" on public.recipe_hidden_by_users
  for select to authenticated using (user_id = (select auth.uid()));
create policy "users hide own recipes" on public.recipe_hidden_by_users
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "users unhide own recipes" on public.recipe_hidden_by_users
  for delete to authenticated using (user_id = (select auth.uid()));
