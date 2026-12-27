begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'owner@test.local'),
  ('00000000-0000-0000-0000-000000000002', 'staff@test.local');
update public.profiles set role = 'owner', active = true where user_id = '00000000-0000-0000-0000-000000000001';
update public.profiles set active = true where user_id = '00000000-0000-0000-0000-000000000002';

-- owner: supplier, purchase, approval
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
insert into public.suppliers (id, name) values ('10000000-0000-0000-0000-000000000001', 'Test');
insert into public.purchases (id, supplier_id, invoice_no, file_path, file_hash, total_qty, total_paise)
  values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'B1', 'x', 'h1', 3, 570000);
insert into public.purchase_lines (purchase_id, serial, name, bill_qty, rate_paise, amount_paise, actual_qty, verified)
  values ('20000000-0000-0000-0000-000000000001', 1, 'Kurti', 3, 190000, 570000, 2, true);
select public.approve_purchase('20000000-0000-0000-0000-000000000001');
do $$ begin
  assert (select qty = 2 and barcode_no >= 10001 from public.products), 'stock or barcode wrong';
  assert (select pending_paise = 570000 from public.supplier_balances), 'balance wrong';
  begin
    perform public.approve_purchase('20000000-0000-0000-0000-000000000001');
    raise exception 'DOUBLE_APPROVAL';
  exception when others then
    assert sqlerrm <> 'DOUBLE_APPROVAL', 'approved twice';
  end;
end $$;

-- staff: no private data, no self-promotion, no approval
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
update public.profiles set role = 'owner' where user_id = '00000000-0000-0000-0000-000000000002';
do $$ begin
  assert (select role = 'staff' from public.profiles), 'staff changed role or sees other profiles';
  assert not exists (select 1 from public.suppliers), 'staff sees suppliers';
  assert not exists (select 1 from public.supplier_balances), 'staff sees balances';
  assert not exists (select 1 from public.product_costs), 'staff sees cost';
  begin
    insert into public.suppliers (name) values ('bad');
    raise exception 'STAFF_WRITE';
  exception when others then
    assert sqlerrm <> 'STAFF_WRITE', 'staff can add supplier';
  end;
end $$;
-- products: owner adds and marks up; staff cannot
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select public.add_product('Saree', 'D1', 3, 190000, null);
select public.bulk_markup(array(select id from public.products where name = 'Saree'), 20);
insert into public.code_settings (digit_map) values ('ZFIRSTNOQE');
do $$ begin assert (select sell_price_paise = 228000 from public.products where name = 'Saree'), 'markup wrong'; end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$ begin
  assert not exists (select 1 from public.code_settings), 'staff sees code letters';
  begin
    perform public.add_product('x', '', 1, 100, null);
    raise exception 'STAFF_ADD';
  exception when others then
    assert sqlerrm <> 'STAFF_ADD', 'staff can add product';
  end;
end $$;
-- billing by staff: totals, stock, duplicate submit, discount and oversell rules
do $$
declare pid uuid; t uuid := gen_random_uuid(); a text; j jsonb;
begin
  select id into pid from public.products where name = 'Saree';
  j := jsonb_build_array(jsonb_build_object('id', pid, 'qty', 2, 'price', 228000));
  a := public.complete_sale(t, j, 0, 456000, 'cash');
  assert a = public.complete_sale(t, j, 0, 456000, 'cash'), 'duplicate created';
  assert (select qty = 1 from public.products where id = pid), 'stock wrong';
  assert (select count(*) = 1 from public.sales), 'sale count wrong';
  assert not exists (select 1 from public.sale_item_costs), 'staff sees sale cost';
  begin
    perform public.complete_sale(gen_random_uuid(), j, 0, 456000, 'cash');
    raise exception 'OVERSOLD';
  exception when others then assert sqlerrm like 'Not enough stock%', sqlerrm;
  end;
  begin
    perform public.complete_sale(gen_random_uuid(), jsonb_build_array(jsonb_build_object('id', pid, 'qty', 1, 'price', 100000)), 0, 100000, 'cash');
    raise exception 'DISCOUNTED';
  exception when others then assert sqlerrm = 'Discount needs the owner', sqlerrm;
  end;
