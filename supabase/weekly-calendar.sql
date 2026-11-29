-- Per-user weekly calendar events and meal assignments.
create table if not exists public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 120),
  starts_at timestamptz not null,
  duration_minutes integer not null default 60 check (duration_minutes between 1 and 1440),
  created_at timestamptz not null default now()
);

create table if not exists public.calendar_meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  plan_date date not null,
  meal_type text not null check (meal_type in ('morning', 'lunch', 'evening')),
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, plan_date, meal_type)
);

alter table public.calendar_events enable row level security;
alter table public.calendar_meals enable row level security;
grant select, insert, update, delete on public.calendar_events to authenticated;
grant select, insert, update, delete on public.calendar_meals to authenticated;

drop policy if exists "users manage own calendar events" on public.calendar_events;
create policy "users manage own calendar events" on public.calendar_events
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "users manage own calendar meals" on public.calendar_meals;
create policy "users manage own calendar meals" on public.calendar_meals
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create index if not exists calendar_events_user_starts_idx
  on public.calendar_events (user_id, starts_at);
create index if not exists calendar_meals_user_date_idx
  on public.calendar_meals (user_id, plan_date);

-- Removing a recipe from a user's planned menus also clears its future meal
-- assignments, while leaving today's meal plan intact.
create or replace function public.clear_future_meals_after_unplanning()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.recipe_stack
    where user_id = old.user_id and recipe_id = old.recipe_id
  ) then
    delete from public.calendar_meals
    where user_id = old.user_id
      and recipe_id = old.recipe_id
      and plan_date > (now() at time zone 'Europe/Zurich')::date;
  end if;
  return old;
end;
$$;

drop trigger if exists clear_future_meals_after_unplanning on public.recipe_stack;
create trigger clear_future_meals_after_unplanning
after delete on public.recipe_stack
for each row execute function public.clear_future_meals_after_unplanning();
