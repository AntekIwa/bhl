---
name: anti-ui-slop
description: >-
  Design engineering standards for building high-craft web UIs, product landing pages,
  and interactive showcases without generic AI slop. Activate when creating or polishing
  HTML/CSS/JS frontend interfaces, animations, 3D visuals, or grid layouts.
---

# Anti-UI-Slop & Design Engineering Guide (v1.1)

## Step 0 — Ask Before Applying

Unless the user explicitly asked to apply `anti-ui-slop` in their message, briefly ask the user before starting implementation whether they want you to enforce the `anti-ui-slop` design-engineering standards for the current frontend task (or prefer another style).

---

## 1. Visual Restraint, Polarity & Domain Fit (Zero AI Slop)
- **No default slop palettes**: Never use ubiquitous purple-to-cyan gradients (`#6366f1`, `#38bdf8`, `#a855f7`, `#c084fc`, `#818cf8`), `background-clip: text` gradient headlines, ambient blur blobs, or cursor spotlight border halos (`.bento-spotlight`).
- **Domain-matched polarity**: Never default blindly to dark mode. Match light vs. dark surfaces to the subject matter (e.g., an Apple-grade cleanroom or precision light palette `#FFFFFF` / `#F5F7FA` / `#F7F9FB` paired with dark typography and a single disciplined functional accent, reserving deep dark contrast for an intentional cinema/focus section).
- **No irrelevant SaaS tropes**: Never force monthly/annual subscription pricing toggles or generic 3-tier SaaS cards onto deep-tech, hardware, or custom-enterprise offerings—model domain-accurate evaluation, deployment, or custom pilot flows instead.
- **Full-page craft parity**: Keep lower sections (telemetry, benchmarks, workflows, deployment, footer) at the exact same sculptural craft, animation rigor, and typographic polish as the hero.

## 2. Typography, Inline Patches & Clean Microcopy
- **Zero monospace pixel-art UI or canvas text**: Never put wide-tracked monospace (`Menlo`, `JetBrains Mono`, `ui-monospace`) inside bordered rectangular navbar pills, section eyebrows, or HTML5 Canvas `ctx.font`. Pair crisp proportional sans (`-apple-system, BlinkMacSystemFont, "SF Pro Display", "Plus Jakarta Sans", sans-serif`) with `font-variant-numeric: tabular-nums` for live metrics, reserving monospace strictly for subtle unboxed telemetry only if truly warranted.
- **Restrained non-wrapping italic patches**: When highlighting a headline phrase in editorial italic (`Instrument Serif` or serif italic), keep the emphasized phrase unbroken on one line (`white-space: nowrap`) inside a soft tinted patch backdrop (`.italic-patch`), and exercise strict restraint (**at most 3–4 patches per page**).
- **Zero UI label artifacts**: Omit redundant `: ON` / `: OFF` text when active pill fill or dot state already communicates status, and never leak raw keyboard shortcut hints such as `[D]` inside visible button labels.

## 3. Hero, Navigation & Viewport Framing
- **Separate copy from 3D visuals**: Keep the hero lockup (kicker, tight display H1, concise subcopy, 1–2 pill CTAs) cleanly above or beside an unobstructed product stage rather than scattering cards over the focal render.
- **Liquid-glass floating navbar**: Use a compact centered pill navbar with a smoothly sliding liquid-glass active indicator (`#nav-glass-pill`) tracking active scroll sections, and gracefully retract or fade the bar while the viewport is inside a full-immersion cinema section, restoring it upon exit.
- **Single-viewport discipline**: Non-runway sections (interactive compare stages, 2-column data showcases, benchmark tables) must fit comfortably inside a single `1440×900` desktop viewport beneath the floating navbar (`section height <= 820px`) without vertical crowding or clipped controls.

## 4. 3D, WebGL & Canvas Craft
- **No faceted low-poly 2D quads**: Render primary 3D hardware via smooth **WebGL GLSL** SDF/PBR shaders (analytical normals, ambient occlusion, Fresnel highlights) with a crisp anti-aliased vector fallback when WebGL is unavailable.
- **Studio-matched cyclorama**: Match the WebGL canvas clear/background color seamlessly to the surrounding page surface (e.g., bright studio cyclorama on light pages rather than an abrupt dark box).
- **WebGL camera frustum margin**: When normalizing UV by `min(uRes.x, uRes.y)`, enforce `visibleHalfHeight = |ro.z| * (0.5 / focal) >= 1.40` (with sufficient raymarch cutoff `t`) so rotating or exploded 3D geometry never clips at top, bottom, or sides.
- **Instrument-grade 2D canvases**: Give inspection and comparison canvases authentic geometric detail (layered tracks, pads/vias, perimeter ticks, calibrated scale bars, soft radial gradients) and pause offscreen canvases via `IntersectionObserver` so scrolling stays locked at 60/120 FPS.

