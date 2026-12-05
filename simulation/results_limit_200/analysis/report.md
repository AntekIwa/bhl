# Analiza wyników symulacji

Powtórzeń Monte Carlo na wariant: **100–100** · seed 2026 · nadpisane N: None · czas symulacji: 697.2 s

Wartości: średnia (95% przedział ufności średniej). Redukcja straty liczona względem NO_SYNC na sparowanych powtórzeniach (wspólne liczby losowe), CI z bootstrapu.

## Q1. Czy synchronizacja się opłaca? (strata na oszusta, PLN)

| scen. | wariant | strata/oszusta | % obrotu | udane double-spendy | złapani | redukcja vs NO_SYNC |
|---|---|---|---|---|---|---|
| S1 | Brak synchronizacji | 2 991 (2 988–2 994) | 5.357% | 38.9 | 0.0% | – |
| S1 | Kasa · QR 800 B | 264 (254–274) | 0.497% | 4.8 | 100.0% | 91.2% (90.8%–91.5%) |
| S1 | Kasa · QR 4 KB | 255 (245–266) | 0.481% | 4.7 | 100.0% | 91.5% (91.1%–91.8%) |
| S1 | Kasa · pełny stan | 255 (245–265) | 0.481% | 4.7 | 100.0% | 91.5% (91.1%–91.8%) |
| S1 | Kasa · delta | 255 (245–265) | 0.481% | 4.7 | 100.0% | 91.5% (91.1%–91.8%) |
| S1 | Kasa + BLE 5 mA · 4 KB | 174 (165–183) | 0.328% | 3.7 | 100.0% | 94.2% (93.9%–94.5%) |
| S1 | Kasa + BLE 40 mA · 4 KB | 74 (68–79) | 0.139% | 2.3 | 100.0% | 97.5% (97.4%–97.7%) |
| S1 | Kasa + BLE 40 mA · pełny | 74 (68–79) | 0.139% | 2.3 | 100.0% | 97.5% (97.3%–97.7%) |
| S2 | Brak synchronizacji | 1 326 (1 318–1 333) | 2.448% | 18.1 | 0.0% | – |
| S2 | Kasa · QR 800 B | 164 (153–175) | 0.309% | 3.5 | 100.0% | 87.6% (86.8%–88.4%) |
| S2 | Kasa · QR 4 KB | 118 (111–125) | 0.223% | 2.9 | 100.0% | 91.1% (90.6%–91.6%) |
| S2 | Kasa · pełny stan | 104 (98–110) | 0.196% | 2.8 | 100.0% | 92.2% (91.7%–92.6%) |
| S2 | Kasa · delta | 104 (98–110) | 0.196% | 2.8 | 100.0% | 92.2% (91.8%–92.6%) |
| S2 | Kasa + BLE 5 mA · 4 KB | 86 (80–92) | 0.163% | 2.5 | 100.0% | 93.5% (93.0%–93.9%) |
| S2 | Kasa + BLE 40 mA · 4 KB | 46 (42–50) | 0.087% | 1.9 | 100.0% | 96.5% (96.2%–96.8%) |
| S2 | Kasa + BLE 40 mA · pełny | 28 (26–31) | 0.054% | 1.6 | 100.0% | 97.9% (97.7%–98.1%) |

- **S1:** już najtańszy wariant (QR 800 B przy kasie) obcina stratę o **91.2%** (95% CI 90.8%–91.5%).

- **S2:** już najtańszy wariant (QR 800 B przy kasie) obcina stratę o **87.6%** (95% CI 86.8%–88.4%).
- Fałszywe blokady uczciwych klientów we wszystkich przebiegach: **0**.

## Q2. Mijanki BLE na ulicy vs tylko przy kasie

| scen. | wariant | strata/oszusta | t50 [min] | t90 [min] | bateria / 10 h | urwane paczki BLE |
|---|---|---|---|---|---|---|
| S1 | Kasa · QR 4 KB | 255 (245–266) | 77.8 | 127.3 | 0.03% | 0.0% |
| S1 | Kasa + BLE 5 mA · 4 KB | 174 (165–183) | 58.0 | 99.3 | 1.42% | 35.0% |
| S1 | Kasa + BLE 40 mA · 4 KB | 74 (68–79) | 30.5 | 52.2 | 11.15% | 35.9% |
| S1 | Kasa · pełny stan | 255 (245–265) | 75.8 | 107.4 | 0.02% | 0.0% |
| S1 | Kasa + BLE 40 mA · pełny | 74 (68–79) | 30.1 | 43.0 | 11.13% | 49.6% |
| S2 | Kasa · QR 4 KB | 118 (111–125) | 77.9 | 127.4 | 0.03% | 0.0% |
| S2 | Kasa + BLE 5 mA · 4 KB | 86 (80–92) | 57.5 | 100.6 | 1.42% | 35.1% |
| S2 | Kasa + BLE 40 mA · 4 KB | 46 (42–50) | 30.5 | 53.3 | 11.15% | 35.9% |
| S2 | Kasa · pełny stan | 104 (98–110) | 75.7 | 107.2 | 0.02% | 0.0% |
| S2 | Kasa + BLE 40 mA · pełny | 28 (26–31) | 29.7 | 42.8 | 11.13% | 49.4% |

- **S1:** BLE 40 mA oszczędza 182 zł na oszuście kosztem **+11.1 p.p. baterii** u *każdego* z ~2 000 uczciwych klientów.

## Q3. Pełny stan vs paczki o stałym budżecie (S1)

| wariant | strata/oszusta | t50 [min] | zasięg 90% | śr. paczka [B] | maks. paczka [B] |
|---|---|---|---|---|---|
| Kasa · QR 800 B | 264 (254–274) | 99.7 | 73.3% | 726 | 800 |
| Kasa · QR 4 KB | 255 (245–266) | 77.8 | 98.0% | 3 137 | 4 000 |
| Kasa · delta | 255 (245–265) | 75.8 | 100.0% | 14 405 | 40 248 |
| Kasa · pełny stan | 255 (245–265) | 75.8 | 100.0% | 17 231 | 40 344 |

- DELTA_SET_RECON zmniejsza średnią paczkę tylko o **16.4%** względem FULL_STATE — sprawdź w `sim.py`, względem czego liczona jest delta.

## Q5. Telemetria braków dla sztabu (% punktów w mieście, S1)

| wariant | 1 Starlink 2 h | 5 h | 10 h | 2 Starlinki 2 h | 5 h | 10 h |
|---|---|---|---|---|---|---|
| Brak synchronizacji | 2.5% | 2.5% | 2.5% | 5.0% | 5.0% | 5.0% |
| Kasa · QR 800 B | 22.9% | 92.7% | 99.2% | 44.1% | 100.0% | 100.0% |
| Kasa · QR 4 KB | 22.9% | 100.0% | 100.0% | 44.2% | 100.0% | 100.0% |
| Kasa · pełny stan | 22.9% | 100.0% | 100.0% | 44.2% | 100.0% | 100.0% |
| Kasa + BLE 40 mA · 4 KB | 74.3% | 100.0% | 100.0% | 96.8% | 100.0% | 100.0% |
