# Analiza wyników symulacji

Powtórzeń Monte Carlo na wariant: **100–100** · seed 2026 · nadpisane N: None · czas symulacji: 688.0 s

Wartości: średnia (95% przedział ufności średniej). Redukcja straty liczona względem NO_SYNC na sparowanych powtórzeniach (wspólne liczby losowe), CI z bootstrapu.

## Q1. Czy synchronizacja się opłaca? (strata na oszusta, PLN)

| scen. | wariant | strata/oszusta | % obrotu | udane double-spendy | złapani | redukcja vs NO_SYNC |
|---|---|---|---|---|---|---|
| S1 | Brak synchronizacji | 3 096 (3 094–3 098) | 7.617% | 39.0 | 0.0% | – |
| S1 | Kasa · QR 800 B | 363 (353–373) | 0.957% | 4.8 | 100.0% | 88.3% (88.0%–88.6%) |
| S1 | Kasa · QR 4 KB | 363 (353–373) | 0.957% | 4.8 | 100.0% | 88.3% (88.0%–88.6%) |
| S1 | Kasa · pełny stan | 363 (353–373) | 0.957% | 4.8 | 100.0% | 88.3% (88.0%–88.6%) |
| S1 | Kasa · delta | 363 (353–373) | 0.957% | 4.8 | 100.0% | 88.3% (88.0%–88.6%) |
| S1 | Kasa + BLE 5 mA · 4 KB | 260 (251–269) | 0.688% | 3.5 | 100.0% | 91.6% (91.3%–91.9%) |
| S1 | Kasa + BLE 40 mA · 4 KB | 158 (151–165) | 0.420% | 2.2 | 100.0% | 94.9% (94.7%–95.1%) |
| S1 | Kasa + BLE 40 mA · pełny | 165 (158–171) | 0.436% | 2.3 | 100.0% | 94.7% (94.5%–94.9%) |
| S2 | Brak synchronizacji | 1 428 (1 421–1 436) | 3.666% | 18.1 | 0.0% | – |
| S2 | Kasa · QR 800 B | 211 (204–217) | 0.558% | 2.9 | 100.0% | 85.2% (84.8%–85.7%) |
| S2 | Kasa · QR 4 KB | 199 (193–205) | 0.528% | 2.7 | 100.0% | 86.1% (85.6%–86.4%) |
| S2 | Kasa · pełny stan | 199 (193–205) | 0.528% | 2.7 | 100.0% | 86.1% (85.6%–86.5%) |
| S2 | Kasa · delta | 199 (193–205) | 0.528% | 2.7 | 100.0% | 86.1% (85.7%–86.5%) |
| S2 | Kasa + BLE 5 mA · 4 KB | 160 (154–166) | 0.424% | 2.2 | 100.0% | 88.8% (88.4%–89.2%) |
| S2 | Kasa + BLE 40 mA · 4 KB | 115 (110–119) | 0.304% | 1.7 | 100.0% | 92.0% (91.7%–92.3%) |
| S2 | Kasa + BLE 40 mA · pełny | 115 (111–120) | 0.306% | 1.7 | 100.0% | 91.9% (91.6%–92.2%) |

- **S1:** już najtańszy wariant (QR 800 B przy kasie) obcina stratę o **88.3%** (95% CI 88.0%–88.6%).

- **S2:** już najtańszy wariant (QR 800 B przy kasie) obcina stratę o **85.2%** (95% CI 84.8%–85.7%).
- Fałszywe blokady uczciwych klientów we wszystkich przebiegach: **0**.

## Q2. Mijanki BLE na ulicy vs tylko przy kasie

| scen. | wariant | strata/oszusta | t50 [min] | t90 [min] | bateria / 10 h | urwane paczki BLE |
|---|---|---|---|---|---|---|
| S1 | Kasa · QR 4 KB | 363 (353–373) | 78.4 | 125.7 | 0.03% | 0.0% |
| S1 | Kasa + BLE 5 mA · 4 KB | 260 (251–269) | 59.8 | 99.3 | 1.42% | 34.6% |
| S1 | Kasa + BLE 40 mA · 4 KB | 158 (151–165) | 32.2 | 60.2 | 11.15% | 35.9% |
| S1 | Kasa · pełny stan | 363 (353–373) | 75.7 | 107.7 | 0.02% | 0.0% |
| S1 | Kasa + BLE 40 mA · pełny | 165 (158–171) | 30.0 | 42.9 | 11.13% | 49.5% |
| S2 | Kasa · QR 4 KB | 199 (193–205) | 78.1 | 126.2 | 0.03% | 0.0% |
| S2 | Kasa + BLE 5 mA · 4 KB | 160 (154–166) | 58.7 | 100.0 | 1.42% | 34.7% |
| S2 | Kasa + BLE 40 mA · 4 KB | 115 (110–119) | 32.5 | 59.9 | 11.15% | 35.9% |
| S2 | Kasa · pełny stan | 199 (193–205) | 75.4 | 107.0 | 0.02% | 0.0% |
| S2 | Kasa + BLE 40 mA · pełny | 115 (111–120) | 29.8 | 42.9 | 11.13% | 49.5% |

- **S1:** BLE 40 mA oszczędza 205 zł na oszuście kosztem **+11.1 p.p. baterii** u *każdego* z ~2 000 uczciwych klientów.

## Q3. Pełny stan vs paczki o stałym budżecie (S1)

| wariant | strata/oszusta | t50 [min] | zasięg 90% | śr. paczka [B] | maks. paczka [B] |
|---|---|---|---|---|---|
| Kasa · QR 800 B | 363 (353–373) | 96.4 | 82.3% | 726 | 800 |
| Kasa · QR 4 KB | 363 (353–373) | 78.4 | 98.1% | 3 138 | 4 000 |
| Kasa · delta | 363 (353–373) | 75.7 | 100.0% | 14 117 | 40 231 |
| Kasa · pełny stan | 363 (353–373) | 75.7 | 100.0% | 17 231 | 40 343 |

- DELTA_SET_RECON zmniejsza średnią paczkę tylko o **18.1%** względem FULL_STATE — sprawdź w `sim.py`, względem czego liczona jest delta.

## Q5. Telemetria braków dla sztabu (% punktów w mieście, S1)

| wariant | 1 Starlink 2 h | 5 h | 10 h | 2 Starlinki 2 h | 5 h | 10 h |
|---|---|---|---|---|---|---|
| Brak synchronizacji | 2.5% | 2.5% | 2.5% | 5.0% | 5.0% | 5.0% |
| Kasa · QR 800 B | 23.0% | 92.6% | 99.1% | 44.3% | 99.9% | 100.0% |
| Kasa · QR 4 KB | 23.0% | 100.0% | 100.0% | 44.4% | 100.0% | 100.0% |
| Kasa · pełny stan | 23.0% | 100.0% | 100.0% | 44.4% | 100.0% | 100.0% |
| Kasa + BLE 40 mA · 4 KB | 74.6% | 100.0% | 100.0% | 96.8% | 100.0% | 100.0% |