## 5. Layout Packing & Pixel-Flush Alignment
- **Mathematically packed CSS grids**: Ensure multi-column Bento or telemetry card spans sum to an exact multiple of the column count across every breakpoint (`2+1`, `1+2`, or clean pairs—zero orphan empty cells).
- **Pixel-flush asymmetric columns**: In 2-column split sections (e.g., editorial narrative + photo on the left, chart/instrument card on the right), apply `align-items: stretch` on the grid and `height: 100%; display: flex; flex-direction: column; justify-content: space-between` with a flexible visual/chart container (`flex: 1`) and balanced metadata footer so both columns align flush at top and bottom (`Math.abs(rightBottom - leftBottom) <= 2px`).

## 6. Scroll Choreography & Cinema Mode
- **Sticky pinning**: Always set `overflow-x: clip` (never `overflow-x: hidden`) on `body` so `position: sticky` runways pin reliably across browsers.
- **True Cinema Mode (Dark Immersion + Unboxed Stage)**: Smoothly transition the viewport background from light to deep cinema dark when entering a multi-phase showcase and back to light on exit. Place the animated visual **unboxed** directly on the dark stage, paired on the left with a clean **unboxed editorial accordion** (no heavy boxed copy container) and an actionable CTA.
- **Magnetic detent scroll locking**: Drive sticky phase runways through a smooth detent curve (`detentProgress`) so each chapter snaps gently into place and holds attention briefly before advancing instead of drifting ambiguously.
- **Varied sticky mechanics**: Never repeat the same scroll mechanic back-to-back—vary choreography across successive sticky sections (e.g., cinema dark cross-fade showcase -> horizontal filmstrip/reel scrub left-to-right -> vertical card-stack progression bottom-to-top).
- **Compositor-only transitions**: Never write `transition: all`. Animate `transform` and `opacity` explicitly (`150ms–240ms`, `cubic-bezier(0.22, 1, 0.36, 1)`), add `:active { transform: scale(0.97); }` tactile feedback, open modals from `scale(0.95)`, and honor `prefers-reduced-motion`.

## 7. Enterprise Data Viz, Real Photography & Full-Bleed Footer
- **Curated presets + animated SVG charts (no toy range sliders)**: Replace generic `<input type="range">` sliders in enterprise analytics/ROI sections with curated domain preset pills driving smooth `stroke-dashoffset` SVG charts, and style SVG value labels with `paint-order: stroke; stroke: <bg>; stroke-width: 4px–5px` halos so numbers never collide with curves.
- **Authentic domain photography**: Incorporate real, high-resolution, color-harmonized domain photos with crisp caption strips where relevant instead of synthetic wireframe placeholders.
- **Full-bleed bespoke footer & overscroll continuity**: Use a full-bleed, palette-matched bespoke SVG/illustrated panoramic footer scene that frames links cleanly without visual interference, and match the root document/overscroll background color to the footer's bottom edge so macOS/iOS rubber-band overscrolling never reveals a harsh white gap underneath.

## 8. Automated & Live Visual Finish Gate
Before finalizing any web UI task, verify:
1. **Syntax**: All JS modules pass `node --check`.
2. **Automated structural checks**: Verify DOM ID parity, grid-packing span multiples, `overflow-x: clip`, zero `transition: all`, zero disallowed slop CSS patterns, zero monospace fonts inside `ctx.font`, WebGL `visibleHalfHeight >= 1.40`, clean button microcopy (no `: ON` / `[D]`), and restrained italic patches (`<= 4`).
3. **Live Browser Visual QA (`1440×900`)**: Inspect the running page via the browser subagent and verify `0` console errors, single-viewport fit (`<= 820px` for non-runway sections), pixel-flush column bottom alignment (`<= 2px` delta), crisp SVG/canvas label spacing, cinema dark/light transitions, and inspect captured screenshots directly before concluding.
