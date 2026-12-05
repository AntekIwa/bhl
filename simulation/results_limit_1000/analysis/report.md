# Analiza wyników symulacji

Powtórzeń Monte Carlo na wariant: **100–100** · seed 2026 · nadpisane N: None · czas symulacji: 700.8 s

Wartości: średnia (95% przedział ufności średniej). Redukcja straty liczona względem NO_SYNC na sparowanych powtórzeniach (wspólne liczby losowe), CI z bootstrapu.

## Q1. Czy synchronizacja się opłaca? (strata na oszusta, PLN)

| scen. | wariant | strata/oszusta | % obrotu | udane double-spendy | złapani | redukcja vs NO_SYNC |
|---|---|---|---|---|---|---|
| S1 | Brak synchronizacji | 2 193 (2 189–2 196) | 3.870% | 38.9 | 0.0% | – |
| S1 | Kasa · QR 800 B | 0 (0–0) | 0.000% | 4.8 | 100.0% | 100.0% (100.0%–100.0%) |
| S1 | Kasa · QR 4 KB | 0 (0–0) | 0.000% | 4.7 | 100.0% | 100.0% (100.0%–100.0%) |
| S1 | Kasa · pełny stan | 0 (0–0) | 0.000% | 4.7 | 100.0% | 100.0% (100.0%–100.0%) |
| S1 | Kasa · delta | 0 (0–0) | 0.000% | 4.7 | 100.0% | 100.0% (100.0%–100.0%) |
| S1 | Kasa + BLE 5 mA · 4 KB | 0 (0–0) | 0.000% | 3.7 | 100.0% | 100.0% (100.0%–100.0%) |
| S1 | Kasa + BLE 40 mA · 4 KB | 0 (0–0) | 0.000% | 2.3 | 100.0% | 100.0% (100.0%–100.0%) |
| S1 | Kasa + BLE 40 mA · pełny | 0 (0–0) | 0.000% | 2.3 | 100.0% | 100.0% (100.0%–100.0%) |
| S2 | Brak synchronizacji | 526 (518–533) | 0.957% | 18.1 | 0.0% | – |
| S2 | Kasa · QR 800 B | 0 (0–0) | 0.000% | 3.3 | 100.0% | 100.0% (100.0%–100.0%) |
| S2 | Kasa · QR 4 KB | 0 (0–0) | 0.000% | 2.9 | 100.0% | 100.0% (100.0%–100.0%) |
| S2 | Kasa · pełny stan | 0 (0–0) | 0.000% | 2.8 | 100.0% | 100.0% (100.0%–100.0%) |
| S2 | Kasa · delta | 0 (0–0) | 0.000% | 2.8 | 100.0% | 100.0% (100.0%–100.0%) |
| S2 | Kasa + BLE 5 mA · 4 KB | 0 (0–0) | 0.000% | 2.5 | 100.0% | 100.0% (100.0%–100.0%) |
| S2 | Kasa + BLE 40 mA · 4 KB | 0 (0–0) | 0.000% | 1.8 | 100.0% | 100.0% (100.0%–100.0%) |
| S2 | Kasa + BLE 40 mA · pełny | 0 (0–0) | 0.000% | 1.7 | 100.0% | 100.0% (100.0%–100.0%) |

- **S1:** już najtańszy wariant (QR 800 B przy kasie) obcina stratę o **100.0%** (95% CI 100.0%–100.0%).

- **S2:** już najtańszy wariant (QR 800 B przy kasie) obcina stratę o **100.0%** (95% CI 100.0%–100.0%).
- Fałszywe blokady uczciwych klientów we wszystkich przebiegach: **0**.

## Q2. Mijanki BLE na ulicy vs tylko przy kasie

| scen. | wariant | strata/oszusta | t50 [min] | t90 [min] | bateria / 10 h | urwane paczki BLE |
|---|---|---|---|---|---|---|
| S1 | Kasa · QR 4 KB | 0 (0–0) | 77.5 | 127.9 | 0.03% | 0.0% |
| S1 | Kasa + BLE 5 mA · 4 KB | 0 (0–0) | 57.3 | 97.3 | 1.42% | 34.8% |
| S1 | Kasa + BLE 40 mA · 4 KB | 0 (0–0) | 30.2 | 49.9 | 11.15% | 35.9% |
| S1 | Kasa · pełny stan | 0 (0–0) | 75.8 | 107.4 | 0.02% | 0.0% |
| S1 | Kasa + BLE 40 mA · pełny | 0 (0–0) | 30.0 | 43.0 | 11.13% | 49.4% |
| S2 | Kasa · QR 4 KB | 0 (0–0) | 77.7 | 127.1 | 0.03% | 0.0% |
| S2 | Kasa + BLE 5 mA · 4 KB | 0 (0–0) | 57.0 | 97.2 | 1.42% | 35.0% |
| S2 | Kasa + BLE 40 mA · 4 KB | 0 (0–0) | 30.0 | 49.2 | 11.15% | 35.8% |
| S2 | Kasa · pełny stan | 0 (0–0) | 75.7 | 107.2 | 0.02% | 0.0% |
| S2 | Kasa + BLE 40 mA · pełny | 0 (0–0) | 29.7 | 42.8 | 11.13% | 49.4% |

- **S1:** BLE 40 mA oszczędza 0 zł na oszuście kosztem **+11.1 p.p. baterii** u *każdego* z ~2 000 uczciwych klientów.

## Q3. Pełny stan vs paczki o stałym budżecie (S1)

| wariant | strata/oszusta | t50 [min] | zasięg 90% | śr. paczka [B] | maks. paczka [B] |
|---|---|---|---|---|---|
| Kasa · QR 800 B | 0 (0–0) | 97.1 | 80.8% | 726 | 800 |
| Kasa · QR 4 KB | 0 (0–0) | 77.5 | 99.8% | 3 136 | 4 000 |
| Kasa · delta | 0 (0–0) | 75.8 | 100.0% | 14 408 | 40 248 |
| Kasa · pełny stan | 0 (0–0) | 75.8 | 100.0% | 17 232 | 40 343 |

- DELTA_SET_RECON zmniejsza średnią paczkę tylko o **16.4%** względem FULL_STATE — sprawdź w `sim.py`, względem czego liczona jest delta.

## Q5. Telemetria braków dla sztabu (% punktów w mieście, S1)

| wariant | 1 Starlink 2 h | 5 h | 10 h | 2 Starlinki 2 h | 5 h | 10 h |
|---|---|---|---|---|---|---|
| Brak synchronizacji | 2.5% | 2.5% | 2.5% | 5.0% | 5.0% | 5.0% |
| Kasa · QR 800 B | 22.9% | 93.0% | 99.1% | 44.1% | 100.0% | 100.0% |
| Kasa · QR 4 KB | 22.9% | 100.0% | 100.0% | 44.2% | 100.0% | 100.0% |
| Kasa · pełny stan | 22.9% | 100.0% | 100.0% | 44.2% | 100.0% | 100.0% |
| Kasa + BLE 40 mA · 4 KB | 72.5% | 100.0% | 100.0% | 96.8% | 100.0% | 100.0% |
