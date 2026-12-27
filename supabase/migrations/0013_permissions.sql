alter table public.profiles add column email text,
  add column perms text[] not null default '{bill,discount,print}'
  check (perms <@ array['bill','discount','edit_price','view_cost','view_profit','view_supplier','add_stock','return','exchange','view_reports','print']);
update public.profiles p set email = u.email from auth.users u where u.id = p.user_id;
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id, email) values (new.id, new.email);
  return new;
end $$;

create function public.has_perm(p text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles
    where user_id = auth.uid() and active and (role = 'owner' or p = any(perms))) $$;

create function public.check_sale_permission() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- an exchange is allowed by the exchange permission alone
  if coalesce(current_setting('app.sale_exchange', true), '') <> '1' and not public.has_perm('bill')
    then raise exception 'Billing is not allowed'; end if;
  if coalesce(current_setting('app.offline', true), '') <> '1' and new.discount_paise > 0 and not public.has_perm('discount') then raise exception 'Discount needs the owner'; end if;
  return new;
end $$;
create trigger sale_permission before insert on public.sales for each row execute function public.check_sale_permission();

create policy cost_perm on public.product_costs for select to authenticated using (public.has_perm('view_cost'));
create policy sup_perm on public.suppliers for select to authenticated using (public.has_perm('view_supplier'));
create policy entry_perm on public.supplier_entries for select to authenticated using (public.has_perm('view_supplier'));
create policy sales_perm on public.sales for select to authenticated
  using (public.has_perm('return') or public.has_perm('exchange'));

create function public.set_price(p_id uuid, p_price bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_perm('edit_price') then raise exception 'Not allowed'; end if;
  if p_price is null or p_price <= 0 then raise exception 'Invalid price'; end if;
  update public.products set sell_price_paise = p_price where id = p_id;
end $$;
revoke execute on function public.set_price(uuid,bigint) from public, anon;
grant execute on function public.set_price(uuid,bigint) to authenticated;
