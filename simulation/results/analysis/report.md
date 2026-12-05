# Analiza wyników symulacji

Powtórzeń Monte Carlo na wariant: **100–100** · seed 2026 · nadpisane N: None · czas symulacji: 1104.3 s

Wartości: średnia (95% przedział ufności średniej). Redukcja straty liczona względem NO_SYNC na sparowanych powtórzeniach (wspólne liczby losowe), CI z bootstrapu.

## Q1. Czy synchronizacja się opłaca? (strata na oszusta, PLN)

| scen. | wariant | strata/oszusta | % obrotu | udane double-spendy | złapani | redukcja vs NO_SYNC |
|---|---|---|---|---|---|---|
| S1 | Brak synchronizacji | 2 893 (2 889–2 896) | 5.106% | 38.9 | 0.0% | – |
| S1 | Kasa · QR 800 B | 167 (158–176) | 0.310% | 4.8 | 100.0% | 94.2% (93.9%–94.5%) |
| S1 | Kasa · QR 4 KB | 159 (150–168) | 0.295% | 4.7 | 100.0% | 94.5% (94.2%–94.8%) |
| S1 | Kasa · pełny stan | 158 (149–167) | 0.294% | 4.7 | 100.0% | 94.5% (94.2%–94.8%) |
| S1 | Kasa · delta | 158 (149–167) | 0.294% | 4.7 | 100.0% | 94.5% (94.2%–94.8%) |
| S1 | Kasa + BLE 5 mA · 4 KB | 85 (78–93) | 0.159% | 3.6 | 100.0% | 97.0% (96.8%–97.3%) |
| S1 | Kasa + BLE 40 mA · 4 KB | 18 (15–22) | 0.034% | 2.3 | 100.0% | 99.4% (99.2%–99.5%) |
| S1 | Kasa + BLE 40 mA · pełny | 18 (15–21) | 0.033% | 2.3 | 100.0% | 99.4% (99.3%–99.5%) |
| S2 | Brak synchronizacji | 1 226 (1 218–1 233) | 2.231% | 18.1 | 0.0% | – |
| S2 | Kasa · QR 800 B | 70 (64–76) | 0.130% | 3.3 | 100.0% | 94.3% (93.8%–94.8%) |
| S2 | Kasa · QR 4 KB | 40 (35–44) | 0.074% | 2.9 | 100.0% | 96.7% (96.4%–97.1%) |
| S2 | Kasa · pełny stan | 30 (27–34) | 0.056% | 2.8 | 100.0% | 97.5% (97.2%–97.8%) |
| S2 | Kasa · delta | 30 (27–34) | 0.056% | 2.8 | 100.0% | 97.5% (97.2%–97.8%) |
| S2 | Kasa + BLE 5 mA · 4 KB | 22 (18–25) | 0.040% | 2.5 | 100.0% | 98.2% (98.0%–98.5%) |
| S2 | Kasa + BLE 40 mA · 4 KB | 4 (3–5) | 0.007% | 1.9 | 100.0% | 99.7% (99.6%–99.8%) |
| S2 | Kasa + BLE 40 mA · pełny | 1 (1–2) | 0.002% | 1.7 | 100.0% | 99.9% (99.9%–99.9%) |
| S3 | Brak synchronizacji | 340 (340–340) | 6.695% | 7.0 | 0.0% | – |
| S3 | Kasa · QR 800 B | 324 (318–330) | 6.398% | 6.8 | 12.0% | 4.7% (3.0%–6.6%) |
| S3 | Kasa · QR 4 KB | 324 (318–330) | 6.398% | 6.8 | 12.0% | 4.7% (3.0%–6.6%) |
| S3 | Kasa · pełny stan | 324 (318–330) | 6.398% | 6.8 | 12.0% | 4.7% (3.1%–6.5%) |
| S3 | Kasa · delta | 324 (318–330) | 6.398% | 6.8 | 12.0% | 4.7% (3.1%–6.7%) |
| S3 | Kasa + BLE 5 mA · 4 KB | 324 (318–330) | 6.398% | 6.8 | 12.0% | 4.7% (3.1%–6.6%) |
| S3 | Kasa + BLE 40 mA · 4 KB | 324 (318–330) | 6.398% | 6.8 | 12.0% | 4.7% (3.1%–6.5%) |
| S3 | Kasa + BLE 40 mA · pełny | 324 (318–330) | 6.398% | 6.8 | 12.0% | 4.7% (3.1%–6.6%) |

- **S1:** już najtańszy wariant (QR 800 B przy kasie) obcina stratę o **94.2%** (95% CI 93.9%–94.5%).

- **S2:** już najtańszy wariant (QR 800 B przy kasie) obcina stratę o **94.3%** (95% CI 93.8%–94.8%).

- **S3:** już najtańszy wariant (QR 800 B przy kasie) obcina stratę o **4.7%** (95% CI 3.1%–6.6%).
- Fałszywe blokady uczciwych klientów we wszystkich przebiegach: **0**.

## Q2. Mijanki BLE na ulicy vs tylko przy kasie

