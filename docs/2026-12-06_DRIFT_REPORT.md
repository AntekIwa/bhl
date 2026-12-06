# mTarcza — EGM Drift, Dead Code & Architecture Audit Report

Date: `2026-12-06`
Branch audited: `feat/mobywatel-ui-merged` at `37c81f4` (merged latest `origin/main` including `ab17944` and `b4cf4ec`).

---

# Part 1: Design vs Code Drift (`/egm-drift-report`)

## README.md
- `README.md:34-42` — API table omits implemented endpoints `GET /api/health` (`apps/server/src/app.ts:56`), `POST /api/admin/merchants/activation-codes/batch` (`apps/server/src/routes/merchants.ts:166`), and `POST /api/admin/demo/reset` (`apps/server/src/routes/merchants.ts:193`).
- `README.md:56` — States `npm test` runs `@mtarcza/core` + server tests only; `package.json` runs `core`, `server`, and `pwa` (90 unit tests total: `23` core + `27` server + `40` pwa).
- `README.md:88-101` — Documentation index omits root operational/security docs added on `main` (`loka.md`, `PILNE.md`, `to-do.md`) and `docs/{DEMO_RUNBOOK,GOAL_BACKLOG,FRONTEND_REVIEW,goldfish_review_report,ARCHITECTURE_CRITIQUE}.md`.

## docs/designs/mtarcza-offline-payments.md
- `docs/designs/mtarcza-offline-payments.md:190,304-309,338,381,589,620,624,633,714` — Specifies `GOSSIP_BATCH_MAX_RAW_BYTES = 400` B raw. Actual code in `packages/core/src/constants.ts:34,39,41` shrunk this to **`160 B`** (`GOSSIP_PAYLOAD_MAX_BYTES = 84 B`, ~2–3 wallet records) because a full `PaymentReceipt` with e-Prescription takes ~484 B (`484 + 160 = 644 <= 650 B`). Same stale `400 B` comment remains in `proto/mtarcza.proto:68` and `packages/core/src/crdt.ts:1,283`.
- `docs/designs/mtarcza-offline-payments.md:117,321,591,661` — Specifies pre-loaded deterministic demo merchant private keys in `packages/core/src/seed.ts` shared by server and PWA. Reality (`packages/core/src/seed.ts:44-58`, `apps/server/src/routes/merchants.ts`, `apps/pwa/src/storage/db.ts` v2, `apps/pwa/scripts/check-no-private-keys.mjs`) replaced shared keys with device-generated `extractable: false` terminal keys, one-time staff activation codes (`POST /api/admin/merchants/:id/activation-code`, `POST /api/admin/merchants/activation-codes/batch`), `POST /api/merchants/enroll`, `GET /api/admin/merchants`, `POST /api/admin/demo/reset`, and Bearer staff auth (`apps/server/src/auth.ts`).
- `docs/designs/mtarcza-offline-payments.md:319,358` — Claims `POST /api/certificates/issue` rotates `wallet_id` on every 7-day renewal and only mentions `409 ACTIVE_LEASE_CONFLICT`. Reality (`apps/server/src/routes/certificates.ts:55-62,132-160`, `packages/core/src/handshake.ts:180-204`, `apps/pwa/src/storage/db.ts:35`) reuses the same `wallet_id` on same-device renewal (`retiredWallet` preserves `txSeq`/`cumulativeSpentGrosze`) and enforces `429 HANDOVER_LIMIT_EXCEEDED` (`MAX_DEVICES_WITH_VALID_CERT = 2`).
- `docs/designs/mtarcza-offline-payments.md:466-476` — `ErrorCode` enum lists 9 codes; reality (`packages/core/src/types.ts:13-26`) has 11 codes (added `HANDOVER_LIMIT_EXCEEDED` and `MALFORMED_FRAME`).
- `docs/designs/mtarcza-offline-payments.md:526-544` — `TelemetryDashboardResponse` omits implemented fields `settlements[].fundGuaranteedGrosze`, `settlements[].rejectedTxCount`, and `detectedForks[].amountGrosze` (`packages/core/src/types.ts`, `apps/server/src/routes/sync.ts:352-371`).
- `docs/designs/mtarcza-offline-payments.md:591,683` — Claims 3 demo citizens (`Senior 65+`, `Uczciwy Klient`, `Oszust`); `packages/core/src/seed.ts:88-159` seeds 10 citizens (3 core + `client1..5` + `fraud1..2`).
- `docs/designs/mtarcza-offline-payments.md:640-645` — Describes IndexedDB `mtarcza-db` v1 with 4 stores and single `"active"` key in `client_wallet`; `apps/pwa/src/storage/db.ts:74-92` is v2 with 5 stores (added `terminal_keys`) and keys `client_wallet` by `profileId`.
- `docs/designs/mtarcza-offline-payments.md:675-682` — SQLite schema omits implemented tables `sync_uploads`, `merchant_keys`, `merchant_activation_codes`, and column `settled_transactions.merchant_timestamp_sec` (`apps/server/src/db/schema.ts:51,78-98`).
- `docs/designs/mtarcza-offline-payments.md:666` — Describes permanent 3-role top navigation bar (`Klient`, `Terminal`, `Sztab`). Reality (`apps/pwa/src/lib/roles.ts`, `apps/pwa/src/App.tsx:77`) hides role tabs outside `?demo=1` presenter mode, and added PL/EN i18n (`apps/pwa/src/lib/i18n.ts`), auto-sync (`apps/pwa/src/lib/terminalSync.ts`), wake-lock, and haptics/tones (`apps/pwa/src/lib/feedback.ts`).