end $$;
-- mixed payment with credit
do $$
declare j jsonb; good jsonb := '[{"method":"cash","amount":100000},{"method":"upi","amount":100000},{"method":"credit","amount":28000}]';
begin
  select jsonb_build_array(jsonb_build_object('id', id, 'qty', 1, 'price', 228000)) into j from public.products where name = 'Saree';
  begin
    perform public.complete_sale_split(gen_random_uuid(), j, 0, 228000, '[{"method":"cash","amount":1}]', '', '');
    raise exception 'BAD_SUM';
  exception when others then assert sqlerrm = 'Payments do not match total', sqlerrm;
  end;
  begin
    perform public.complete_sale_split(gen_random_uuid(), j, 0, 228000, good, '', '');
    raise exception 'NO_CUSTOMER';
  exception when others then assert sqlerrm like 'Credit needs%', sqlerrm;
  end;
  perform public.complete_sale_split(gen_random_uuid(), j, 0, 228000, good, 'Asha', '9999999999');
  assert (select sum(amount_paise) = 228000 and count(*) = 3 from public.payments p join public.sales s on s.id = p.sale_id where s.total_paise = 228000), 'payments wrong';
  assert not exists (select 1 from public.customers), 'staff can browse customers';
end $$;
-- credit repayment: owner only, no overpayment, no duplicate
do $$ begin
  begin
    perform public.repay_credit(gen_random_uuid(), 100, 'cash', gen_random_uuid());
    raise exception 'STAFF_REPAY';
  exception when others then assert sqlerrm = 'Owner only', sqlerrm;
  end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$
declare c uuid; ref uuid := gen_random_uuid();
begin
  select id into c from public.customers where mobile = '9999999999';
  assert (select due_paise = 28000 from public.customer_balances where id = c), 'due wrong';
  perform public.repay_credit(c, 10000, 'cash', ref);
  perform public.repay_credit(c, 10000, 'cash', ref);
  assert (select due_paise = 18000 from public.customer_balances where id = c), 'repayment wrong';
  begin
    perform public.repay_credit(c, 999999, 'cash', gen_random_uuid());
    raise exception 'OVERPAID';
  exception when others then assert sqlerrm like 'Amount is more%', sqlerrm;
  end;
end $$;
-- returns: refund paid value, reduce udhaar first, no second return
do $$
declare s uuid; j jsonb; ref uuid := gen_random_uuid();
begin
  select sa.id into s from public.sales sa where sa.customer_id is not null;
  select jsonb_build_array(jsonb_build_object('id', id, 'qty', 1, 'condition', 'saleable')) into j from public.sale_items where sale_id = s;
  assert public.create_return(ref, s, j, 'size', 'cash') = 210000, 'refund wrong';
  assert public.create_return(ref, s, j, 'size', 'cash') = 210000, 'duplicate changed';
  assert (select due_paise = 0 from public.customer_balances where mobile = '9999999999'), 'udhaar not reduced';
  assert (select qty = 1 from public.products where name = 'Saree'), 'not restocked';
  begin
    perform public.create_return(gen_random_uuid(), s, j, 'again', 'cash');
    raise exception 'TWICE';
  exception when others then assert sqlerrm like 'Return quantity%', sqlerrm;
  end;
end $$;
-- exchange for a cheaper item: balance becomes store credit, no duplicate
do $$
declare s uuid; old jsonb; new jsonb; ref uuid := gen_random_uuid(); inv text;
begin
  perform public.add_product('Top', 'T1', 2, 50000, 100000);
  select sale_id into s from public.sale_items where qty = 2;
  select jsonb_build_array(jsonb_build_object('id', id, 'qty', 1, 'condition', 'saleable')) into old from public.sale_items where sale_id = s;
  select jsonb_build_array(jsonb_build_object('id', id, 'qty', 1, 'price', 100000)) into new from public.products where name = 'Top';
  inv := public.create_exchange(ref, s, old, new, 100000, 'cash', 'store', 'Meena', '8888888888');
  assert inv = public.create_exchange(ref, s, old, new, 100000, 'cash', 'store', 'Meena', '8888888888'), 'duplicate exchange';
  assert (select due_paise = -128000 from public.customer_balances where mobile = '8888888888'), 'store credit wrong';
  assert (select qty = 2 from public.products where name = 'Saree') and (select qty = 1 from public.products where name = 'Top'), 'stock wrong';
  assert (select p.method = 'exchange' and p.amount_paise = 100000 from public.payments p join public.sales sa on sa.id = p.sale_id where sa.invoice_no = inv), 'payment wrong';
