create table public.branches (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);
alter table public.branches enable row level security;
-- no policies yet: clients cannot read or write until Feature 02

create function public.health_check() returns text
language sql stable set search_path = '' as $$ select 'ok'::text $$;
grant execute on function public.health_check() to anon, authenticated;
