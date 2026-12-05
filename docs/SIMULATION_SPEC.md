# Specyfikacja Symulacji — Handoff dla Agenta Symulacyjnego

> **Cel dokumentu:** Gotowe, kompletne wymagania dla osobnego agenta, który napisze symulator (np. w Pythonie), uruchomi serię testów porównawczych, wygeneruje surowe wyniki (`JSON`/`CSV`) oraz wykresy (`PNG`) do decyzji zespołu i na prezentację finałową B#L.

---

## 1. Pytania badawcze, na które symulacja MUSI odpowiedzieć liczbami

1. **Czy synchronizacja w ogóle się opłaca?** Porównanie `NO_SYNC` (jak szwedzkie terminale EMV offline) vs nasz `VERTEX_ONLY` Gossip przy małej liczbie oszustów (0,1%–1%).
2. **Czy mijanki Bluetooth na ulicy mają sens?** Porównanie `VERTEX_ONLY` (wymiana wyłącznie przy kasie sklepu/apteki) vs `VERTEX_PLUS_STREET_BLE` (dodatkowe losowe mijanki na ulicy) pod kątem:
   - zysku na wykrywaniu oszustów (PLN),
   - **kosztu baterii (% / 10h blackoutu)**,
   - liczby urwanych/niekompletnych paczek przy krótkim kontakcie.
3. **Pełna paczka vs Chunki (ograniczony pakiet)?** Porównanie:
   - `FULL_STATE` (wysyłanie całego stanu terminala — górna granica / Wi-Fi Direct / BLE z delta sync),
   - `CHUNKED_800B` (~40 rekordów — statyczny QR),
   - `CHUNKED_4KB` (~200 rekordów — animowany QR).
4. **Dwa portfele (Pieniądze vs e-Recepty):** Porównanie strategii `MONEY_ONLY_SYNC` vs `DUAL_WALLET_NULLIFIER_SYNC` w scenariuszu darmowych/tanich leków refundowanych (0–5 zł, np. insulina / leki 65+), gdzie sam limit gotówki nie zatrzymuje klonowania recept.
5. **Wartość pozabezpieczeństwowa (Telemetria dla sztabu):** Jak szybko dane o brakach produktów w całym mieście docierają do sztabu, gdy tylko **1–2 punkty w mieście** mają Starlinka / chwilowe łącze (w `NO_SYNC` vs `VERTEX_ONLY`).

---

## 2. Model świata symulacji (Miasto podczas 10-godzinnego blackoutu)

### Topologia
- **Czas symulacji:** `T = 600 minut` (10 godzin — odpowiednik blackoutu w Hiszpanii 28.04.2025), krok `dt = 1 minuta`.
- **Dzielnice:** `D = 4` dzielnice (siatka 2×2), każda ma obszar 2 km × 2 km.
- **Wierzchołki (Sklepy i Apteki):** `M = 40` otwartych punktów (po 10 w dzielnicy: 7 sklepów spożywczych + 3 apteki).
  - Jeden z punktów (lub 2 punkty w mieście) może opcjonalnie symulować „Punkt ze Starlinkiem / chwilowym zasięgiem” do mierzenia czasu dotarcia telemetrii do sztabu.
- **Populacja aktywna podczas blackoutu:** `N = 2000` klientów (skalowalne w configu: `500`, `2000`, `5000`).
  - **Uczciwi klienci (`1 - f`):** np. `99%` lub `99.5%`. W ciągu 10h odwiedzają średnio `2–4` punkty (głównie w swojej dzielnicy, z prawdopodobieństwem `p_cross = 0.15` przechodzą do sąsiedniej dzielnicy — ruch pieszy/powrót z pracy).
  - **Złośliwi aktorzy (`f`):** testować wartości `K = 1`, `K = 5`, `K = 20` oszustów (np. `0.05%`, `0.25%`, `1%`).
    - Strategia oszusta: po każdym zakupie **zamraża/resetuje stan portfela** (wraca do `tx_seq = 1`, `spent = 0`) i **nigdy nie przekazuje paczek Gossip** (usuwa je).
    - Oszust **musi stać w kolejce** w sklepie (czas obsługi + kolejki zależy od obłożenia sklepu) i potrzebuje czasu na przejście/przejazd do kolejnego sklepu (w dzielnicy: 5–10 min; między dzielnicami w korkach bez sygnalizacji: 20–35 min).
