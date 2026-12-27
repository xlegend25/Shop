alter table public.shop_rules add column exchange_refund boolean not null default false;
grant update (exchange_refund) on public.shop_rules to authenticated;
alter table public.returns add column exchange_sale_id uuid references public.sales(id);
alter table public.payments drop constraint payments_method_check,
  add constraint payments_method_check check (method in ('cash','upi','credit','exchange'));

-- p_old: create_return items. p_new: complete_sale items. p_surplus: 'store', or 'cash'/'upi' if the owner allows
create function public.create_exchange(p_ref uuid, p_sale uuid, p_old jsonb, p_new jsonb, p_new_total bigint,
  p_method text, p_surplus text, p_name text, p_mobile text) returns text
language plpgsql security definer set search_path = '' as $$
declare inv text; value bigint; applied bigint; surplus bigint; cid uuid; nid uuid; rid uuid;
begin
  if not public.is_active() then raise exception 'Not allowed'; end if;
  perform pg_advisory_xact_lock(hashtext(p_ref::text));
  select s.invoice_no into inv from public.returns t join public.sales s on s.id = t.exchange_sale_id where t.client_ref = p_ref;
  if inv is not null then return inv; end if;
  if p_surplus is null or p_surplus not in ('store','cash','upi') then raise exception 'Choose what to do with the balance'; end if;
  perform set_config('app.exchange', '1', true);
  value := public.create_return(p_ref, p_sale, p_old, 'Exchange', 'cash');
  perform set_config('app.exchange', '', true);
  perform set_config('app.sale_exchange', '1', true);
  inv := public.complete_sale(p_ref, p_new, 0, p_new_total, p_method);
  perform set_config('app.sale_exchange', '', true);
  select id into nid from public.sales where client_txn_id = p_ref;
  select customer_id into cid from public.sales where id = p_sale;
  select id into rid from public.returns where client_ref = p_ref;
  applied := least(value, p_new_total);
  surplus := value - applied;
  if surplus > 0 and p_surplus = 'store' then
    if cid is null then
      if coalesce(trim(p_name), '') = '' or coalesce(p_mobile, '') !~ '^[0-9]{10}$' then raise exception 'Store credit needs customer name and mobile'; end if;
      insert into public.customers (name, mobile) values (trim(p_name), p_mobile) on conflict (mobile) do nothing;
      select id into cid from public.customers where mobile = p_mobile;
      update public.sales set customer_id = cid where id = p_sale;
    end if;
  elsif surplus > 0 and not public.is_owner() and not (select exchange_refund from public.shop_rules where id = 1) then
    raise exception 'Money refund on exchange needs the owner';
  end if;
  update public.returns set exchange_sale_id = nid,
    refund_paise = case when p_surplus = 'store' then 0 else surplus end,
    credit_adjust_paise = credit_adjust_paise + case when p_surplus = 'store' then surplus else 0 end,
    method = case when p_surplus = 'upi' then 'upi' else 'cash' end
    where id = rid;
  update public.sales set customer_id = cid where id = nid;
  delete from public.payments where sale_id = nid;
  insert into public.payments (sale_id, method, amount_paise)
    select nid, m, a from (values ('exchange', applied), (p_method, p_new_total - applied)) v(m, a) where a > 0;
  return inv;
end $$;
revoke execute on function public.create_exchange(uuid,uuid,jsonb,jsonb,bigint,text,text,text,text) from public, anon;
grant execute on function public.create_exchange(uuid,uuid,jsonb,jsonb,bigint,text,text,text,text) to authenticated;
