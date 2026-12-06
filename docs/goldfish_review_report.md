# EGM Goldfish Review Report (`/egm-review-loop`)

Branch: `feat/mobywatel-ui-merged`

## Round 1 — Fresh Goldfish Auditors (`egm-codebase-details` + `egm-design`, `flash`)

### Resolved Findings (`FIX`)
- **Async race on Sztab logout & polling (`DashboardPage.tsx`):** Added `AbortController` to `refresh()`/`staffFetch`, separated manual loading vs background 5s poll (`manualLoading`), aborted in-flight fetches on logout/unmount/`resetDemo`, cleared stale `CACHE_KEY` whenever unauthenticated (`!token`), added offline paused indicator with full date+time, styled `Reset demo` as `.dash-btn-danger`, added button busy guards (`busyIds`, `batchBusy`) in `Terminals`, and added offline fallback notice for empty `Terminals`.
- **Async profile/merchant switch races & stale errors (`ClientPage.tsx`, `TerminalPage.tsx`):** Added `profileIdRef` and `merchantIdRef` guards around async IDB/network handlers, disabled profile/merchant selectors while busy/syncing, hid `section.terminal-head` during `request`/`scan`/`result` checkout views, rendered `action.error` inside `TerminalPage` scan view (pausing camera while error visible in both views), cleared `action.error` on edits and all view switches, separated `manualSyncing` vs `autoSyncing` so background auto-sync never locks cashiers out of creating codes, wrapped `activateAllDemo()` `load()` in `try/finally`, stored structured fields instead of formatted currency string in `ClientPage` QR view, and used `e.id ?? e.txHashHex` keys.
- **Responsive layout, OLED contrast & touch targets >= 48px (`theme.css`, `DashboardPage.css`):** Raised `.lang-toggle`, `.dash-btn-small`, and `.dash-alert summary` to `min-height: 48px` (and `48px` width for `.lang-toggle`), eliminated `.btn-pay:disabled` vertical shift (`64px`), removed `opacity: 0.6` on `.stat-zero .stat-value`, raised `.rx-list li.muted` alpha (`0.85`) and disabled text (`#9CA4B4`), gave `.wallet-meta.text-danger` solid red badge styling, made `.status-screen` scroll safely (`flex-start` + `margin: auto` on first/last child), clamped large amounts and wrapped long drug names, moved `.stats` 2-col breakpoint to `480px`, stacked `.dash-bar-row` below `560px` (`768px` stacks `.dash-grid` via `min(420px, 100%)`), fixed `.brand > span:last-child { min-width: 0 }`, added `.dash-cell-actions` wrapping, added `--dash-warning`, removed mouse-only `role="img"` on `ConsumptionChart`.
- **Pluralization & QR resize reliability (`i18n.ts`, `QrDisplay.tsx`, `DashboardPage.tsx`, `TerminalPage.tsx`, `ClientPage.tsx`):** Added `Intl.PluralRules` helper `plural()`, re-rendered `QRCode.toCanvas` on window resize with cancellation cleanup, and gated `copied` on actual clipboard/execCommand success (`useRef` + cleared timeout, preserving `#qr-text-fallback` for E2E).
- **Strengthened geometry E2E suite (`tests/e2e/layout-and-responsive.spec.ts`):** Added element-level overflow checks, touch-target `>= 48px` assertions, locale-independent route selectors, populated `QrDisplay` / `.log-table` / `.dash-bar-row` transaction coverage, and English `?lang=en` mobile `360x800` verification.

### Settled Disagreements (`CONTEST`)
1. **Primary cobalt `#1463E0` contrast (`egm-design` Major):** User explicitly required cloning mObywatel 2.0 Dark colors (`#1463E0` + `#FFFFFF`, ~5.26:1 WCAG AA). Kept exact mObywatel cobalt; documented AAA for body text / AA for cobalt pills in `theme.css`.
2. **`window.confirm` / `window.prompt` dialogs (`egm-design` Major):** E2E harness (`tests/e2e/helpers/phone.ts:62-64`) hooks `page.on("dialog", d => d.accept())`. Native confirm/prompt dialogs must stay.
3. **Removing `.confirm` class on `ClientPage` (`egm-codebase-details` Minor):** `tests/e2e/helpers/phone.ts:306` selects `.confirm button.btn-primary.btn-xl`. Must keep `.confirm`.
4. **Hiding `QrFrame: N B` telemetry from Citizen (`egm-design` Minor):** E2E & device tooling read `.qr-stats` (`tests/e2e/helpers/phone.ts:258`). Kept `.qr-stats` visible.
5. **Renaming `"Anuluj transakcję"` button on Terminal `request` view (`egm-design` Minor):** `tests/e2e/multi-phone-cuj.spec.ts:135,285` selects `button:has-text('Anuluj transakcję')`. Kept exact `"Anuluj transakcję"` label.

## Round 2 — Convergence Audit
*Pending execution after verification build & E2E.*