## docs/PROJECT_STATE.md
- `docs/PROJECT_STATE.md:17` — Claims 1 point with Starlink/2G gives staff a district-wide shortage picture via Gossip. Code: `proto/mtarcza.proto:69-73,112-118` carries no inventory/shortage records; `apps/server/src/routes/sync.ts:320-324` (`qConsumption`) aggregates only directly synced merchants.
- `docs/PROJECT_STATE.md:26` — Claims 100k merchant key directory is `~3.6 MB` (`36 B`/point) and `4 B signer_id`. Code: `packages/core/src/constants.ts:61` uses `RAW_PUBKEY_BYTES = 65` served as JSON (`apps/server/src/routes/merchants.ts:90-94`, ~20–25 MB for 100k); `proto/mtarcza.proto:28` uses varint `uint32 signer_id` (1–5 B).
- `docs/PROJECT_STATE.md:31` — Claims two Gossip variants (Local `<= 4` hops and Hybrid with global `FORK`/Rx). Code: `packages/core/src/constants.ts:43` and `packages/core/src/crdt.ts:78-82,156-160,314-319` drop all records with `hopCount > 4`, including `FORK` and `rx_records`.
- `docs/PROJECT_STATE.md:48` — Claims `prev_tx_hash` chain is active. Code: `packages/core/src/handshake.ts:451,842-844` encodes and checks 8 B length, `apps/server/src/routes/sync.ts:149` stores it, but neither terminal nor central server verifies `prev_tx_hash` against prior receipt's `tx_hash`.
- `docs/PROJECT_STATE.md:53` — Cites font `Atkinson Hyperlegible`; code (`apps/pwa/package.json:15`, `apps/pwa/src/styles/theme.css:34`) uses `Atkinson Hyperlegible Next`.

## docs/ARCHITECTURE_AND_PROTOCOL.md
- `docs/ARCHITECTURE_AND_PROTOCOL.md:15,31,34,45` — Claims static QR / Gossip packet carries `~600–1000 B` / `~30–50` entries (`np. 40 wpisów`). Code caps `GOSSIP_PAYLOAD_MAX_BYTES = 84 B` (`packages/core/src/constants.ts:34,41`), fitting ~2–3 wallet records or ~6 Rx nullifiers.
- `docs/ARCHITECTURE_AND_PROTOCOL.md:62,64` — Claims `~16–20 B` wallet record and `~3.6 MB` for 100k keys (36 B). Code uses `~28 B` `WalletStateRecord` (`proto/mtarcza.proto:52-60`) and `65 B` raw keys in JSON (~20–25 MB for 100k).
- `docs/ARCHITECTURE_AND_PROTOCOL.md:73-101` — Protobuf snippet diverges from `proto/mtarcza.proto`: omits `PayloadType payload_type` & `bytes signer_pubkey`, cites `Ed25519` instead of ECDSA P-256 (`packages/core/src/crypto.ts:37-38`), lists `4-8 B` `last_tx_hash` instead of exact `8 B`, names `rx_hash_short` instead of `rx_nullifier` + `hop_count`, and uses `epoch_minute` instead of `source_district`.

