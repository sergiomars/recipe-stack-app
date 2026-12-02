-- Store servings per user's menu entry. Recipe ingredient amounts stay based on four people.
alter table public.recipe_stack
  add column if not exists servings integer not null default 4;

alter table public.recipe_stack
  drop constraint if exists recipe_stack_servings_check;
alter table public.recipe_stack
  add constraint recipe_stack_servings_check check (servings between 1 and 99);
