-- Personal user lists, for example gifts, packing, or household tasks.
create table if not exists public.custom_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  created_at timestamptz not null default now()
);

create table if not exists public.custom_list_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.custom_lists(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 200),
  checked boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.custom_lists enable row level security;
alter table public.custom_list_items enable row level security;

drop policy if exists "users manage own custom lists" on public.custom_lists;
create policy "users manage own custom lists" on public.custom_lists
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "users manage items in own custom lists" on public.custom_list_items;
create policy "users manage items in own custom lists" on public.custom_list_items
  for all to authenticated
  using (exists (
    select 1 from public.custom_lists
    where custom_lists.id = custom_list_items.list_id
      and custom_lists.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.custom_lists
    where custom_lists.id = custom_list_items.list_id
      and custom_lists.user_id = (select auth.uid())
  ));

grant select, insert, update, delete on public.custom_lists to authenticated;
grant select, insert, update, delete on public.custom_list_items to authenticated;

create index if not exists custom_lists_user_created_idx
  on public.custom_lists (user_id, created_at desc);
create index if not exists custom_list_items_list_created_idx
  on public.custom_list_items (list_id, created_at);