## docs/SECURITY_AND_TRADEOFFS.md
- `docs/SECURITY_AND_TRADEOFFS.md:65` — Claims Tier 2 (`Bon socjalny`) restricts purchases to water/bread/prescription meds. Code (`packages/core/src/handshake.ts:346-371,604-653`, `apps/server/src/routes/sync.ts:108-121`) enforces only the `80 PLN` limit, with zero category restriction for `tier === 2`.
- `docs/SECURITY_AND_TRADEOFFS.md:76` — Claims 1 pharmacy with Starlink/2G yields district-wide shortage visibility via Gossip (absent from `proto/mtarcza.proto` and `sync.ts`).
- `docs/SECURITY_AND_TRADEOFFS.md:89,94,119` — Claims `~9 B` `RxNullifierRecord` with `1 bit DISPENSED` and `~40` entries/QR. Code sends `8 B rx_nullifier + hop_count` (~12–14 B) inside `84 B` payload (~2–3 wallet records).
- `docs/SECURITY_AND_TRADEOFFS.md:134` — Lists `prev_tx_hash` chain as verified in MVP; never verified against previous `tx_hash`.
- `docs/SECURITY_AND_TRADEOFFS.md:140` — Attributes `NODE_ENV=production` missing staff token exit to `apps/server/src/auth.ts`; actual check is in `apps/server/src/index.ts:10-13`.
- Missing recent mitigations: omits `%xx` route-pattern auth fix (`apps/server/src/auth.ts:22-25`), `429 HANDOVER_LIMIT_EXCEEDED` (`apps/server/src/routes/certificates.ts`), and same-device `wallet_id` reuse (`ab17944`).

## docs/DEMO_RUNBOOK.md
- `docs/DEMO_RUNBOOK.md:17` — Cites button `"Aktywuj wszystkie punkty demo (1 klik)"`; code (`apps/pwa/src/pages/TerminalPage.tsx:426`) renders `"Aktywuj wszystkie punkty demo"`.
- `docs/DEMO_RUNBOOK.md:26` — Cites red badge `"OFFLINE"`; code (`apps/pwa/src/styles/theme.css:25,1053-1056`, `NetworkBadge.tsx:8`) renders amber `#FFD166` `"Offline"`.
- `docs/DEMO_RUNBOOK.md:36` — Cites single-line confirmation string; `ClientPage.tsx:314-319` renders merchant, metadata line, and amount as separate elements.
- `docs/DEMO_RUNBOOK.md:52` — Instructs manual sync on each store; auto-sync (`TerminalPage.tsx:245-260`, `AUTO_SYNC_DELAY_MS = 2000`) runs automatically ~2 s after coming online and disables the manual button.
- `docs/DEMO_RUNBOOK.md:63` — Cites `"Skopiuj / Wklej kod tekstowy MT1:..."`; actual labels are `"Brak kamery? Skopiuj kod jako tekst (...)"` (`QrDisplay.tsx:109`) and `"Wklej kod jako tekst"` (`QrScanner.tsx:136`).

## docs/POPRAWKI.md
- `docs/POPRAWKI.md:40,42` — Cites `HH:MM` timestamp; `formatTime` (`apps/pwa/src/lib/format.ts:34`) renders `HH:MM:SS`.
- `docs/POPRAWKI.md:66` — Claims `"Wystaw kod"` is disabled during sync; `TerminalPage.tsx:133` gates `canCreate` only on `!manualSyncing`, keeping it enabled during `autoSyncing`.
- `docs/POPRAWKI.md:124,138` — Cites `19` E2E checks and `32/32` PWA unit tests; actual counts are `17` E2E tests across `5` files and `40/40` PWA unit tests.

