# Analiza wyników symulacji

Powtórzeń Monte Carlo na wariant: **4–4** · seed 2026 · nadpisane N: None · czas symulacji: 50.4 s

Wartości: średnia (95% przedział ufności średniej). Redukcja straty liczona względem NO_SYNC na sparowanych powtórzeniach (wspólne liczby losowe), CI z bootstrapu.

> ⚠️ Tylko 4 powtórzeń — przedziały ufności są szerokie; do wniosków na prezentację użyj ≥ 50.

## Q1. Czy synchronizacja się opłaca? (strata na oszusta, PLN)

| scen. | wariant | strata/oszusta | % obrotu | udane double-spendy | złapani | redukcja vs NO_SYNC |
|---|---|---|---|---|---|---|
| S1 | Brak synchronizacji | 2 896 (2 888–2 904) | 5.120% | 39.0 | 0.0% | – |
| S1 | Kasa · QR 800 B | 175 (150–200) | 0.324% | 4.9 | 100.0% | 94.0% (93.2%–94.7%) |
| S1 | Kasa · QR 4 KB | 167 (146–188) | 0.310% | 4.8 | 100.0% | 94.2% (93.5%–94.9%) |
| S1 | Kasa · pełny stan | 163 (136–190) | 0.303% | 4.8 | 100.0% | 94.4% (93.5%–95.3%) |
| S1 | Kasa · delta | 163 (136–190) | 0.303% | 4.8 | 100.0% | 94.4% (93.5%–95.3%) |
| S1 | Kasa + BLE 5 mA · 4 KB | 111 (70–152) | 0.206% | 4.1 | 100.0% | 96.2% (94.9%–97.3%) |
| S1 | Kasa + BLE 40 mA · 4 KB | 22 (-1–45) | 0.041% | 2.5 | 100.0% | 99.2% (98.5%–99.7%) |
| S1 | Kasa + BLE 40 mA · pełny | 17 (2–32) | 0.032% | 2.1 | 100.0% | 99.4% (99.0%–99.9%) |
| S2 | Brak synchronizacji | 1 220 (1 164–1 276) | 2.216% | 18.0 | 0.0% | – |
| S2 | Kasa · QR 800 B | 79 (56–102) | 0.147% | 3.4 | 100.0% | 93.5% (91.7%–94.8%) |
| S2 | Kasa · QR 4 KB | 70 (32–108) | 0.130% | 3.2 | 100.0% | 94.3% (90.8%–96.3%) |
| S2 | Kasa · pełny stan | 42 (35–49) | 0.078% | 2.9 | 100.0% | 96.6% (96.3%–97.0%) |
| S2 | Kasa · delta | 42 (35–49) | 0.078% | 2.9 | 100.0% | 96.6% (96.3%–97.0%) |
| S2 | Kasa + BLE 5 mA · 4 KB | 23 (4–42) | 0.043% | 2.6 | 100.0% | 98.1% (96.8%–99.4%) |
| S2 | Kasa + BLE 40 mA · 4 KB | 4 (1–7) | 0.007% | 2.1 | 100.0% | 99.7% (99.4%–99.9%) |
| S2 | Kasa + BLE 40 mA · pełny | 3 (1–5) | 0.006% | 2.0 | 100.0% | 99.8% (99.7%–99.9%) |
| S3 | Brak synchronizacji | 340 (340–340) | 6.647% | 7.0 | 0.0% | – |
| S3 | Kasa · QR 800 B | 340 (340–340) | 6.647% | 7.0 | 0.0% | 0.0% (0.0%–0.0%) |
| S3 | Kasa · QR 4 KB | 340 (340–340) | 6.647% | 7.0 | 0.0% | 0.0% (0.0%–0.0%) |
| S3 | Kasa · pełny stan | 340 (340–340) | 6.647% | 7.0 | 0.0% | 0.0% (0.0%–0.0%) |
| S3 | Kasa · delta | 340 (340–340) | 6.647% | 7.0 | 0.0% | 0.0% (0.0%–0.0%) |
| S3 | Kasa + BLE 5 mA · 4 KB | 340 (340–340) | 6.647% | 7.0 | 0.0% | 0.0% (0.0%–0.0%) |
| S3 | Kasa + BLE 40 mA · 4 KB | 340 (340–340) | 6.647% | 7.0 | 0.0% | 0.0% (0.0%–0.0%) |
| S3 | Kasa + BLE 40 mA · pełny | 340 (340–340) | 6.647% | 7.0 | 0.0% | 0.0% (0.0%–0.0%) |

- **S1:** już najtańszy wariant (QR 800 B przy kasie) obcina stratę o **94.0%** (95% CI 93.2%–94.7%).

- **S2:** już najtańszy wariant (QR 800 B przy kasie) obcina stratę o **93.5%** (95% CI 91.7%–94.8%).

- **S3:** już najtańszy wariant (QR 800 B przy kasie) obcina stratę o **0.0%** (95% CI 0.0%–0.0%).
- Fałszywe blokady uczciwych klientów we wszystkich przebiegach: **0**.

## Q2. Mijanki BLE na ulicy vs tylko przy kasie

