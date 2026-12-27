# Retail Clothing Stock & Billing System: Requirements (Phase 1)

## 1. Overview
**Problem:** Stock arrives as design packs on wholesale bills and is sold piece by piece. Manual records cause stock mismatch, pricing errors, untracked credit and unclear profit.
**Objectives:** accurate stock, fast billing, verified purchase entry, controlled returns/exchanges, protected cost data, billing during internet outages.
**Scope:** one shop now; every business table carries `branch_id` for later branches.

## 2. Roles
| Area | Owner | Staff |
|---|---|---|
| Billing, barcode search | Yes | If granted |
| Discount, price edit, return, exchange, add stock, reports | Yes | Per permission |
| Cost, profit, supplier | Yes | Hidden unless granted |
| Code mappings, users, settings, backup | Yes | Never |

## 3. Functional requirements and acceptance criteria
| ID | Feature | Accepted when |
|---|---|---|
| F01 | Foundation | App builds, starts and connects to the database |
| F02 | Authentication | Valid login works, invalid fails, staff blocked from owner data by the server |
| F03 | Dashboard | Figures equal database totals; staff see no private figures |
| F04 | Suppliers | Pending = invoices − payments − credits |
| F05 | Bill OCR | Original saved; errors shown red; duplicates flagged; nothing enters stock unverified |
| F06 | Verification | Shortage/excess shown; only owner approval adds stock, once |
| F07 | Products | 1900 + 20% = 2280, manual override allowed |
| F08 | Design codes | Codes may repeat; barcode number is unique; round trip exact; owner-only decode |
| F09 | Barcodes | Printed label scans to the right design |
| F10 | POS | Server computes totals; no overselling or double submit |
| F11 | Payments | Parts sum to total; UPI confirmed manually |
| F12 | Customers | Credit = credit sales − repayments − credit adjustments |
| F13 | Invoices | Unique number; A4 and thermal match the sale |
| F14 | Returns | Never exceeds sold quantity; refund uses price actually paid |
| F15 | Exchange | Stock and price difference correct in one transaction |
| F16 | Permissions | Each permission enforced by API and database |
| F17 | Reports | Match transactions; exports open correctly |
| F18 | Offline | Each bill syncs exactly once; conflicts are flagged |
| F19 | Backup, audit | Restore proven; no silent deletion of financial records |
| F20 | Languages, settings | English, Hindi, Gujarati; settings persist |

## 4. Non-functional requirements (targets)
- Scan to cart under 1 s on a mid-range phone; layouts from 360 px wide.
- HTTPS, row-level security, no service key in the browser.
- Money stored as integer paise; stock changes are atomic.
- Cost and supplier data in separate owner-only tables, because row-level security filters rows, not columns.

## 5. Business rules (proposed defaults, owner to confirm)
1. Stock cannot go negative online.
2. Bill discount is spread across lines so returns refund what was paid.
3. Returns/exchanges within 7 days, with original invoice.
4. Cheaper exchange gives store credit.
5. Credit sales require customer name and mobile.
6. GST is off until the owner supplies GSTIN and confirms rates with an accountant.
7. Corrections are reversal entries, not deletions.
8. Offline: cash, manually confirmed UPI only; no credit, returns or exchanges. Sync within 24 hours.

## 6. Main use cases
- Owner: record purchase → OCR → correct → count stock → approve → price → print labels.
- Staff: scan → discount if allowed → take payment → print/share invoice.
- Return/exchange: find invoice → check eligibility → approve → refund or collect difference → update stock.

## 7. Risks
| Risk | Mitigation |
|---|---|
| OCR misreads wholesale bills, especially handwritten | Manual correction and approval; test with real bills |
| Two offline devices sell the last piece | Keep both sales, flag shortage for owner |
| Offline invoice numbers collide | Separate number series per device |
| Secret code is guessable | Treat it as a shop convention, not security |
| Free database pauses or data is lost | Scheduled exports and restore drills |

## 8. Design code problem to resolve
In `3-F9`, "9 means 900" only works for rates like 1900. It cannot express 1950, 450 or 12500.
**Proposal:** map every digit to a letter and encode the whole rate (1900 → `F R Z Z` with an owner-defined map). Codes may repeat; the barcode number is the unique identity. Keep the short form only if all rates are multiples of 100.

## 9. Free-tier cost
| Item | Cost | Limits |
|---|---|---|
| Supabase Free | ₹0 | 500 MB database, 1 GB files, 5 GB egress; pauses after a week idle; no automatic backups |
| Cloudflare Pages, GitHub | ₹0 | Limits to be checked at deployment |
| OCR in browser (Tesseract.js) | ₹0 | Accuracy unproven on your bills |
| Scanner, label/thermal printer, domain | Paid / optional | Not covered by free tiers |

Product photos and bill scans will fill 1 GB first, so compress them. For a live shop, Supabase Pro (US$25/month) is worth considering for backups; it will not be enabled without approval.

## 10. Roadmap
1. Design (DFDs, ER, schema, API, flows, UI)
2. F01–F04: base, login, dashboard shell, suppliers
3. F07–F09: products, codes, barcodes
4. F05–F06: OCR and verification (needs products)
5. F10–F13: billing to invoices
6. F14–F17: returns, exchange, permissions, reports
7. F18–F20: offline, backup, languages
8. System testing, deployment, maintenance

Permissions and translation hooks are built in from F02; dashboard figures complete as their data features arrive.
