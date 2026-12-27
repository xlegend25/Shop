create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  mobile text, address text,
  created_at timestamptz not null default now()
);
-- kind: invoice increases dues, payment reduces them. Append-only; correct with a negative amount.
create table public.supplier_entries (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id),
  kind text not null check (kind in ('invoice','payment')),
  amount_paise bigint not null check (amount_paise <> 0),
  reference text,
  entry_date date not null default ((now() at time zone 'Asia/Kolkata')::date),
  client_ref uuid not null unique,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);
create unique index supplier_invoice_once on public.supplier_entries (supplier_id, lower(reference))
  where kind = 'invoice' and amount_paise > 0;

alter table public.suppliers enable row level security;
alter table public.supplier_entries enable row level security;
create policy suppliers_owner on public.suppliers for all to authenticated
  using (public.is_owner()) with check (public.is_owner());
create policy entries_read on public.supplier_entries for select to authenticated using (public.is_owner());
create policy entries_add on public.supplier_entries for insert to authenticated with check (public.is_owner());

create view public.supplier_balances with (security_invoker = true) as
  select s.id, s.name, s.mobile, s.address,
    coalesce(sum(case e.kind when 'invoice' then e.amount_paise else -e.amount_paise end), 0)::bigint as pending_paise
  from public.suppliers s left join public.supplier_entries e on e.supplier_id = s.id
  group by s.id;
