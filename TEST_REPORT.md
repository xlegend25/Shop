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