end $$;
-- permissions: enforced in the database, staff cannot grant themselves
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
update public.profiles set perms = '{view_cost}' where user_id = '00000000-0000-0000-0000-000000000002';
do $$ begin
  assert not exists (select 1 from public.product_costs), 'staff granted itself';
  begin
    perform public.create_return(gen_random_uuid(), gen_random_uuid(), '[]', 'x', 'cash');
    raise exception 'STAFF_RETURN';
  exception when others then assert sqlerrm = 'Return needs the owner', sqlerrm;
  end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
update public.profiles set perms = '{view_cost}' where user_id = '00000000-0000-0000-0000-000000000002';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$ begin
  assert exists (select 1 from public.product_costs), 'view_cost not working';
  assert not exists (select 1 from public.suppliers), 'supplier leaked';
  begin
    perform public.complete_sale(gen_random_uuid(), '[]', 0, 0, 'cash');
    raise exception 'NO_BILL_PERM';
  exception when others then assert sqlerrm <> 'NO_BILL_PERM', 'billed empty';
  end;
  begin
    perform public.set_price((select id from public.products limit 1), 1);
    raise exception 'PRICE';
  exception when others then assert sqlerrm = 'Not allowed', sqlerrm;
  end;
end $$;
-- reports: every kind runs for the owner; staff without permission are refused
do $$ begin
  begin
    perform public.report('daily', current_date - 7, current_date + 1);
    raise exception 'STAFF_REPORT';
  exception when others then assert sqlerrm = 'Not allowed', sqlerrm;
  end;
  assert public.dashboard()->>'sales' is null and public.dashboard()->>'profit' is null, 'staff sees money';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$
declare k text; total bigint; back bigint;
begin
  foreach k in array array['daily','monthly','yearly','products','profit','purchases','stock_value','low_stock','dead_stock','suppliers','credit','returns','exchanges','payments'] loop
    perform public.report(k, current_date - 7, current_date + 1);
  end loop;
  select sum(total_paise) into total from public.sales;
  select sum(value_paise) into back from public.return_items;
  assert (public.dashboard()->>'sales')::bigint = total - back, 'dashboard does not match records';
end $$;
-- offline sync: once only, shortage is recorded and flagged
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
update public.profiles set perms = '{bill}' where user_id = '00000000-0000-0000-0000-000000000002';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$
declare j jsonb; ref uuid := gen_random_uuid(); inv text;
begin
  select jsonb_build_array(jsonb_build_object('id', id, 'qty', 2, 'price', 100000)) into j from public.products where name = 'Top';
  inv := public.sync_offline_sale(ref, j, 200000, 'cash');
  assert inv = public.sync_offline_sale(ref, j, 200000, 'cash'), 'synced twice';
  assert (select qty = -1 from public.products where name = 'Top'), 'stock wrong';
  assert (select sync_note like 'Stock shortage%' from public.sales where invoice_no = inv), 'conflict not flagged';
end $$;
-- audit and export: recorded, owner only, cannot be altered
do $$ begin
  assert not exists (select 1 from public.audit_log), 'staff reads audit';
  begin
    perform public.export_all();
    raise exception 'STAFF_EXPORT';
  exception when others then assert sqlerrm = 'Owner only', sqlerrm;
  end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$ begin
  assert exists (select 1 from public.audit_log where table_name = 'sales'), 'sale not audited';
  assert json_array_length(public.export_all()->'sales') = (select count(*) from public.sales), 'export incomplete';
  begin
    delete from public.audit_log;
    raise exception 'AUDIT_DELETED';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