| scen. | wariant | strata/oszusta | t50 [min] | t90 [min] | bateria / 10 h | urwane paczki BLE |
|---|---|---|---|---|---|---|
| S1 | Kasa · QR 4 KB | 159 (150–168) | 77.6 | 127.6 | 0.03% | 0.0% |
| S1 | Kasa + BLE 5 mA · 4 KB | 85 (78–93) | 57.4 | 97.6 | 1.42% | 34.6% |
| S1 | Kasa + BLE 40 mA · 4 KB | 18 (15–22) | 30.4 | 50.1 | 11.15% | 35.8% |
| S1 | Kasa · pełny stan | 158 (149–167) | 75.8 | 107.4 | 0.02% | 0.0% |
| S1 | Kasa + BLE 40 mA · pełny | 18 (15–21) | 30.0 | 43.0 | 11.13% | 49.4% |
| S2 | Kasa · QR 4 KB | 40 (35–44) | 77.8 | 126.9 | 0.03% | 0.0% |
| S2 | Kasa + BLE 5 mA · 4 KB | 22 (18–25) | 57.1 | 96.9 | 1.42% | 34.8% |
| S2 | Kasa + BLE 40 mA · 4 KB | 4 (3–5) | 30.2 | 49.6 | 11.15% | 35.8% |
| S2 | Kasa · pełny stan | 30 (27–34) | 75.7 | 107.2 | 0.02% | 0.0% |
| S2 | Kasa + BLE 40 mA · pełny | 1 (1–2) | 29.7 | 42.8 | 11.13% | 49.4% |
| S3 | Kasa · QR 4 KB | 324 (318–330) | 0.5 | 181.7 | 0.01% | 0.0% |
| S3 | Kasa + BLE 5 mA · 4 KB | 324 (318–330) | 0.5 | 175.3 | 1.40% | 27.0% |
| S3 | Kasa + BLE 40 mA · 4 KB | 324 (318–330) | 0.5 | 172.6 | 11.12% | 31.0% |
| S3 | Kasa · pełny stan | 324 (318–330) | 0.5 | 181.7 | 0.01% | 0.0% |
| S3 | Kasa + BLE 40 mA · pełny | 324 (318–330) | 0.5 | 173.6 | 11.12% | 31.8% |

- **S1:** BLE 40 mA oszczędza 141 zł na oszuście kosztem **+11.1 p.p. baterii** u *każdego* z ~2 000 uczciwych klientów.

## Q3. Pełny stan vs paczki o stałym budżecie (S1)

| wariant | strata/oszusta | t50 [min] | zasięg 90% | śr. paczka [B] | maks. paczka [B] |
|---|---|---|---|---|---|
| Kasa · QR 800 B | 167 (158–176) | 97.1 | 73.0% | 726 | 800 |
| Kasa · QR 4 KB | 159 (150–168) | 77.6 | 99.4% | 3 137 | 4 000 |
| Kasa · delta | 158 (149–167) | 75.8 | 100.0% | 14 408 | 40 248 |
| Kasa · pełny stan | 158 (149–167) | 75.8 | 100.0% | 17 232 | 40 343 |

- DELTA_SET_RECON zmniejsza średnią paczkę tylko o **16.4%** względem FULL_STATE — sprawdź w `sim.py`, względem czego liczona jest delta.

## S4. Atak zalewu bufora: FIFO vs kolejka priorytetowa

| wariant | strata/oszusta | złapani | t50 [min] |
|---|---|---|---|
| Brak synchronizacji | 2 083 (2 070–2 096) | 0.0% | – |
| Kasa · QR 800 B | 79 (73–86) | 100.0% | 110.8 |
| Kasa · QR 4 KB | 69 (63–75) | 100.0% | 81.1 |
| Kasa · pełny stan | 66 (60–71) | 100.0% | 75.9 |
| FIFO 800 B | 74 (68–80) | 100.0% | 97.0 |
| FIFO 4 KB | 66 (60–71) | 100.0% | 76.3 |

## Q4. Dwa portfele — sklonowana darmowa e-Recepta (S5)

| wariant | strata/oszusta (wart. rynkowa) | udane wykupy klonów | złapani |
|---|---|---|---|
| Brak synchronizacji | 1 650 (1 650–1 650) | 11.0 | 0.0% |
| Tylko pieniądze · 800 B | 1 650 (1 650–1 650) | 11.0 | 0.0% |
| Tylko pieniądze · 4 KB | 1 650 (1 650–1 650) | 11.0 | 0.0% |
| Dwa portfele · 800 B | 890 (858–921) | 5.9 | 99.6% |
| Dwa portfele · 4 KB | 799 (771–826) | 5.3 | 100.0% |

- **800B:** nullifier e-Recept obcina stratę o **46.1%** (95% CI 44.2%–48.1%) względem synchronizacji samych pieniędzy.

- **4KB:** nullifier e-Recept obcina stratę o **51.6%** (95% CI 49.9%–53.3%) względem synchronizacji samych pieniędzy.

## Q5. Telemetria braków dla sztabu (% punktów w mieście, S1)

| wariant | 1 Starlink 2 h | 5 h | 10 h | 2 Starlinki 2 h | 5 h | 10 h |
|---|---|---|---|---|---|---|
| Brak synchronizacji | 2.5% | 2.5% | 2.5% | 5.0% | 5.0% | 5.0% |
| Kasa · QR 800 B | 22.9% | 93.4% | 99.2% | 44.1% | 100.0% | 100.0% |
| Kasa · QR 4 KB | 22.9% | 100.0% | 100.0% | 44.2% | 100.0% | 100.0% |
| Kasa · pełny stan | 22.9% | 100.0% | 100.0% | 44.2% | 100.0% | 100.0% |
| Kasa + BLE 40 mA · 4 KB | 72.9% | 100.0% | 100.0% | 97.0% | 100.0% | 100.0% |
