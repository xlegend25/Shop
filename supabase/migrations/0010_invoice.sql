alter table public.shop_rules add column address text not null default '', add column phone text not null default '',
  add column logo text not null default '' check (length(logo) < 200000);
grant update (address, phone, logo) on public.shop_rules to authenticated;