## docs/SIMULATION_SPEC.md
- `docs/SIMULATION_SPEC.md:32` — Specifies attacker sweep `K = 1, 5, 20`; `simulation/run_experiments.py:27-33` only runs `n_fraud = 5` (S1/S2/S4/S5) and `n_fraud = 3` (S3).
- `docs/SIMULATION_SPEC.md:62-67` — Specifies `CHUNKED_800B (~40 records)`, `hop_count <= 4`, and 3-tier priority with random sampling. Actual app protocol uses `84 B` Gossip payload (~2–3 records) with `FORK -> rx -> receivedAtMs desc`; `simulation/sim.py:251-257` omits `hop_count <= 4`.
- `docs/SIMULATION_SPEC.md:76` — S4 places 50 sybil micro-tx *before* double-spend; `simulation/sim.py:361-365` injects them *after* each fraud tx.
- `docs/SIMULATION_SPEC.md:83-98` — Specifies `simulation/results/` and `4` PNGs; repo has `simulation/results_limit_{100,200,300,500,1000}/` and `simulation/analyze.py:12-16` generates `5` PNGs.
- `docs/SIMULATION_SPEC.md:93` — Models `TELE_REC_B = 12` store-shortage records (`simulation/sim.py:21,191,220-245`) that do not exist in `proto/mtarcza.proto`.

## docs/ARCHITECTURE_CRITIQUE.md
- `docs/ARCHITECTURE_CRITIQUE.md:11-15,20-24,63` — Line references to `TerminalPage.tsx`, `ClientPage.tsx`, `DashboardPage.tsx`, `merchants.ts`, `handshake.ts`, and `db.ts` shifted after UI redesign and feature merges.
- `docs/ARCHITECTURE_CRITIQUE.md:50,59` — Cites `400 B` Gossip envelope and `205 B` payload (~7 records); actual payload cap is `84 B` (~160 B envelope, ~2–3 records).
- `docs/ARCHITECTURE_CRITIQUE.md:74` — Claims same-device renewal mints new `wallet_id` and revokes old; `certificates.ts:55-62,132-160` now reuses `wallet_id`.

## tests/README.md
- `tests/README.md:19,29` — Cites `400 B` Gossip budget (actual constant `GOSSIP_BATCH_MAX_RAW_BYTES = 160` B, `GOSSIP_PAYLOAD_MAX_BYTES = 84` B; stale `400 B` comments also in `tests/spec/protocol-conformance.test.ts:301,310,321`).
- `tests/README.md:31-36` — Lists 4 E2E files; omits `tests/e2e/layout-and-responsive.spec.ts`.

## setup.md
- No drift detected.

## loka.md, PILNE.md, to-do.md (Working Security Notes in Repo Root)
- `loka.md:31,67` — Accurately matches implemented Option 1 (same `wallet_id` + `retiredWallet`) and Option 2b (`MAX_DEVICES_WITH_VALID_CERT = 2`, `429 HANDOVER_LIMIT_EXCEEDED`). Option 3a (central per-PESEL sum across overlapping wallets) and Option 3b (epoch pseudonym) remain unimplemented proposals.
- `PILNE.md:7-101` — Accurately describes open security gaps confirmed in code (`POST /api/certificates/issue` & `/revoke` unauthenticated, unsalted SHA-256 `peselHash`, `404 CITIZEN_UNKNOWN` enumeration, no rate limit, self-reported `rejected_tx_hashes`, `sync.ts:116` skipping expiry when `merchantTimestampSec === 0` and not requiring `wallet_id` in `active_leases`).
- `to-do.md:7-16` — Lists E2E run and commits for `auth.ts` / Option 2b / Option 1 as unchecked `[ ]`, although those changes are now committed (`470596c`, `ab17944`, merged into `feat/mobywatel-ui-merged` at `37c81f4`).

---

# Part 2: Verified Dead Code, Duplication & Architectural Issues

