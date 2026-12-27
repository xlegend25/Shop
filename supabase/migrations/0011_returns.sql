alter table public.shop_rules add column staff_returns boolean not null default false,
  add column staff_exchanges boolean not null default false,
  add column return_days int not null default 7 check (return_days >= 0);
grant update (return_days) on public.shop_rules to authenticated;
create table public.returns (id uuid primary key default gen_random_uuid(), sale_id uuid not null references public.sales(id),
  client_ref uuid not null unique, reason text not null, refund_paise bigint not null, credit_adjust_paise bigint not null,
  method text not null check (method in ('cash','upi')), created_by uuid not null, created_at timestamptz not null default now());
create table public.return_items (id uuid primary key default gen_random_uuid(), return_id uuid not null references public.returns(id),
  sale_item_id uuid not null references public.sale_items(id), qty int not null check (qty > 0), value_paise bigint not null,
  condition text not null check (condition in ('saleable','damaged')));
alter table public.returns enable row level security;
alter table public.return_items enable row level security;
create policy rt_read on public.returns for select to authenticated using (exists (select 1 from public.sales s where s.id = sale_id));
create policy rti_read on public.return_items for select to authenticated using (exists (select 1 from public.returns r where r.id = return_id));
revoke all on public.returns, public.return_items from anon, authenticated;
grant select on public.returns, public.return_items to authenticated;

create or replace view public.customer_balances with (security_invoker = true) as
  select c.id, c.name, c.mobile,
    (coalesce((select sum(p.amount_paise) from public.payments p join public.sales s on s.id = p.sale_id
       where s.customer_id = c.id and p.method = 'credit'), 0)
     - coalesce((select sum(r.amount_paise) from public.credit_repayments r where r.customer_id = c.id), 0)
     - coalesce((select sum(t.credit_adjust_paise) from public.returns t join public.sales s on s.id = t.sale_id
       where s.customer_id = c.id), 0))::bigint as due_paise
  from public.customers c;

-- p_items: [{"id": sale_item uuid, "qty": n, "condition": "saleable|damaged"}]
create function public.create_return(p_ref uuid, p_sale uuid, p_items jsonb, p_reason text, p_method text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare s public.sales; r public.shop_rules; si public.sale_items; i record; owner boolean := public.is_owner();
  rid uuid; done int; val bigint; total bigint := 0; due bigint := 0; adjust bigint := 0;
begin
  if not public.is_active() then raise exception 'Not allowed'; end if;
  select * into r from public.shop_rules where id = 1;
  if not public.has_perm(case when coalesce(current_setting('app.exchange', true), '') = '1' then 'exchange' else 'return' end)
    then raise exception 'Return needs the owner'; end if;
  select * into s from public.sales where id = p_sale for update;
  if s.id is null then raise exception 'Bill not found'; end if;
  select refund_paise into val from public.returns where client_ref = p_ref;
  if found then return val; end if;
  if not owner and s.created_at < now() - make_interval(days => r.return_days) then raise exception 'Return period is over'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Reason is required'; end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then raise exception 'Select items'; end if;
  if (select count(*) <> count(distinct e->>'id') from jsonb_array_elements(p_items) e) then raise exception 'Repeated item'; end if;
  insert into public.returns (sale_id, client_ref, reason, refund_paise, credit_adjust_paise, method, created_by)
    values (p_sale, p_ref, trim(p_reason), 0, 0, p_method, auth.uid()) returning id into rid;
  for i in select (e->>'id')::uuid id, (e->>'qty')::int qty, e->>'condition' cond from jsonb_array_elements(p_items) e loop
    select * into si from public.sale_items where id = i.id and sale_id = p_sale;
    select coalesce(sum(qty), 0) into done from public.return_items where sale_item_id = i.id;
    if si.id is null or i.qty is null or i.qty < 1 or done + i.qty > si.qty then raise exception 'Return quantity is more than sold'; end if;
    -- cumulative rounding, so all partial returns add up to exactly what was paid
    val := round(si.net_paise::numeric * (done + i.qty) / si.qty) - round(si.net_paise::numeric * done / si.qty);
    total := total + val;
    insert into public.return_items (return_id, sale_item_id, qty, value_paise, condition) values (rid, i.id, i.qty, val, i.cond);
    if i.cond = 'saleable' then
      update public.products set qty = qty + i.qty where id = si.product_id;
      insert into public.stock_movements (product_id, delta, reason, ref_id) values (si.product_id, i.qty, 'return', rid);
    end if;
  end loop;
  -- unpaid udhaar is reduced first; only the rest is paid back
  if s.customer_id is not null and exists (select 1 from public.payments where sale_id = p_sale and method = 'credit') then
    perform 1 from public.customers where id = s.customer_id for update;
    select due_paise into due from public.customer_balances where id = s.customer_id;
    adjust := least(total, greatest(due, 0));
  end if;
  update public.returns set refund_paise = total - adjust, credit_adjust_paise = adjust where id = rid;
  return total - adjust;
end $$;
revoke execute on function public.create_return(uuid,uuid,jsonb,text,text) from public, anon;
grant execute on function public.create_return(uuid,uuid,jsonb,text,text) to authenticated;
