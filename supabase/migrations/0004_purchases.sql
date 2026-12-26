create table public.products (
  id uuid primary key default gen_random_uuid(),
  barcode_no bigint generated always as identity (start with 10001) unique,
  design_no text, name text not null,
  qty int not null default 0, sell_price_paise bigint,
  created_at timestamptz not null default now()
);
create table public.product_costs (
  product_id uuid primary key references public.products(id),
  cost_paise bigint not null, supplier_id uuid references public.suppliers(id), purchase_date date
);
create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id),
  delta int not null, reason text not null, ref_id uuid,
  created_at timestamptz not null default now()
);
create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id),
  invoice_no text not null, file_path text not null, file_hash text not null unique,
  gst_paise bigint not null default 0, discount_paise bigint not null default 0,
  round_off_paise bigint not null default 0, total_paise bigint not null default 0,
  total_qty int not null default 0,
  status text not null default 'draft' check (status in ('draft','approved')),
  created_at timestamptz not null default now()
);
create table public.purchase_lines (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchases(id),
  serial int not null, design_no text, name text not null,
  bill_qty int not null check (bill_qty >= 0), rate_paise bigint not null check (rate_paise >= 0),
  amount_paise bigint not null, actual_qty int check (actual_qty >= 0),
  verified boolean not null default false
);

alter table public.products enable row level security;
alter table public.product_costs enable row level security;
alter table public.stock_movements enable row level security;
alter table public.purchases enable row level security;
alter table public.purchase_lines enable row level security;
create policy p_read on public.products for select to authenticated using (public.is_owner());
create policy c_read on public.product_costs for select to authenticated using (public.is_owner());
create policy m_read on public.stock_movements for select to authenticated using (public.is_owner());
create policy pu_read on public.purchases for select to authenticated using (public.is_owner());
create policy pu_add on public.purchases for insert to authenticated with check (public.is_owner() and status = 'draft');
create policy pu_edit on public.purchases for update to authenticated
  using (public.is_owner() and status = 'draft') with check (public.is_owner() and status = 'draft');
create policy l_read on public.purchase_lines for select to authenticated using (public.is_owner());
create policy l_write on public.purchase_lines for all to authenticated
  using (public.is_owner() and exists (select 1 from public.purchases p where p.id = purchase_id and p.status = 'draft'))
  with check (public.is_owner() and exists (select 1 from public.purchases p where p.id = purchase_id and p.status = 'draft'));

insert into storage.buckets (id, name, public) values ('bills', 'bills', false) on conflict do nothing;
create policy bills_add on storage.objects for insert to authenticated with check (bucket_id = 'bills' and public.is_owner());
create policy bills_read on storage.objects for select to authenticated using (bucket_id = 'bills' and public.is_owner());

create function public.approve_purchase(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.purchases; l public.purchase_lines; pid uuid;
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  select * into p from public.purchases where id = p_id for update;
  if p.id is null or p.status <> 'draft' then raise exception 'Purchase missing or already approved'; end if;
  if not exists (select 1 from public.purchase_lines where purchase_id = p_id) then raise exception 'No lines'; end if;
  if exists (select 1 from public.purchase_lines where purchase_id = p_id
      and (not verified or actual_qty is null or bill_qty * rate_paise <> amount_paise))
    then raise exception 'Every line must be correct and verified'; end if;
  if (select sum(bill_qty) <> p.total_qty
        or sum(amount_paise) - p.discount_paise + p.gst_paise + p.round_off_paise <> p.total_paise
      from public.purchase_lines where purchase_id = p_id)
    then raise exception 'Bill totals do not match'; end if;
  for l in select * from public.purchase_lines where purchase_id = p_id and actual_qty > 0 order by serial loop
    insert into public.products (design_no, name, qty) values (l.design_no, l.name, l.actual_qty) returning id into pid;
    insert into public.product_costs values (pid, l.rate_paise, p.supplier_id, current_date);
    insert into public.stock_movements (product_id, delta, reason, ref_id) values (pid, l.actual_qty, 'purchase', p_id);
  end loop;
  insert into public.supplier_entries (supplier_id, kind, amount_paise, reference, client_ref)
    values (p.supplier_id, 'invoice', p.total_paise, p.invoice_no, p.id);
  update public.purchases set status = 'approved' where id = p_id;
end $$;
revoke execute on function public.approve_purchase(uuid) from public, anon;
grant execute on function public.approve_purchase(uuid) to authenticated;
