create table public.audit_log (
  id bigint generated always as identity primary key, at timestamptz not null default now(),
  user_id uuid, table_name text not null, action text not null, before jsonb, after jsonb);
alter table public.audit_log enable row level security;
create policy audit_read on public.audit_log for select to authenticated using (public.is_owner());
revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;

create function public.audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare b jsonb; a jsonb;
begin
  if tg_op <> 'INSERT' then b := to_jsonb(old) - 'logo'; end if;
  if tg_op <> 'DELETE' then a := to_jsonb(new) - 'logo'; end if;
  -- quantity and invoice counter changes are already recorded by stock movements and sales
  if tg_op = 'UPDATE' and (b - 'qty' - 'last_invoice') = (a - 'qty' - 'last_invoice') then return new; end if;
  insert into public.audit_log (user_id, table_name, action, before, after) values (auth.uid(), tg_table_name, tg_op, b, a);
  return coalesce(new, old);
end $$;
do $$
declare t text;
begin
  foreach t in array array['profiles','shop_rules','code_settings','suppliers','supplier_entries','products','product_costs',
    'purchases','purchase_lines','sales','payments','returns','credit_repayments','customers','branches'] loop
    execute format('create trigger audit_%s after insert or update or delete on public.%I for each row execute function public.audit()', t, t);
  end loop;
end $$;

create function public.export_all() returns json language plpgsql security definer set search_path = '' as $$
declare t text; part json; out jsonb := '{}';
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  foreach t in array array['branches','profiles','shop_rules','code_settings','suppliers','supplier_entries','customers','products',
    'product_costs','stock_movements','purchases','purchase_lines','sales','sale_items','sale_item_costs','payments','returns',
    'return_items','credit_repayments','audit_log'] loop
    execute format('select coalesce(json_agg(x), ''[]'') from public.%I x', t) into part;
    out := out || jsonb_build_object(t, part);
  end loop;
  return out::json;
end $$;
revoke execute on function public.export_all() from public, anon;
grant execute on function public.export_all() to authenticated;
