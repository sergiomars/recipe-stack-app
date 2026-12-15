-- Run after private-user-recipes.sql and admin-auth.sql.
-- Photos have their own row so recipe lists never fetch binary image data.
begin;

create table if not exists public.recipe_photos (
  recipe_id uuid primary key references public.recipes(id) on delete cascade,
  jpeg bytea not null,
  revision uuid not null default gen_random_uuid(),
  constraint recipe_photos_jpeg check (
    octet_length(jpeg) between 4 and 450000
    and substring(jpeg from 1 for 3) = decode('ffd8ff', 'hex')
  )
);

alter table public.recipe_photos enable row level security;
revoke all on public.recipe_photos from public, anon, authenticated;
grant select on public.recipe_photos to anon, authenticated;
grant insert, update, delete on public.recipe_photos to authenticated;

drop policy if exists "read visible recipe photos" on public.recipe_photos;
create policy "read visible recipe photos" on public.recipe_photos
  for select to anon, authenticated using (exists (
    select 1 from public.recipes r
    where r.id = recipe_id and (r.is_published or r.created_by = (select auth.uid()))
  ));

-- Expose only whether the current user is an admin, never the allow-list.
create or replace function public.is_current_recipe_photo_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.admin_users a where a.user_id = auth.uid());
$$;
revoke all on function public.is_current_recipe_photo_admin() from public, anon;
grant execute on function public.is_current_recipe_photo_admin() to authenticated;

drop policy if exists "manage own recipe photos" on public.recipe_photos;
create policy "manage own recipe photos" on public.recipe_photos
  for all to authenticated
  using (
    not (select public.is_current_user_suspended()) and exists (
      select 1 from public.recipes r where r.id = recipe_id and (
        r.created_by = (select auth.uid()) or
        (r.is_published and (select public.is_current_recipe_photo_admin()))
      )
    )
  )
  with check (
    not (select public.is_current_user_suspended()) and exists (
      select 1 from public.recipes r where r.id = recipe_id and (
        r.created_by = (select auth.uid()) or
        (r.is_published and (select public.is_current_recipe_photo_admin()))
      )
    )
  );

commit;
