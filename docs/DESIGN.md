# System Design (Phase 2)

## Architecture
```mermaid
flowchart LR
  UI[React PWA on Cloudflare Pages] <--> IDB[(IndexedDB)]
  UI --> Auth[Supabase Auth]
  UI --> RPC[Database functions]
  UI --> Edge[Edge functions]
  RPC --> DB[(PostgreSQL + RLS)]
  Edge --> DB
  UI --> Files[(Private storage)]
```

## DFD context
```mermaid
flowchart LR
  O[Owner] -->|bills, prices, permissions| S((Shop system))
  S -->|reports, stock| O
  T[Staff] -->|scan, sale, return| S
  S -->|invoice| T
  T -->|receipt| C[Customer]
```

## DFD level 1
```mermaid
flowchart TB
  O[Owner] --> P1((Purchases)) --> D1[(Stock)]
  P1 --> D2[(Supplier accounts)]
  T[Staff] --> P2((Billing)) --> D3[(Sales)]
  P2 --> D1
  T --> P3((Return / Exchange)) --> D3
  P3 --> D1
  D3 --> P4((Reports)) --> O
  D1 --> P4
```

## DFD level 2: inventory
```mermaid
flowchart LR
  A((Upload bill)) --> B((OCR)) --> C((Correct)) --> D((Count stock)) --> E((Owner approves)) --> F((Price and barcode)) --> G[(Stock movements)]
```

## Billing flow (DFD level 2)
```mermaid
flowchart TD
  A[Scan barcode or search] --> B{Matches}
  B -->|one| C[Add to cart]
  B -->|many| P[Pick by photo, price, color, barcode] --> C
  B -->|none| A
  C --> D[Discount] --> E{Allowed?}
  E -->|no| F[Owner approval] --> G
  E -->|yes| G[Payment]
  G --> H[complete_sale: check price, stock, total, txn id] --> I[Invoice]
```

## ER diagram
```mermaid
erDiagram
  SUPPLIERS ||--o{ PURCHASES : sends
  PURCHASES ||--|{ PURCHASE_LINES : has
  PRODUCTS ||--|| PRODUCT_COSTS : has
  PRODUCTS ||--o{ STOCK_MOVEMENTS : moves
  PRODUCTS ||--o{ SALE_ITEMS : sold
  SALES ||--|{ SALE_ITEMS : has
  SALES ||--o{ PAYMENTS : paid
  SALES ||--o{ RETURNS : has
  RETURNS ||--|{ RETURN_ITEMS : has
  CUSTOMERS o|--o{ SALES : makes
  CUSTOMERS ||--o{ CREDIT_LEDGER : owes
```

## Authentication
```mermaid
flowchart LR
  L[Login] --> A[Supabase Auth] --> R[Load role and permissions] --> G[Protected route] --> S[Server re-checks each request]
```
Owner creates staff accounts through an edge function. Disabled users are rejected by RLS.

## Return and exchange
```mermaid
flowchart TD
  A[Find invoice] --> B[Select item and qty] --> C{Within policy and qty?} -->|yes| D{Type}
  D -->|return| E[Refund paid value]
  D -->|exchange| F[New item] --> G[Collect difference or give credit]
  E --> H[Restock if saleable]
  G --> H
```

## Offline sync
```mermaid
flowchart TD
  A[Offline sale] --> B[Save with txn id, marked Pending] --> C[Reconnect and login] --> D[sync_offline_sale]
  D --> E{Txn id exists?}
  E -->|yes| F[Return existing invoice]
  E -->|no| G{Stock enough?}
  G -->|yes| H[Record sale]
  G -->|no| I[Record sale, flag conflict for owner]
```
The cache holds selling data only, never cost or code maps. Invoice numbers use a per-device series.

## API
| Function | Input | Permission |
|---|---|---|
| find_products | barcode or design no + price | bill |
| complete_sale | txn id, items, discounts, payments | bill |
| sync_offline_sale | device, txn id, sale | bill |
| create_return / create_exchange | sale, items, refund or new items | return / exchange |
| approve_purchase | purchase id | owner or add stock |
| record_supplier_payment | supplier, amount, method | owner |
| manage_staff (edge) | user, permissions | owner |

## Responsive UI
- **Phone:** bottom bar (Home, Bill, Stock, More); full-width scan box; cart with sticky total and Pay button.
- **Tablet/laptop:** side menu; billing in two columns (search and items, cart and payment).
- Large touch targets, and a Pending sync badge in the header.
