-- explicit API privileges; row-level security still applies on top
revoke all on all tables in schema public from anon, authenticated;
grant select, insert, update, delete on public.branches, public.purchase_lines to authenticated;
grant select, insert, update on public.suppliers, public.purchases to authenticated;
grant select, insert on public.supplier_entries to authenticated;
grant select, update on public.profiles to authenticated;
grant select on public.supplier_balances, public.products, public.product_costs, public.stock_movements to authenticated;
