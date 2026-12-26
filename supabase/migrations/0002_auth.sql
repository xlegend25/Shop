create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'staff' check (role in ('owner','staff')),
  active boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create function public.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles
    where user_id = auth.uid() and role = 'owner' and active)
$$;

create policy profiles_read on public.profiles for select to authenticated
  using (user_id = auth.uid() or public.is_owner());
-- only an owner may change roles, and never their own row
create policy profiles_owner_update on public.profiles for update to authenticated
  using (public.is_owner() and user_id <> auth.uid())
  with check (public.is_owner() and user_id <> auth.uid());
create policy branches_owner on public.branches for all to authenticated
  using (public.is_owner()) with check (public.is_owner());

-- new accounts start inactive
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id) values (new.id);
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
insert into public.profiles (user_id) select id from auth.users on conflict do nothing;