- **Model kolejki przy kasie:**
  - Każdy punkt obsługuje średnio `1 klienta / 1.5–2 min` (wolniej w blackoucie — liczenie ręczne).
  - W szczycie (godziny 1–4 blackoutu) obłożenie sklepów rośnie (efekt *panic buying*).

---

## 3. Warianty protokołu do zaimplementowania w symulatorze

### Oś 1: Topologia wymiany danych
1. **`NO_SYNC` (Baseline):** Terminale nie wymieniają żadnych danych przez klientów. Każdy terminal blokuje wyłącznie powtórne oszustwo *u siebie samego* (lokalna baza).
2. **`VERTEX_ONLY` (Tylko wierzchołki — sklepy/apteki):**
   - Wymiana zachodzi wyłącznie podczas płatności w sklepie/aptece.
   - Klient przekazuje terminalowi ostatnią otrzymaną paczkę (lub zmergowany lokalny cache), a terminal przekazuje klientowi swoją wyselekcjonowaną paczkę.
   - **Zużycie baterii klienta na synchronizację w tle:** `0 mA` (tylko ~2–3 s ekranu przy kasie).
   - **Prawdopodobieństwo urwania kontaktu:** `~0%` (klient stoi przy kasie).
3. **`VERTEX_PLUS_STREET_BLE` (Wierzchołki + losowe mijanki BLE na ulicy):**
   - Dodatkowo: gdy dwóch klientów mija się na ulicy (promień 10 m), próbują wymienić paczkę po BLE.
   - **Realistyczne ograniczenia (z badań BLE):**
     - Ciągłe skanowanie BLE w tle zużywa `40 mA` (ok. `1.1%/h` z baterii 3600 mAh → `~11%` baterii w 10h; przetestować też tryb oszczędny `5 mA` z dużo mniejszą szansą wykrycia sąsiada!).
     - Krótki czas mijania (`1–3 s`): przy pełnej paczce lub zakłóceniach prawdopodobieństwo niekompletnego/urwanego transferu `p_drop = 0.30–0.60`.
     - Ograniczenie OS (iOS): część populacji (np. `30%` użytkowników iPhone'ów) nie może skanować BLE w tle → brak udziału w mijankach ulicznych!

### Oś 2: Strategia pakowania danych (jak realizować Full vs Chunki)
1. **`FULL_STATE`:** Terminal przekazuje **całą** swoją lokalną tabelę CRDT (wszystkie znane wpisy `WalletStateRecord`).
   - Zmierzyć, jak rośnie rozmiar paczki (w KB) w czasie `t = 0..600 min`!
   - W trybie delta (dla BLE/Wi-Fi Direct): opcjonalny podwariant `DELTA_SET_RECON` (wysyła tylko wpisy nowsze / brakujące u odbiorcy — mierzy rzeczywisty narzut po deduplikacji).
2. **`CHUNKED_PRIORITY` (Stały budżet bajtów `B`):**
   - Wariant `B = 800 B` (~40 rekordów — statyczny QR).
   - Wariant `B = 4000 B` (~200 rekordów — animowany QR).
   - **Algorytm wyboru rekordów do paczki (Priority Queue):**
     1. Najpierw wszystkie znane rekordy z flagą `FORK_DETECTED` (wykryty oszust) — posortowane od najświeższych.
     2. Następnie rekordy z wysokim wykorzystaniem limitu (`total_spent >= 0.5 * limit`) lub zaktualizowane w ostatnich `30 min` (`hop_count <= 4`).
     3. Pozostałe wolne sloty: **losowa próbka** (anti-entropy) z pozostałych rekordów w lokalnej bazie terminala (gwarantuje, że żaden wpis nie utknie na zawsze!).
   - **Merge (CRDT):** Na każdym terminalu i telefonie:
     - Dla każdego `wallet_id`: bierz `max(max_tx_seq)`, `max(total_spent)`.
     - Jeśli dla tego samego `tx_seq` pojawiają się dwa różne `tx_hash` (albo terminal widzi transakcję z `tx_seq <= known_max_tx_seq` o innym hashu) → ustaw nieodwracalną flagę `FORK_DETECTED = True` i zablokuj transakcję!

### Oś 3: Scenariusze eksperymentalne (Minimum 5 scenariuszy, po min. 20 powtórzeń Monte Carlo na wariant!)
1. **S1 — Dzień / Szczyt blackoutu (Standard):** `N=2000`, `K=5` oszustów działających lokalnie, kolejki aktywne, limit `300 PLN` (`max_single_tx = 80 PLN`).
2. **S2 — Oszust mobilny (Skoki między dzielnicami):** `K=5` oszustów celowo przemieszcza się między 4 dzielnicami autem (korki 25 min/przejazd).
3. **S3 — Noc / Mały ruch (Worst-case):** `N=200` (10x mniejszy ruch), `M=8` dyżurnych punktów, `K=3` oszustów.
4. **S4 — Atak zalewu bufora (Buffer Exhaustion):** Oszust wykonuje dodatkowo 50 mikro-transakcji (np. z podstawionych kont po 1 zł) przed swoim double-spendem — porównanie `FIFO` vs `CHUNKED_PRIORITY`.
5. **S5 — Dwa Portfele (e-Recepty na darmowe leki 65+):** Oszust ma sklonowaną e-Receptę na darmowy lek (cena `0 PLN`, wartość rynkowa `150 PLN`) i objeżdża apteki. Porównanie `MONEY_ONLY_SYNC` (zero ochrony!) vs `DUAL_WALLET_NULLIFIER_SYNC` (8-bajtowy ślepy hash `rx_nullifier`).

---

## 4. Wymagane wyniki i artefakty wyjściowe z symulacji

Agent symulacyjny zapisuje kod w katalogu `simulation/` oraz wyniki w `simulation/results/`:

1. **`summary_metrics.csv` i `summary_metrics.json`** zawierające średnią, medianę i 95. percentyl dla każdej kombinacji `(scenariusz, topologia, rozmiar_paczki)`:
   - `fraud_loss_total_pln` — łączna strata z oszustw (PLN)
   - `fraud_loss_per_attacker_pln` — średnia strata na 1 oszusta (PLN)
   - `fraud_pct_of_volume` — strata jako `%` całego obrotu kryzysowego
   - `successful_double_spends_before_catch` — ile razy oszust zdążył zapłacić, zanim został zablokowany
   - `propagation_t50_min` i `propagation_t90_min` — czas dotarcia informacji o transakcji/oszuście do 50% i 90% sklepów w dzielnicy
   - `avg_packet_bytes` i `max_packet_bytes` — średni i maksymalny rozmiar paczki (B)
   - `battery_drain_pct_10h` — zużycie baterii klienta przez synchronizację w 10h (%)
   - `telemetry_coverage_1_starlink_pct` — `%` sklepów w mieście, których dane o brakach dotarły do sztabu przez 1 punkt z łącznością po 2h / 5h / 10h
2. **4 gotowe, czytelne wykresy PNG (wysoki kontrast, gotowe do wklejenia na slajdy):**
   - `chart_1_fraud_loss_comparison.png` — Strata na 1 oszusta (PLN): `NO_SYNC` vs `VERTEX_ONLY (800B / 4KB / FULL)` vs `STREET_BLE`.
   - `chart_2_ble_vs_vertex_tradeoff.png` — Porównanie `VERTEX_ONLY` vs `STREET_BLE`: minimalny zysk na czasie detekcji vs drastyczny koszt baterii i urwanych paczek.
   - `chart_3_packet_size_scaling.png` — Rozmiar przesyłanej paczki w czasie (`FULL_STATE` rośnie liniowo/szybko vs `CHUNKED_PRIORITY` stały 800 B / 4 KB przy zachowaniu wysokiej wykrywalności).
   - `chart_4_dual_wallet_rx_and_telemetry.png` — (A) Blokowanie klonów darmowych e-Recept (`MONEY_ONLY` vs `NULLIFIER_SYNC`) + (B) Zasięg telemetrii braków dla sztabu z 1 punktem Starlink.