| scen. | wariant | strata/oszusta | t50 [min] | t90 [min] | bateria / 10 h | urwane paczki BLE |
|---|---|---|---|---|---|---|
| S1 | Kasa · QR 4 KB | 167 (146–188) | 78.2 | 129.9 | 0.03% | 0.0% |
| S1 | Kasa + BLE 5 mA · 4 KB | 111 (70–152) | 56.8 | 98.4 | 1.42% | 35.9% |
| S1 | Kasa + BLE 40 mA · 4 KB | 22 (-1–45) | 30.8 | 50.9 | 11.15% | 36.0% |
| S1 | Kasa · pełny stan | 163 (136–190) | 76.1 | 107.8 | 0.02% | 0.0% |
| S1 | Kasa + BLE 40 mA · pełny | 17 (2–32) | 30.1 | 42.6 | 11.13% | 49.0% |
| S2 | Kasa · QR 4 KB | 70 (32–108) | 76.2 | 124.8 | 0.03% | 0.0% |
| S2 | Kasa + BLE 5 mA · 4 KB | 23 (4–42) | 56.5 | 100.5 | 1.42% | 35.6% |
| S2 | Kasa + BLE 40 mA · 4 KB | 4 (1–7) | 31.8 | 50.6 | 11.15% | 35.7% |
| S2 | Kasa · pełny stan | 42 (35–49) | 74.7 | 107.4 | 0.02% | 0.0% |
| S2 | Kasa + BLE 40 mA · pełny | 3 (1–5) | 30.5 | 43.4 | 11.13% | 49.6% |
| S3 | Kasa · QR 4 KB | 340 (340–340) | 0.4 | 166.8 | 0.01% | 0.0% |
| S3 | Kasa + BLE 5 mA · 4 KB | 340 (340–340) | 0.4 | 166.8 | 1.40% | 0.0% |
| S3 | Kasa + BLE 40 mA · 4 KB | 340 (340–340) | 0.4 | 145.0 | 11.12% | 28.1% |
| S3 | Kasa · pełny stan | 340 (340–340) | 0.4 | 166.8 | 0.01% | 0.0% |
| S3 | Kasa + BLE 40 mA · pełny | 340 (340–340) | 0.4 | 148.5 | 11.12% | 46.6% |

- **S1:** BLE 40 mA oszczędza 145 zł na oszuście kosztem **+11.1 p.p. baterii** u *każdego* z ~2 000 uczciwych klientów.

## Q3. Pełny stan vs paczki o stałym budżecie (S1)

| wariant | strata/oszusta | t50 [min] | zasięg 90% | śr. paczka [B] | maks. paczka [B] |
|---|---|---|---|---|---|
| Kasa · QR 800 B | 175 (150–200) | 97.1 | 71.9% | 727 | 800 |
| Kasa · QR 4 KB | 167 (146–188) | 78.2 | 100.0% | 3 136 | 4 000 |
| Kasa · delta | 163 (136–190) | 76.1 | 100.0% | 14 478 | 40 186 |
| Kasa · pełny stan | 163 (136–190) | 76.1 | 100.0% | 17 305 | 40 445 |

- DELTA_SET_RECON zmniejsza średnią paczkę tylko o **16.3%** względem FULL_STATE — sprawdź w `sim.py`, względem czego liczona jest delta.

## S4. Atak zalewu bufora: FIFO vs kolejka priorytetowa

| wariant | strata/oszusta | złapani | t50 [min] |
|---|---|---|---|
| Brak synchronizacji | 2 100 (2 041–2 159) | 0.0% | – |
| Kasa · QR 800 B | 84 (60–108) | 100.0% | 101.6 |
| Kasa · QR 4 KB | 72 (52–92) | 100.0% | 80.4 |
| Kasa · pełny stan | 72 (52–92) | 100.0% | 76.0 |
| FIFO 800 B | 88 (68–108) | 100.0% | 96.0 |
| FIFO 4 KB | 72 (52–92) | 100.0% | 76.4 |

## Q4. Dwa portfele — sklonowana darmowa e-Recepta (S5)

| wariant | strata/oszusta (wart. rynkowa) | udane wykupy klonów | złapani |
|---|---|---|---|
| Brak synchronizacji | 1 650 (1 650–1 650) | 11.0 | 0.0% |
| Tylko pieniądze · 800 B | 1 650 (1 650–1 650) | 11.0 | 0.0% |
| Tylko pieniądze · 4 KB | 1 650 (1 650–1 650) | 11.0 | 0.0% |
| Dwa portfele · 800 B | 832 (684–981) | 5.6 | 100.0% |
| Dwa portfele · 4 KB | 802 (682–923) | 5.3 | 100.0% |

- **800B:** nullifier e-Recept obcina stratę o **49.5%** (95% CI 41.8%–56.8%) względem synchronizacji samych pieniędzy.

- **4KB:** nullifier e-Recept obcina stratę o **51.4%** (95% CI 44.5%–57.7%) względem synchronizacji samych pieniędzy.

## Q5. Telemetria braków dla sztabu (% punktów w mieście, S1)

| wariant | 1 Starlink 2 h | 5 h | 10 h | 2 Starlinki 2 h | 5 h | 10 h |
|---|---|---|---|---|---|---|
| Brak synchronizacji | 2.5% | 2.5% | 2.5% | 5.0% | 5.0% | 5.0% |
| Kasa · QR 800 B | 23.8% | 94.4% | 98.8% | 46.2% | 100.0% | 100.0% |
| Kasa · QR 4 KB | 23.8% | 100.0% | 100.0% | 46.2% | 100.0% | 100.0% |
| Kasa · pełny stan | 23.8% | 100.0% | 100.0% | 46.2% | 100.0% | 100.0% |
| Kasa + BLE 40 mA · 4 KB | 76.9% | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% |
