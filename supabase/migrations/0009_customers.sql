create table public.credit_repayments (
  id uuid primary key default gen_random_uuid(), customer_id uuid not null references public.customers(id),
  amount_paise bigint not null check (amount_paise > 0), method text not null check (method in ('cash','upi')),
  client_ref uuid not null unique, created_by uuid not null default auth.uid(), created_at timestamptz not null default now());
alter table public.credit_repayments enable row level security;
create policy cr_read on public.credit_repayments for select to authenticated using (public.is_owner());
create policy cu_add on public.customers for insert to authenticated with check (public.is_owner());
create policy cu_edit on public.customers for update to authenticated using (public.is_owner()) with check (public.is_owner());
revoke all on public.credit_repayments from anon, authenticated;
grant select on public.credit_repayments to authenticated;
grant insert, update on public.customers to authenticated;

create view public.customer_balances with (security_invoker = true) as
  select c.id, c.name, c.mobile,
    (coalesce((select sum(p.amount_paise) from public.payments p join public.sales s on s.id = p.sale_id
       where s.customer_id = c.id and p.method = 'credit'), 0)
     - coalesce((select sum(r.amount_paise) from public.credit_repayments r where r.customer_id = c.id), 0))::bigint as due_paise
  from public.customers c;
revoke all on public.customer_balances from anon, authenticated;
grant select on public.customer_balances to authenticated;

create function public.repay_credit(p_customer uuid, p_amount bigint, p_method text, p_ref uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare due bigint;
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  perform 1 from public.customers where id = p_customer for update;
  if not found then raise exception 'Customer not found'; end if;
  if exists (select 1 from public.credit_repayments where client_ref = p_ref) then return; end if;
  select due_paise into due from public.customer_balances where id = p_customer;
  if p_amount is null or p_amount <= 0 or p_amount > due then raise exception 'Amount is more than the due, or invalid'; end if;
  insert into public.credit_repayments (customer_id, amount_paise, method, client_ref) values (p_customer, p_amount, p_method, p_ref);
end $$;
revoke execute on function public.repay_credit(uuid,bigint,text,uuid) from public, anon;
grant execute on function public.repay_credit(uuid,bigint,text,uuid) to authenticated;
