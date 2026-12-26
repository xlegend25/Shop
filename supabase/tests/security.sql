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
rollback;
