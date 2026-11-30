-- Recipe types can be multiple; each recipe has at most one origin.
-- Existing categories are kept as origins so current recipe data remains visible.
alter table public.recipe_categories add column if not exists kind text not null default 'origin';
alter table public.recipe_categories drop constraint if exists recipe_categories_name_key;
alter table public.recipe_categories drop constraint if exists recipe_categories_kind_check;
alter table public.recipe_categories add constraint recipe_categories_kind_check check (kind in ('type', 'origin'));
create unique index if not exists recipe_categories_kind_name_key on public.recipe_categories(kind, name);

create or replace function public.enforce_recipe_category_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.recipe_id::text, 0));
  if exists (
    select 1
    from public.recipe_category_links links
    join public.recipe_categories assigned on assigned.id = links.category_id
    join public.recipe_categories incoming on incoming.id = new.category_id
    where links.recipe_id = new.recipe_id and assigned.kind = 'origin' and incoming.kind = 'origin'
  ) then
    raise exception 'A recipe can have only one origin';
  end if;
  return new;
end;
$$;

create or replace function public.admin_update_recipe(
  p_recipe_id uuid,
  p_title text,
  p_description text,
  p_ingredients jsonb,
  p_steps jsonb,
  p_category_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.recipe_categories where id = any(coalesce(p_category_ids, '{}'::uuid[]))) <> coalesce(cardinality(p_category_ids), 0) then
    raise exception 'Unknown recipe type or origin';
  end if;
  if (select count(*) from public.recipe_categories where id = any(coalesce(p_category_ids, '{}'::uuid[])) and kind = 'origin') > 1 then
    raise exception 'A recipe can have only one origin';
  end if;

  update public.recipes set title = p_title, description = p_description, category = null where id = p_recipe_id;
  if not found then raise exception 'Recipe not found'; end if;

  delete from public.recipe_category_links where recipe_id = p_recipe_id;
  insert into public.recipe_category_links (recipe_id, category_id)
  select p_recipe_id, selected.category_id from unnest(coalesce(p_category_ids, '{}'::uuid[])) as selected(category_id);

  delete from public.recipe_ingredients where recipe_id = p_recipe_id;
  insert into public.recipe_ingredients (recipe_id, amount, unit, name)
  select p_recipe_id, nullif(item->>'amount', ''), nullif(item->>'unit', ''), item->>'name'
  from jsonb_array_elements(p_ingredients) as ingredients(item);

  delete from public.recipe_steps where recipe_id = p_recipe_id;
  insert into public.recipe_steps (recipe_id, step_number, description)
  select p_recipe_id, entry.ordinality::integer, entry.description
  from jsonb_array_elements_text(p_steps) with ordinality as entry(description, ordinality);
end;
$$;

revoke all on function public.admin_update_recipe(uuid, text, text, jsonb, jsonb, uuid[]) from public, anon, authenticated;
grant execute on function public.admin_update_recipe(uuid, text, text, jsonb, jsonb, uuid[]) to service_role;