## A. Verified Dead Code (0 Production Callers — Safe to Remove/Clean)
1. **`packages/core/src/stub.ts` (`notImplemented`, `NotImplementedError`) + `packages/core/src/index.ts:10`:** Stage-0 placeholder file explicitly marked *"Usunąć, gdy wszystkie moduły `@mtarcza/core` są zaimplementowane"*. `notImplemented` has **0 refs** anywhere; `NotImplementedError` is never thrown anywhere and only kept alive by a dead `instanceof` branch in `apps/pwa/src/lib/format.ts:160` and `apps/pwa/test/format.test.ts:62`.
2. **`apps/pwa/src/storage/db.ts:189` (`markSynced`):** Superseded by `markSyncedDelta` (`db.ts:206`). **0 production callers** (only tested in `apps/pwa/test/db.test.ts:240`).
3. **`apps/pwa/src/storage/db.ts:146` (`deleteClientRecord`):** **0 production callers** (only tested in `apps/pwa/test/db.test.ts:176`).
4. **`packages/core/src/constants.ts:24` (`TIER_BANK`):** **0 references** across entire repo (code and tests use literal `1`).
5. **`apps/server/src/db/schema.ts:5-9` (`SettledStatus`):** **0 references** across entire repo (`sync.ts` uses raw string literals `"SETTLED"` / `"REJECTED_OFFLINE"`).
6. **`packages/core/src/handshake.ts:249` (`Math.min(GOSSIP_PAYLOAD_MAX_BYTES, 205)`):** Dead cap — `GOSSIP_PAYLOAD_MAX_BYTES` is `84`, so `205` is unreachable.
7. **`packages/core/src/proto.ts:21,22,26,27,30`:** Unused re-exported type aliases (`WalletCertificate`, `PrescriptionCertificate`, `PaymentRequest`, `PaymentReceipt`, `SyncUpload`) with **0 references** across repo.
8. **Write-only SQLite columns (written, never queried in any `SELECT`/`WHERE`):**
   - `active_leases.wallet_id_short` (`apps/server/src/db/schema.ts:28`)
   - `settled_transactions.prev_tx_hash` (`apps/server/src/db/schema.ts:47`)
   - `sync_uploads.merchant_id` & `sync_uploads.received_at_sec` (`apps/server/src/db/schema.ts:80-81`)
9. **Over-exported internal-only symbols (0 external references outside their own file):** `GOSSIP_ENVELOPE_OVERHEAD_BYTES` (`constants.ts:39`), `sha256` & `sha256Short` (`crypto.ts:100,106`), `DemoDistrict` (`seed.ts:34`), `LocalTxInput` (`crdt.ts:23`), `getDb` & `TerminalKeyRecord` (`db.ts:40,78`), `TONES_SUCCESS` & `TONES_ERROR` (`feedback.ts:11-12`), `CATEGORY_LABELS` & `CATEGORY_LABELS_EN` (`format.ts:37,45`), `tierLimits` (`ca.ts:66`), `ACTIVATION_CODE_TTL_SEC` & `ACTIVATION_MAX_FAILED_ATTEMPTS` (`merchants.ts:38,40`).

### Verified NOT Dead (Do Not Delete)
- **JSX classes `.confirm`, `.notice-calm`, `.terminal-head`:** Have 0 CSS rules, **but are required Playwright E2E selectors** (`tests/e2e/helpers/phone.ts:191,306,334`, `tests/e2e/language-and-reminders.spec.ts:67,120`).
- **All `scripts/*.mjs`, `scripts/tunnel.sh`, `apps/pwa/scripts/check-no-private-keys.mjs`:** Every script is actively referenced by `package.json` or docs/CI.
- **All CSS rules in `theme.css` and `DashboardPage.css`:** 0 unused CSS selectors found.

