create function public.ist(t timestamptz) returns date language sql immutable set search_path = '' as $$ select (t at time zone 'Asia/Kolkata')::date $$;

-- one row per sale (+) or returned line (-); internal use only
create view public.ledger_lines as
  select public.ist(s.created_at) as day, si.product_id, si.qty, si.net_paise as value_paise,
    coalesce(c.cost_paise, 0) * si.qty as cost_paise, 0::bigint as returned_paise
  from public.sale_items si join public.sales s on s.id = si.sale_id left join public.sale_item_costs c on c.sale_item_id = si.id
  union all
  select public.ist(r.created_at), si.product_id, -ri.qty, -ri.value_paise,
    case when ri.condition = 'saleable' then -coalesce(c.cost_paise, 0) * ri.qty else 0 end, ri.value_paise
  from public.return_items ri join public.returns r on r.id = ri.return_id join public.sale_items si on si.id = ri.sale_item_id
    left join public.sale_item_costs c on c.sale_item_id = si.id;
revoke all on public.ledger_lines from public, anon, authenticated;

create function public.report(p_kind text, p_from date, p_to date) returns json
language plpgsql security definer set search_path = '' as $$
declare q text; out json; need text;
begin
  need := case when p_kind = 'profit' then 'view_profit' when p_kind = 'stock_value' then 'view_cost'
    when p_kind in ('purchases','suppliers') then 'view_supplier' else 'view_reports' end;
  if not public.has_perm('view_reports') or not public.has_perm(need) then raise exception 'Not allowed'; end if;
  q := case p_kind
    when 'daily' then $q$select day, sum(value_paise + returned_paise) sales_paise, sum(returned_paise) returns_paise, sum(value_paise) net_paise from public.ledger_lines where day between $1 and $2 group by day order by day$q$
    when 'monthly' then $q$select to_char(day,'YYYY-MM') as month, sum(value_paise) net_paise from public.ledger_lines where day between $1 and $2 group by 1 order by 1$q$
    when 'yearly' then $q$select to_char(day,'YYYY') as year, sum(value_paise) net_paise from public.ledger_lines where day between $1 and $2 group by 1 order by 1$q$
    when 'products' then $q$select p.barcode_no, p.name, sum(l.qty) qty, sum(l.value_paise) net_paise from public.ledger_lines l join public.products p on p.id = l.product_id where l.day between $1 and $2 group by p.id order by 4 desc$q$
    when 'profit' then $q$select day, sum(value_paise) net_paise, sum(cost_paise) cost_paise, sum(value_paise - cost_paise) profit_paise from public.ledger_lines where day between $1 and $2 group by day order by day$q$
    when 'purchases' then $q$select e.entry_date, s.name, e.reference, e.amount_paise from public.supplier_entries e join public.suppliers s on s.id = e.supplier_id where e.kind = 'invoice' and e.entry_date between $1 and $2 order by 1$q$
    when 'stock_value' then $q$select p.barcode_no, p.name, p.qty, p.qty * c.cost_paise as cost_paise, p.qty * p.sell_price_paise as selling_paise from public.products p join public.product_costs c on c.product_id = p.id where p.qty > 0 order by 1$q$
    when 'low_stock' then $q$select barcode_no, name, qty from public.products where qty <= 2 order by qty, 1$q$
    when 'dead_stock' then $q$select p.barcode_no, p.name, p.qty from public.products p where p.qty > 0 and public.ist(p.created_at) <= $2 and not exists (select 1 from public.ledger_lines l where l.product_id = p.id and l.qty > 0 and l.day between $1 and $2) order by 1$q$
    when 'suppliers' then $q$select name, pending_paise from public.supplier_balances order by 2 desc$q$
    when 'credit' then $q$select name, mobile, due_paise from public.customer_balances where due_paise <> 0 order by 3 desc$q$
    when 'returns' then $q$select public.ist(r.created_at) as day, s.invoice_no, r.reason, r.refund_paise, r.credit_adjust_paise from public.returns r join public.sales s on s.id = r.sale_id where r.exchange_sale_id is null and public.ist(r.created_at) between $1 and $2 order by 1$q$
    when 'exchanges' then $q$select public.ist(r.created_at) as day, s.invoice_no as old_bill, n.invoice_no as new_bill, n.total_paise, r.refund_paise from public.returns r join public.sales s on s.id = r.sale_id join public.sales n on n.id = r.exchange_sale_id where public.ist(r.created_at) between $1 and $2 order by 1$q$
    when 'payments' then $q$select method, sum(received) received_paise, sum(refunded) refunded_paise from (
        select p.method, p.amount_paise received, 0 refunded, public.ist(s.created_at) d from public.payments p join public.sales s on s.id = p.sale_id
        union all select method, amount_paise, 0, public.ist(created_at) from public.credit_repayments
        union all select method, 0, refund_paise, public.ist(created_at) from public.returns) x where d between $1 and $2 group by method order by 1$q$
  end;
  if q is null or p_from is null or p_to is null then raise exception 'Invalid report'; end if;
  execute 'select coalesce(json_agg(row_to_json(t)), ''[]'') from (' || q || ') t' into out using p_from, p_to;
  return out;
end $$;

create function public.dashboard() returns json
language plpgsql security definer set search_path = '' as $$
declare today date := public.ist(now()); money boolean := public.has_perm('view_reports'); owner boolean := public.is_owner();
begin
  if not public.is_active() then raise exception 'Not allowed'; end if;
  return json_build_object(
    'stock', (select coalesce(sum(qty), 0) from public.products),
    'low_stock', (select count(*) from public.products where qty <= 2),
    'sales', case when money then (select coalesce(sum(value_paise), 0) from public.ledger_lines where day = today) end,
    'profit', case when public.has_perm('view_profit') then (select coalesce(sum(value_paise - cost_paise), 0) from public.ledger_lines where day = today) end,
    'credit', case when owner then (select coalesce(sum(greatest(due_paise, 0)), 0) from public.customer_balances) end,
    'supplier_paid', case when owner then (select coalesce(sum(amount_paise), 0) from public.supplier_entries where kind = 'payment' and entry_date >= date_trunc('month', today)) end,
    'returns_today', case when money then (select count(*) from public.returns where public.ist(created_at) = today) end,
    'recent', case when money then (select coalesce(json_agg(x), '[]') from (select invoice_no, total_paise from public.sales order by created_at desc limit 5) x) end,
    'months', case when money then (select coalesce(json_agg(x), '[]') from (select to_char(day,'YYYY-MM') as month, sum(value_paise) as net from public.ledger_lines where day >= date_trunc('month', today) - interval '5 months' group by 1 order by 1) x) end);
end $$;
revoke execute on function public.report(text,date,date), public.dashboard() from public, anon;
grant execute on function public.report(text,date,date), public.dashboard() to authenticated;
