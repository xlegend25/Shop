alter table public.products add column category text, add column size text, add column color text, add column photo_path text,
  add constraint price_positive check (sell_price_paise > 0);
create table public.code_settings (
  id int primary key default 1 check (id = 1),
  digit_map text not null check (digit_map ~ '^[A-Z]{10}$')
);
alter table public.code_settings enable row level security;
create policy code_owner on public.code_settings for all to authenticated using (public.is_owner()) with check (public.is_owner());
create policy p_edit on public.products for update to authenticated using (public.is_owner()) with check (public.is_owner());
revoke all on public.code_settings from anon, authenticated;
grant select, insert, update on public.code_settings to authenticated;
-- stock and barcode cannot be edited directly
grant update (design_no, name, category, size, color, photo_path, sell_price_paise) on public.products to authenticated;

create function public.add_product(p_name text, p_design text, p_qty int, p_cost bigint, p_price bigint) returns bigint
language plpgsql security definer set search_path = '' as $$
declare pid uuid; code bigint;
begin
  if not public.has_perm('add_stock') then raise exception 'Owner only'; end if;
  if coalesce(trim(p_name), '') = '' or p_qty is null or p_qty < 0 or p_cost is null or p_cost <= 0 then raise exception 'Invalid product'; end if;
  insert into public.products (name, design_no, qty, sell_price_paise) values (trim(p_name), p_design, p_qty, p_price)
    returning id, barcode_no into pid, code;
  insert into public.product_costs values (pid, p_cost, null, current_date);
  if p_qty > 0 then insert into public.stock_movements (product_id, delta, reason) values (pid, p_qty, 'opening'); end if;
  return code;
end $$;

create function public.bulk_markup(p_ids uuid[], p_percent numeric) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  if p_percent is null or p_percent < 0 or p_percent > 1000 then raise exception 'Invalid percentage'; end if;
  update public.products p set sell_price_paise = round(c.cost_paise * (100 + p_percent) / 100)
    from public.product_costs c where c.product_id = p.id and p.id = any(p_ids);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.add_product(text,text,int,bigint,bigint), public.bulk_markup(uuid[],numeric) from public, anon;
grant execute on function public.add_product(text,text,int,bigint,bigint), public.bulk_markup(uuid[],numeric) to authenticated;