## B. Concrete Code Duplication
1. **`apps/pwa/src/pages/DashboardPage.tsx` duplicates `apps/pwa/src/lib/format.ts`:** Reimplements `formatPln` (`L30-34`), `timeFmt` (`L623-624` == `formatDateTime`), and `CATEGORIES` (`L23-28` == `categoryLabel`).
2. **Duplicate HTTP fetchers:** `DashboardPage.tsx:61-91` (`staffFetch`) and `TerminalPage.tsx:274-303` (raw `fetch`) bypass `apps/pwa/src/lib/api.ts`.
3. **Duplicate `districtName(id)`:** Defined separately in `apps/server/src/routes/sync.ts:33` and `apps/pwa/src/pages/TerminalPage.tsx:67` instead of `@mtarcza/core`.
4. **Duplicate certificate validation & cumulative-spent checks:** `packages/core/src/handshake.ts` duplicates cert decode/validation between `createClientWalletState` (`L118-175`) and `openPaymentReceipt` (`L784-878`); `apps/server/src/routes/sync.ts` duplicates the spent-monotonicity formula (`L219-222` vs `L248-251`).
5. **Duplicate watch-check runners & reverse-proxy helpers:** `scripts/backend-watch-check.mjs` & `scripts/frontend-watch-check.mjs` duplicate process/Vitest helpers; `tests/e2e/helpers/runtime.ts` & `tests/device/phone-bridge.mjs` duplicate static+proxy servers.
6. **Parallel presentation artifacts:** Both `docs/presentation/slides.html` (HTML) and `docs/prezentacja/mtarcza.{tex,pdf}` (LaTeX/Beamer) exist in the repo.

## C. Concrete Architectural, Security & Concurrency Anti-Patterns
1. **Staff PII (`bankAccountId`) persisted in `localStorage` (`apps/pwa/src/pages/DashboardPage.tsx:19,103,205`):** Token lives in `sessionStorage` so closing the tab logs staff out, but `CACHE_KEY` writes `bankAccountId` and `displayName` to `localStorage`. Closing the browser tab leaves bank accounts on disk until `/dashboard` is reopened. Fix: store `CACHE_KEY` in `sessionStorage`.
2. **Auto-sync vs `createRequest` state-clobber race (`apps/pwa/src/pages/TerminalPage.tsx:133,149,222`):** Allowing `createRequest` during `autoSyncing` can interleave `saveTerminalState(r.nextState)` with `runSync("auto")` calling `setState(outcome.state)`, potentially overwriting `pendingRequest` in React state (and contradicting `docs/POPRAWKI.md:66`).
3. **Hardcoded staff dev token `"sztab-demo"` in PWA frontend (`apps/pwa/src/pages/TerminalPage.tsx:272`):** Frontend defaults to server's dev staff token.
4. **CA private key inside isomorphic `@mtarcza/core` (`packages/core/src/seed.ts:25`):** Browser PWA imports `@mtarcza/core` and relies on bundler tree-shaking + regex post-check (`check-no-private-keys.mjs`) rather than keeping `DEMO_CA_KEY_JWK` strictly inside `apps/server`.
5. **Unindexed Base64url TEXT joins in telemetry SQL (`apps/server/src/routes/sync.ts:302,312`):** `qSettlements` and `qForks` join `detected_forks` and `settled_transactions` on full ~600-char `raw_envelope_b64url` blobs instead of indexed `tx_hash` keys.
6. **Permissive CORS `origin: true` (`apps/server/src/app.ts:44`):** Reflects any origin header.
7. **Unverified `prev_tx_hash` & `merchant_timestamp_sec === 0` bypass (`packages/core/src/handshake.ts:842-843`, `apps/server/src/routes/sync.ts:116`):** `prev_tx_hash` consumes 8 B/receipt without link verification; `merchant_timestamp_sec === 0` skips expiry checks in `/api/sync`.
8. **False `409 ACTIVE_LEASE_CONFLICT` on concurrent initial issue from same device (`apps/server/src/routes/certificates.ts:157`):** Parallel double-click on first certificate fetch returns *"Aktywny certyfikat na innym urządzeniu"*.
9. **Uncoordinated dual 5s polling loops (`apps/pwa/src/pages/DashboardPage.tsx:232-241,652-658`):** `Dashboard` polls telemetry with `AbortController`, while child `Terminals` runs a second un-aborted 5s interval.
10. **Global module-level `unhandledrejection` handler (`apps/pwa/src/components/QrScanner.tsx:16-23`):** Permanently swallows matching `AbortError` rejections app-wide on import.
11. **Scattered root working docs:** `loka.md`, `PILNE.md`, `to-do.md`, `setup.md` sit in repo root alongside `docs/`.
