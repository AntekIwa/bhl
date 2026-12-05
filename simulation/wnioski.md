# Wnioski z symulacji „Dwa Portfele” (blackout 10 h)

Symulacja Monte Carlo: 100 powtórzeń na wariant, seed 2026, wspólne liczby losowe dla wszystkich wariantów.
Wartości to średnie, w nawiasach 95% przedział ufności.
Źródła: `results/analysis/report.md` oraz przebiegi z różnymi limitami w `results_limit_{100,200,300,500,1000}/`.

## 1. Synchronizacja przy kasie

- **S1, dzień i szczyt blackoutu:** strata na oszusta spada z **2 893 zł do 167 zł (−94%)** już w najtańszym wariancie, czyli paczce QR 800 B przy kasie.
- **S2, oszust jeżdżący między dzielnicami:** podobnie, z 1 226 zł do 70 zł (−94%).
- **Każdy oszust zostaje złapany (100%).** Po złapaniu zdąży jeszcze wykonać średnio ~4,8 udanych podwójnych wydań.
- **Fałszywe blokady uczciwych klientów: 0** we wszystkich przebiegach, scenariuszach i limitach.
- **S3, noc i mały ruch:** tylko −4,7% straty, a złapanych 12% oszustów. Gossip potrzebuje ruchu, bo bez klientów nikt nie przenosi danych między sklepami. Nocą trzeba więc niskiego limitu albo innego kanału.

## 2. Mijanki BLE na ulicy

| S1 | strata/oszusta | t50 | bateria / 10 h |
|---|---|---|---|
| tylko kasa, 4 KB | 159 zł | 78 min | 0,03% |
| + BLE 5 mA | 85 zł | 57 min | 1,4% |
| + BLE 40 mA | 18 zł | 30 min | 11,1% |

- Przy BLE 40 mA każdy oszust kosztuje ok. 141 zł mniej, ale **każdy z ~2 000 uczciwych użytkowników Androida** płaci za to 11 punktami procentowymi baterii.
- **Rekomendacja:** domyślnie tylko kasa, a BLE 5 mA jako opcja albo tryb na czas szczytu.
- Mijanki BLE mniej więcej podwajają liczbę przekazań: ~12 tys. przy kasie i ~12,5 tys. w mijankach. Ok. 36% paczek przesyłanych przez BLE się urywa.

## 3. Rozmiar paczki

- **Paczka 4 KB:**
  - prawie dorównuje pełnemu stanowi: 159 zł vs 158 zł straty;
  - dociera do 99,4% sklepów, a pełny stan do 100%.
- **Paczka 800 B:** niewiele gorsza, 167 zł straty i zasięg 73%.
- **Pełny stan rośnie do ~40 KB.** To za dużo na QR, więc bez BLE przy kasie jest niepraktyczny.
- **DELTA wychodzi tylko o 16% mniejsza od pełnego stanu, co jest podejrzane.** Model zakłada, że nadawca z góry zna stan odbiorcy, a i tak delta niewiele daje. Wynik wymaga weryfikacji.
- **Wniosek: stały budżet 800 B–4 KB z kolejką priorytetową wystarcza.**

## 4. Atak zalewem bufora (S4)

- **Oszust z 50 mikrotransakcjami po każdym zakupie** nie zatyka protokołu: strata wynosi 66–79 zł, złapanych jest 100%.
- **FIFO i kolejka priorytetowa dają podobne wyniki:** 74 zł vs 79 zł przy 800 B. Priorytety nie przynoszą wyraźnej korzyści w tym modelu ataku.

## 5. Dwa Portfele i e-Recepta (S5)

- **Gdy synchronizowane są same pieniądze,** sklonowana darmowa recepta przechodzi zawsze: 1 650 zł straty na oszusta, 0% złapanych.
- **Nullifier e-Recepty w drugim portfelu** obcina stratę o **46% przy 800 B i o 52% przy 4 KB**, a złapanych jest ~100%.
- Recepty trzeba więc synchronizować osobno, synchronizacja samych pieniędzy ich nie chroni.

## 6. Telemetria dla sztabu (dlaczego Starlink)

