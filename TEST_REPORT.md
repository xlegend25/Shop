# Test Report: Feature 01
| Check | Result |
|---|---|
| Environment validation unit tests (6) | 6 passed, run with the globally installed tsx |
| Type check of src/lib/env.ts (TypeScript 6) | PASS |
| check-db.mjs syntax | PASS |
| npm install, full type check, build, app start | NOT RUN (no registry access) |
| SQL migration, database connection | NOT RUN (no database) |

## Feature 02
| Check | Result |
|---|---|
| Unit tests, Features 01–02 (14) | 14 passed |
| Syntax check, 11 TS/TSX files | No errors (not a type check) |
| Full type check, build, login, password reset | NOT RUN |
| Row-level security and staff access tests | NOT RUN, must pass before real data is used |

## Feature 04
- 17 unit tests passed in total; syntax check passed
- Build, database, balance view and access rules: NOT RUN

## Features 05–06
- 24 unit tests passed in total; syntax check passed
- OCR on real JPG, PNG, PDF and blurry bills: NOT RUN
- Upload, duplicate upload, approval, double approval, access rules: NOT RUN

## CI
Workflow and security.sql added; NOT RUN yet.

## Features 07–08
- 29 unit tests passed in total; syntax check passed
- Build, product database tests (in security.sql), photo upload: NOT RUN

## Feature 09
- 33 unit tests passed in total; syntax check passed
- Label print, PDF and physical scanner readability: NOT RUN

## CI run on GitHub
App (install, 33 tests, build) and database jobs passed after the tsconfig fix.

## Feature 10
- 39 unit tests passed here; syntax check passed
- Build and database billing tests: NOT RUN yet
- Two counters billing at once: NOT TESTED

## Feature 11
- 44 unit tests passed here; syntax check passed
- Build, payment database tests, real UPI QR scan: NOT RUN

## Feature 12
- Database tests added to security.sql: NOT RUN
- Return and exchange history arrive with Features 14–15

## Feature 13
- Share text and WhatsApp link unit tests run here
- Build, A4 and thermal printing, PDF, share: NOT RUN

## Feature 14
- Refund rounding unit tests run here; database return tests NOT RUN

## Feature 15
- Difference unit tests run here; database exchange tests NOT RUN

## Feature 16
- Permission database tests added: NOT RUN
- Print permission is a hidden button only, not database enforced

## Features 03, 17
- CSV unit tests run here; report and dashboard database tests NOT RUN

## Feature 18
- Sync queue unit tests run here
- Disconnect, browser restart, two devices, database sync test: NOT RUN

## Feature 19
- Audit and export database tests added: NOT RUN
- Backup workflow and restore: NOT RUN

## Feature 20
- Translation unit tests run here; screens in Hindi and Gujarati, theme and settings persistence: NOT RUN
