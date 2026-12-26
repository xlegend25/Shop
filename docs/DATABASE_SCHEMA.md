# Database Schema (PostgreSQL / Supabase)
Every table has `id uuid`, `created_at`; business tables have `branch_id`. Money is integer paise.

## Identity rule
- `products.barcode_no bigint UNIQUE` from a sequence starting at 10001; never reused.
- `products.design_no` and `design_code` are **not unique**.
- Restock at the same cost may reuse a product (owner chooses); a different cost creates a new barcode.

## Tables
| Table | Main columns | Access |
|---|---|---|
| profiles | user_id, role, active | own row; owner all |
| staff_permissions | user_id, permission, allowed, max_discount_pct | owner writes |
| products | barcode_no, design_no, name, category, size, color, photo, sell_price, min_price, qty | staff read |
| product_costs | product_id, cost, design_code, supplier_id, purchase_date | owner or permission |
| code_settings | digit_map, format | owner |
| suppliers, supplier_invoices, supplier_payments | contact, invoice_no, total, amount | owner or permission |
| purchases | supplier_id, file_path, file_hash, status | owner |
| purchase_lines | serial, design_no, bill_qty, actual_qty, rate, amount, verified | owner |
| stock_movements | product_id, delta, reason, ref_id, user_id | append-only |
| customers | name, mobile | billing users |
| sales | invoice_no UNIQUE, client_txn_id UNIQUE, customer_id, discount, tax, total, status | server writes |
| sale_items | sale_id, product_id, qty, unit_price, discount, net | server writes |
| sale_item_costs | sale_item_id, cost | owner or permission |
| payments | sale_id or return_id, method, direction, amount, confirmed_by | server writes |
| returns, return_items | sale_id, sale_item_id, qty, value, condition, exchange_sale_id | server writes |
| credit_ledger | customer_id, delta, ref_id | append-only |
| approvals, audit_log | action, requested_by, approved_by, before, after | append-only |
| settings | shop, logo, UPI ID, tax, policies, language | owner writes |

## Integrity
- Row-level security on every table; no direct client writes to stock or money.
- Sale, return and exchange each run in one database transaction with row locks.
- Returned qty across all returns cannot exceed sold qty.
