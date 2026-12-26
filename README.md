# Shop Stock & Billing

## Setup (Node 22+)
1. Create a free Supabase project.
2. In its SQL Editor, run `supabase/migrations/0001_foundation.sql`.
3. Copy `.env.example` to `.env`; add the Project URL and the publishable (anon) key. Never the secret key.
4. Run `npm install`, `npm test`, `npm run build`, `npm run check:db`, `npm run dev`.

Commit the generated `package-lock.json`. Design documents are in `docs/`.

## Login setup (Feature 02)
1. Run `supabase/migrations/0002_auth.sql` in the SQL Editor.
2. In Authentication settings, turn off public sign-ups and add your app address plus `/reset` to redirect URLs.
3. Create your user under Authentication > Users, then run:
   `update public.profiles set role='owner', active=true where user_id=(select id from auth.users where email='YOUR_EMAIL');`
4. For staff: create the user, then set only `active=true`.

## Suppliers (Feature 04)
Run `supabase/migrations/0003_suppliers.sql`.

## Purchases (Features 05–06)
Run `supabase/migrations/0004_purchases.sql`.

## Database
Also run `supabase/migrations/0005_grants.sql`. CI (`.github/workflows/ci.yml`) runs build and database security tests on GitHub.

Also run `supabase/migrations/0006_products.sql` (Features 07–08).

Also run `supabase/migrations/0007_billing.sql` (Feature 10).
