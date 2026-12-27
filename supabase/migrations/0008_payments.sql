create table public.customers (id uuid primary key default gen_random_uuid(), name text not null,
  mobile text not null unique check (mobile ~ '^[0-9]{10}$'), created_at timestamptz not null default now());
alter table public.customers enable row level security;
create policy cu_read on public.customers for select to authenticated using (public.is_owner());
revoke all on public.customers from anon, authenticated;
grant select on public.customers to authenticated;
alter table public.sales add column customer_id uuid references public.customers(id);
alter table public.payments drop constraint payments_method_check,
  add constraint payments_method_check check (method in ('cash','upi','credit'));
alter table public.shop_rules add column upi_id text not null default '', add column shop_name text not null default '';
grant update (upi_id, shop_name) on public.shop_rules to authenticated;

-- p_payments: [{"method": "cash|upi|credit", "amount": paise}]; all or nothing with the sale
create function public.complete_sale_split(p_txn uuid, p_items jsonb, p_bill_discount bigint, p_total bigint,
  p_payments jsonb, p_name text, p_mobile text) returns text
language plpgsql security definer set search_path = '' as $$
declare inv text; sid uuid; cid uuid;
begin
  if not public.is_active() then raise exception 'Not allowed'; end if;
  perform pg_advisory_xact_lock(hashtext(p_txn::text));
  select invoice_no into inv from public.sales where client_txn_id = p_txn and created_by = auth.uid();
  if inv is not null then return inv; end if;
  if p_payments is null or jsonb_array_length(p_payments) = 0
    or exists (select 1 from jsonb_array_elements(p_payments) e where e->>'method' is null
      or e->>'method' not in ('cash','upi','credit') or coalesce((e->>'amount')::bigint, 0) <= 0)
    or (select sum((e->>'amount')::bigint) from jsonb_array_elements(p_payments) e) <> p_total
    then raise exception 'Payments do not match total'; end if;
  if exists (select 1 from jsonb_array_elements(p_payments) e where e->>'method' = 'credit') then
    if coalesce(trim(p_name), '') = '' or coalesce(p_mobile, '') !~ '^[0-9]{10}$'
      then raise exception 'Credit needs customer name and 10 digit mobile'; end if;
  end if;
  if coalesce(p_mobile, '') ~ '^[0-9]{10}$' and coalesce(trim(p_name), '') <> '' then
    insert into public.customers (name, mobile) values (trim(p_name), p_mobile) on conflict (mobile) do nothing;
    select id into cid from public.customers where mobile = p_mobile;
  end if;
  inv := public.complete_sale(p_txn, p_items, p_bill_discount, p_total, 'cash');
  select id into sid from public.sales where client_txn_id = p_txn;
  update public.sales set customer_id = cid where id = sid;
  delete from public.payments where sale_id = sid;
  insert into public.payments (sale_id, method, amount_paise)
    select sid, e->>'method', (e->>'amount')::bigint from jsonb_array_elements(p_payments) e;
  return inv;
end $$;
revoke execute on function public.complete_sale_split(uuid,jsonb,bigint,bigint,jsonb,text,text) from public, anon;
grant execute on function public.complete_sale_split(uuid,jsonb,bigint,bigint,jsonb,text,text) to authenticated;