- **Terminale ze Starlinkiem lub 2G (1–2 w mieście) to jedyne punkty z łącznością.** Gossip zbiera do nich stan braków ze wszystkich sklepów.
- **Bez synchronizacji** sztab widzi tylko sklep ze Starlinkiem: 2,5% miasta, a przy dwóch Starlinkach 5%.
- **Przy kasie z jednym Starlinkiem:**
  - po 2 h: 23% sklepów;
  - po 5 h: 93–100%;
  - po 10 h: 100%.
- **Dwa Starlinki** dają po 2 h 44%. Z BLE 40 mA: 97%.
- **Wniosek:** wystarczą 1–2 punkty z łącznością, żeby po kilku godzinach sztab miał obraz całego miasta.

## 7. Limit portfela offline

Strata na oszusta w zł:

| wariant (S1) | 100 | 200 | 300 | 500 | 1000 |
|---|---|---|---|---|---|
| Brak synchronizacji | 3 096 | 2 991 | 2 893 | 2 693 | 2 193 |
| Kasa · QR 800 B | 363 | 264 | 167 | 31 | 0 |
| Kasa + BLE 40 mA | 158 | 74 | 18 | 0,5 | 0 |

Uczciwy obrót (S1, wszystkie warianty) w zł:

| | 100 | 200 | ≥ 300 |
|---|---|---|---|
| obrót | 187 tys. (**−30%**) | 263 tys. (−1,5%) | 267 tys. |

- **Bez synchronizacji oszust zawsze wyłudza ok. 3 200 zł**, a limit tylko przesuwa granicę, od której liczymy to jako stratę.
- **Z synchronizacją oszust zostaje złapany po ok. 5 sklepach, czyli ok. 400–460 zł.** Przy limicie ≥ 500 zł zostaje zablokowany, zanim przekroczy limit.
- **Zbyt niski limit szkodzi uczciwym:** przy 100 zł ludzie nie kupią ~30% tego, czego potrzebują.
- **Rekomendacja: limit 300–500 zł razem z maksymalną kwotą 80 zł na transakcję.** Fałszywych blokad jest 0 przy każdym limicie.

## 8. Założenia i ograniczenia modelu

- **Miasto:** 4 dzielnice, 40 punktów (w tym 12 aptek), 2 000 klientów, 5 oszustów.
- **Uczciwi klienci:** 2–4 wizyty, panika zakupowa w godz. 1–4, zakupy po N(45, 18) zł, maksymalnie 80 zł.
- **Oszust nie dostosowuje się do sytuacji:**
  - płaci stałe 80 zł w każdym nowym sklepie sklonowanym portfelem;
  - kończy po pierwszej blokadzie;
  - nie unika zsynchronizowanych sklepów, nie zwiększa kwot, nie atakuje kilkoma klonami równolegle.

  **Wyniki to więc optymistyczna dolna granica strat.**
- **Wymiana przy kasie nigdy nie zawodzi**, a telefon uczciwego klienta zawsze ma aktualny stan portfela. Stąd 0 fałszywych blokad. Model nie uwzględnia zgubionego czy zresetowanego telefonu ani wielu urządzeń na jednym koncie.
- **Popyt uczciwych klientów ma pułap ok. 320 zł**, więc model nie pokaże korzyści z limitu wyższego niż 300 zł.
- **Kryptografia i ataki na sam protokół nie są modelowane:** fałszywe paczki, podszywanie się pod terminal, zmowa kasjera.
- **BLE:** tylko Android (iOS to 30%), mijanki wyłącznie w obrębie dzielnicy, prawdopodobieństwo zerwania paczki 30–60%.
- **Pomiary:** model nie liczy przeskoków pojedynczej transakcji, tylko czas propagacji (t50 i t90).
- **Przedziały ufności** mówią o precyzji w obrębie modelu, a nie o pewności co do rzeczywistości.

## 9. Podsumowanie w jednym zdaniu

Synchronizacja „na doczepkę” do płatności przy kasie, z paczkami 800 B–4 KB, bez kosztu dla baterii i bez fałszywych blokad, obcina straty o ~94% i daje sztabowi obraz miasta po kilku godzinach. Pozwala też bezpiecznie ustawić limit offline na 300–500 zł. Nie działa jednak nocą przy małym ruchu, a wyniki zakładają nieadaptacyjnego oszusta.
