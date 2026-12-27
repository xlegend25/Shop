create function public.is_active() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where user_id = auth.uid() and active) $$;

alter table public.products add column min_price_paise bigint check (min_price_paise >= 0);
grant update (min_price_paise) on public.products to authenticated;
create policy p_staff_read on public.products for select to authenticated using (public.is_active());

create table public.shop_rules (id int primary key default 1 check (id = 1),
  staff_discount boolean not null default false, max_discount_pct numeric not null default 0 check (max_discount_pct between 0 and 100),
  last_invoice int not null default 0);
insert into public.shop_rules default values;
create table public.sales (id uuid primary key default gen_random_uuid(), invoice_no text not null unique,
  client_txn_id uuid not null unique, subtotal_paise bigint not null, discount_paise bigint not null,
  total_paise bigint not null, created_by uuid not null, created_at timestamptz not null default now());
create table public.sale_items (id uuid primary key default gen_random_uuid(), sale_id uuid not null references public.sales(id),
  product_id uuid not null references public.products(id), qty int not null check (qty > 0),
  list_price_paise bigint not null, net_paise bigint not null check (net_paise >= 0));
create table public.sale_item_costs (sale_item_id uuid primary key references public.sale_items(id), cost_paise bigint not null);
create table public.payments (id uuid primary key default gen_random_uuid(), sale_id uuid not null references public.sales(id),
  method text not null check (method in ('cash','upi')), amount_paise bigint not null);

alter table public.shop_rules enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.sale_item_costs enable row level security;
alter table public.payments enable row level security;
create policy r_read on public.shop_rules for select to authenticated using (public.is_active());
create policy r_edit on public.shop_rules for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy s_read on public.sales for select to authenticated using (public.is_owner() or (public.is_active() and created_by = auth.uid()));
create policy si_read on public.sale_items for select to authenticated using (exists (select 1 from public.sales s where s.id = sale_id));
create policy pay_read on public.payments for select to authenticated using (exists (select 1 from public.sales s where s.id = sale_id));
create policy sic_read on public.sale_item_costs for select to authenticated using (public.is_owner());
revoke all on public.shop_rules, public.sales, public.sale_items, public.sale_item_costs, public.payments from anon, authenticated;
grant select on public.shop_rules, public.sales, public.sale_items, public.sale_item_costs, public.payments to authenticated;
grant update (staff_discount, max_discount_pct) on public.shop_rules to authenticated;

-- p_items: [{"id": uuid, "qty": n, "price": unit price in paise}]
create function public.complete_sale(p_txn uuid, p_items jsonb, p_bill_discount bigint, p_total bigint, p_method text)
returns text language plpgsql security definer set search_path = '' as $$
declare r public.shop_rules; p public.products; i record; owner boolean := public.is_owner(); off boolean := coalesce(current_setting('app.offline', true), '') = '1';
  sid uuid; item uuid; inv text; subtotal bigint := 0; after_items bigint := 0; total bigint; left_disc bigint; left_base bigint; share bigint; line bigint;
begin
  if not public.is_active() then raise exception 'Not allowed'; end if;
  perform pg_advisory_xact_lock(hashtext(p_txn::text));
  select invoice_no into inv from public.sales where client_txn_id = p_txn and created_by = auth.uid();
  if inv is not null then return inv; end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then raise exception 'Cart is empty'; end if;
  if (select count(*) <> count(distinct e->>'id') from jsonb_array_elements(p_items) e) then raise exception 'Repeated product'; end if;

  -- lock products in a fixed order so two counters cannot sell the same piece
  for i in select (e->>'id')::uuid id, (e->>'qty')::int qty, (e->>'price')::bigint price from jsonb_array_elements(p_items) e order by 1 loop
    select * into p from public.products where id = i.id for update;
    if p.id is null or p.sell_price_paise is null then raise exception 'Product missing or not priced'; end if;
    if i.qty is null or i.qty < 1 or i.price is null or i.price < 0 then raise exception 'Invalid quantity or price'; end if;
    if not off and p.qty < i.qty then raise exception 'Not enough stock for %', p.barcode_no; end if;
    if not off and not owner and i.price > p.sell_price_paise then raise exception 'Price above selling price'; end if;
    subtotal := subtotal + p.sell_price_paise * i.qty;
    after_items := after_items + i.price * i.qty;
  end loop;
  if p_bill_discount is null or p_bill_discount < 0 or p_bill_discount > after_items then raise exception 'Invalid discount'; end if;
  total := after_items - p_bill_discount;
  if total <> p_total then raise exception 'Prices changed. Check the bill again'; end if;
  if p_method is null or p_method not in ('cash','upi') then raise exception 'Choose payment method'; end if;

  update public.shop_rules set last_invoice = last_invoice + 1 where id = 1 returning * into r;
  if not off and not owner and total < subtotal and (not r.staff_discount or (subtotal - total) * 100 > subtotal * r.max_discount_pct)
    then raise exception 'Discount needs the owner'; end if;
  inv := 'INV-' || lpad(r.last_invoice::text, 6, '0');
  insert into public.sales (invoice_no, client_txn_id, subtotal_paise, discount_paise, total_paise, created_by)
    values (inv, p_txn, subtotal, subtotal - total, total, auth.uid()) returning id into sid;

  left_disc := p_bill_discount; left_base := after_items;
  for i in select (e->>'id')::uuid id, (e->>'qty')::int qty, (e->>'price')::bigint price from jsonb_array_elements(p_items) e order by 1 loop
    select * into p from public.products where id = i.id;
    line := i.price * i.qty;
    share := case when left_base = 0 then 0 else round(left_disc::numeric * line / left_base) end;
    left_disc := left_disc - share; left_base := left_base - line;
    if not off and not owner and line - share < coalesce(p.min_price_paise, 0) * i.qty then raise exception 'Below minimum price for %', p.barcode_no; end if;
    insert into public.sale_items (sale_id, product_id, qty, list_price_paise, net_paise)
      values (sid, p.id, i.qty, p.sell_price_paise, line - share) returning id into item;
    insert into public.sale_item_costs select item, cost_paise from public.product_costs where product_id = p.id;
    update public.products set qty = qty - i.qty where id = p.id;
    insert into public.stock_movements (product_id, delta, reason, ref_id) values (p.id, -i.qty, 'sale', sid);
  end loop;
  insert into public.payments (sale_id, method, amount_paise) values (sid, p_method, total);
  return inv;
end $$;
revoke execute on function public.complete_sale(uuid,jsonb,bigint,bigint,text) from public, anon;
grant execute on function public.complete_sale(uuid,jsonb,bigint,bigint,text) to authenticated;
