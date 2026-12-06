# mTarcza — Overnight `/goal` Backlog & Layout Post-Mortem

Branch: `feat/mobywatel-ui-merged`

## Post-Mortem: Why Wide-Viewport Sztab Shifted Left & Why QA Missed It

### Root Causes of the Wide-Viewport Sztab Layout Shift
1. `.app` switched `max-width` from `520px` (on Klient/Terminal) to `1200px` on `.role-dashboard`. Because `<header class="topbar">` and `<nav class="tabs">` lived inside `.app`, expanding `.app` to `1200px` snapped the header abruptly to the left edge (`x = (W - 1200)/2` instead of `(W - 520)/2`).
2. `.role-dashboard .tabs` kept `margin: 4px 20px 6px` instead of centered `margin: 4px auto 6px`, shifting the pill tab bar hundreds of pixels left relative to Klient/Terminal.
3. `html` lacked `scrollbar-gutter: stable`, adding a subtle horizontal shift whenever vertical page height crossed `100dvh`.

### Why Earlier QA Missed It
1. Existing E2E tests (`role-isolation-and-visibility.spec.ts`, `multi-phone-cuj.spec.ts`) never measured cross-tab `boundingBox()` invariance (`x`, `width`) for `header.topbar` and `nav.tabs` across desktop viewports (`1280x800`, `1440x900`).
2. Live browser QA captured final verification screenshots at narrow mobile widths (`390x844`) or only inspected text visibility/overlap rather than cross-route chrome alignment.
3. Static `gate:anti-ui-slop` inspects CSS patterns via regex, not rendered multi-viewport box geometry.

---

## Prioritized Checklist

- [x] **P0-1 — Zero-jump centered chrome + `scrollbar-gutter: stable`:** Keep `.topbar` (`520px` centered) and `.tabs` (`480px` centered) fixed across all roles, widening only `.content` (`1200px`) on `.role-dashboard`.
- [x] **P0-2 — Multi-viewport geometry E2E regression suite:** Create `tests/e2e/layout-and-responsive.spec.ts` verifying cross-tab `x`/`width` invariance at `1280x800` & `1440x900`, centered `.dash-login`, zero topbar overlap at `360x800`, and zero horizontal overflow across `360x800`, `390x844`, `768x1024`, `1280x800`.
- [x] **P1-1 — Narrow-phone (`<= 400px`) topbar polish:** Prevent brand/badge crowding (`min-width: 0` on `.brand`, `flex-shrink: 0` on `.topbar-right`, tighter padding/gaps under `400px`).
- [x] **P1-2 — Scrollable table containers:** Wrap `.dash-table` (`.dash-table-scroll`) and `.log-table` (`.table-scroll`) in horizontal scroll containers so wide tables never overflow narrow viewports.
- [x] **P1-3 — mObywatel QR card framing & crisp canvas sizing:** Style `.qr-display` and `.qr-scanner` as `#14161A` ContentBox cards and compute exact sharp QR canvas width (`Math.max(200, Math.min(window.innerWidth - 88, 340))`).
- [x] **P1-4 — i18n completeness, stale error clear, production 403 reset msg, >80 PLN limit hint:** Localize `activateAllDemo`, clear stale errors on edit/switch, handle `HTTP 403` cleanly on `Reset demo`, add inline polish on `StaffLogin`, add non-blocking `> 80 PLN` hint on `/terminal`.
- [x] **P2-1 — Final sync, full verification, live preview & desktop/mobile browser QA:** Merged colleague commits `16a966c` + `470596c` from `origin/main`, restarted Vite preview (`http://localhost:4273/`) behind Cloudflare tunnel (`https://ever-comment-sierra-sodium.trycloudflare.com`), passed `typecheck` + `test` (`23/23` core, `23/23` server, `40/40` pwa) + `test:spec` (`35/35`) + `test:backend-fast` + `test:frontend-fast` (`0` anti-ui-slop) + `test:e2e` (`5/5` files, `17/17` tests), and verified live browser (`0.00px` topbar/tabs delta @ `1280x800`, `0` overflow @ `390x844`, `0` console/page errors).

---

## Iteration Log

- **Iteration 1 (P0):** Fixed wide-viewport Sztab jump (`theme.css`: `scrollbar-gutter: stable`, centered `.topbar` & `.tabs` inside full-width `.app` instead of scaling `.app` max-width, role-scoped `.content` width) and created `tests/e2e/layout-and-responsive.spec.ts`.
- **Iteration 2 (P1-1..P1-3 + E2E findings):** `layout-and-responsive.spec.ts` caught a real mobile defect: unwrapped `.dash-table` inside `Terminale` overflowed horizontally at `390x844` while `body { overflow-x: clip }` prevented scrolling to the `Wygeneruj kod` column button. Fixed with `.dash-table-scroll`, `.table-scroll`, narrow-phone `<= 400px` topbar polish, `.qr-display`/`.qr-scanner` ContentBox card framing, `QrDisplay` canvas sizing, and gutter-aware centering check (`chromeCenterX` / `body`). Note: `git push` reported expired credential cache (`terminal prompts disabled`), while `git fetch origin` succeeded and merged colleague commit `16a966c` (`prezka`) cleanly.
- **Iteration 3 (P1-4):** Localized `activateAllDemo` prompt/errors, cleared stale errors on terminal merchant/code input edits and client profile switches, added localized HTTP 403 notice on production `Reset demo`, added mObywatel · mTarcza eyebrow badge on `StaffLogin`, and added non-blocking `> 80 PLN` per-transaction hint on `/terminal`. E2E passed (`5/5` files, `17/17` tests).
- **Iteration 4 (EGM Goldfish Round 1 Triage & Fixes):** Ran fresh isolated `egm-codebase-details` + `egm-design` (`flash`), triaged findings into `docs/goldfish_review_report.md`, and applied all real Blockers/Majors: async AbortController/ref guards across Sztab/Klient/Terminal, checkout lock on merchant switch, visible scan error in Terminal, `>= 48px` touch targets, safe `.status-screen` overflow scrolling, responsive `.dash-bar-row`/`.stats`/`.dash-grid`/QR resize, OLED contrast polish, `Intl.PluralRules` helper, and stronger element-level PL/EN E2E geometry checks.
- **Iteration 5 (EGM Goldfish Round 2 Convergence):** Fresh `egm-codebase-details` audit found 1 CSS specificity Major (`.dash-table .dash-btn` overriding `.dash-btn:disabled` offline/busy state). Fixed via `.dash-table .dash-btn:not(:disabled)`; 0 remaining Blocker/Major issues (`CONVERGED`).
- **Iteration 6 (P2-1 Final Sync & Verification):** Merged `470596c` (`white girl music` — `%xx` auth hardening + `HANDOVER_LIMIT_EXCEEDED`), rebuilt workspaces, restarted Vite preview on `:4273`, passed full `typecheck`, `test` (`86/86`), `test:spec` (`35/35`), `test:backend-fast`, `test:frontend-fast` (`0` anti-ui-slop), `test:e2e` (`5/5` files, `17/17` tests in `69.90 s`), and live desktop/mobile browser QA (`0.00px` chrome shift, `0` console/page errors). Local branch `feat/mobywatel-ui-merged` has all commits ready to push (`git push origin feat/mobywatel-ui-merged` requires refreshing expired GitHub HTTPS credential cache).
