alter table public.sales add column sync_note text;
create function public.sync_offline_sale(p_txn uuid, p_items jsonb, p_total bigint, p_method text) returns text
language plpgsql security definer set search_path = '' as $$
declare inv text; note text;
begin
  if not public.has_perm('bill') then raise exception 'Billing is not allowed'; end if;
  perform pg_advisory_xact_lock(hashtext(p_txn::text));
  select invoice_no into inv from public.sales where client_txn_id = p_txn and created_by = auth.uid();
  if inv is not null then return inv; end if;
  -- the money is already collected, so record the sale and flag anything unusual for the owner
  perform set_config('app.offline', '1', true);
  inv := public.complete_sale(p_txn, p_items, 0, p_total, p_method);
  perform set_config('app.offline', '', true);
  select concat_ws('; ',
    case when bool_or(p.qty < 0) then 'Stock shortage' end,
    case when bool_or(si.net_paise <> si.list_price_paise * si.qty) then 'Price differs from current price' end)
    into note from public.sales s join public.sale_items si on si.sale_id = s.id join public.products p on p.id = si.product_id
    where s.client_txn_id = p_txn;
  update public.sales set sync_note = nullif(note, '') where client_txn_id = p_txn;
  return inv;
end $$;
revoke execute on function public.sync_offline_sale(uuid,jsonb,bigint,text) from public, anon;
grant execute on function public.sync_offline_sale(uuid,jsonb,bigint,text) to authenticated;
