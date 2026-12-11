begin;

-- One bounded, newest-first history per account. No direct client access.
create table if not exists public.shopping_ingredient_history (
  user_id uuid primary key references auth.users(id) on delete cascade,
  ingredient_names text[] not null check (cardinality(ingredient_names) <= 100)
);
alter table public.shopping_ingredient_history enable row level security;
revoke all on public.shopping_ingredient_history from public, anon, authenticated;

-- Use the same single RPC to load counts or to append a batch and return its new counts.
create or replace function public.recent_shopping_ingredients(p_added_names text[] default '{}')
returns table (name text, use_count integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_added text[];
  v_history text[];
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if cardinality(p_added_names) > 100 then
    raise exception 'At most 100 additions per call' using errcode = '22023';
  end if;

  select array_agg(clean_name order by position desc)
    into v_added
  from (
    select normalize(btrim(regexp_replace(raw_name, '[[:space:]]+', ' ', 'g'))) as clean_name,
           position
    from unnest(p_added_names) with ordinality as incoming(raw_name, position)
  ) cleaned
  where clean_name <> '';

  if v_added is not null then
    insert into public.shopping_ingredient_history as history (user_id, ingredient_names)
    values (v_user_id, v_added)
    on conflict (user_id) do update
    set ingredient_names = (excluded.ingredient_names || history.ingredient_names)[1:100]
    returning history.ingredient_names into v_history;
  else
    select history.ingredient_names into v_history
    from public.shopping_ingredient_history history
    where history.user_id = v_user_id;
  end if;

  return query
  select (array_agg(entry.ingredient_name order by entry.position))[1],
         count(*)::integer
  from unnest(v_history) with ordinality as entry(ingredient_name, position)
  group by lower(entry.ingredient_name)
  order by count(*) desc, min(entry.position);
end;
$$;

revoke all on function public.recent_shopping_ingredients(text[]) from public, anon, authenticated;
grant execute on function public.recent_shopping_ingredients(text[]) to authenticated;

commit;
