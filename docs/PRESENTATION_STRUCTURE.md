# Struktura Prezentacji (5 min) — Format: Problem → Ograniczenie → Trade-off → Wynik

> Zbudowana bezpośrednio według wskazówki mentora: jawnie mówimy, **jaki mamy problem**, **czego fizycznie nie da się zrobić**, **jaki świadomy trade-off wybieramy** i **jakie liczby to potwierdzają**.

---

## Slajd 1: Problem (Realny, pokojowy, europejski)
- **Hiszpania i Portugalia, 28 kwietnia 2025:** >50 mln ludzi bez prądu przez 10–16h. W 1. minutę padły płatności kartą, Bizum (BLIK), bankomaty i e-recepty. Sklepy wyrzuciły towar wart dziesiątki mln EUR (*Asedas*), a przed otwartymi punktami stały długie kolejki (*The Guardian*, *Banco de España*).
- **Polska luka dziś:** 13–13,5 mln Polaków ma mObywatela, a przy awarii systemu e-Recept P1 pacjent podpisuje **papierowe oświadczenie pod rygorem karnym** — zero technicznej kontroli przed wykupem leku w 5 aptekach!

## Slajd 2: Czego NIE możemy zrobić (Uczciwość inżynierska — Twierdzenie CAP)
- W 100% odciętej sieci bez internetu i dedykowanych chipów w każdym sklepie **nie da się osiągnąć 0,00% oszustw przy 100% dostępności**.
- Nie możemy wymagać od małych aptek i sklepików kupowania terminali POS z agregatami (jak w Szwecji od VII 2026).
- Nie możemy też zamienić aplikacji w skomplikowany system haseł — **80-letni senior w stresie musi zapłacić 1 kliknięciem**.
- Nie możemy skanować Bluetooth w tle na ulicy — ciągłe skanowanie zjada **10–15% baterii w 10h** i jest blokowane przez **iOS**.

## Slajd 3: Nasze rozwiązanie i świadome Trade-offy
- **Moduł mObywatela (Natychmiastowy Push Update do 13,5 mln ludzi)** + zwykły smartfon z powerbankiem jako terminal sklepu.
- **Dwa Portfele na jednym lekkim protokole (Protobuf + Pre-loaded klucze terminali = 3,6 MB cała Polska):**
  1. **Portfel Pieniędzy:** powiązany z bankiem (eliminuje atak na „słupa”), niski limit/tx (80–100 zł).
  2. **Portfel Uprawnień (e-Recepty / Racjonowanie):** synchronizuje wyłącznie **8-bajtowy ślepy hash recepty** (*nullifier*) — **zero danych medycznych/RODO**, a blokuje klonowanie darmowych leków 65+!
- **Piggyback Gossip TYLKO w wierzchołkach (sklepy/apteki — model Throwbox):**
  - *Trade-off:* Akceptujemy ułamkowe okno ryzyka u złośliwych graczy (bo wg EBC fraud to 0,002%, a wg NYC 2003 / Hiszpanii 2025 >99% ludzi działa uczciwie), w zamian dając **0% drenażu baterii w tle**, **1-klikowy UX**, **ochronę przed masowym okradaniem (fat-tail risk)** oraz **telemetrię braków i ruchów ludności dla sztabu** (gdy choć 1 punkt ma łączność!).

## Slajd 4: Twarde wyniki naszych symulacji (Wykresy z `simulation/results/`)
- **[Wykres 1]** `NO_SYNC` vs `VERTEX_ONLY (800B / 4KB / FULL)` — o ile % Gossip obcina straty z oszustw!
- **[Wykres 2]** `VERTEX_ONLY` vs `STREET_BLE` — dowód liczbowy, dlaczego odrzuciliśmy losowe mijanki na ulicy (bateria + urwane paczki vs mały zysk).
- **[Wykres 3]** Dwa portfele (`MONEY_ONLY` vs `NULLIFIER_SYNC` dla darmowych leków) + zasięg telemetrii dla sztabu z 1 punktem Starlink.

## Slajd 5: Live Demo (100% Offline!)
- 2 urządzenia/okna w trybie offline (OLED High-Contrast, 1 klik dla seniora).
- Oszust kupuje w Sklepie A → zamraża apkę (Rollback).
- Uczciwy klient robi zakupy w Sklepie A i idzie do Apteki B (w tle przelatuje paczka Protobuf — widać dokładny rozmiar w bajtach!).
- Oszust próbuje zapłacić w Aptece B (lub sklonować e-Receptę) → **natychmiastowa blokada OFFLINE!**
- Powrót sieci → rozliczenie, wykrycie forka powiązanego z PESEL-em + **mapa braków produktów dla sztabu**.

## Slajd 6: Wdrożenie i Finansowanie (Realność)
- Nie mówimy „zero kosztów utrzymania” — podpinamy się pod istniejące PKI i zespół **mObywatela (COI)** + banki (**mojeID / KIR**), drastycznie tnąc koszty TCO.
- Źródło finansowania już istnieje: **Program Ochrony Ludności i Obrony Cywilnej 2027–2031 (102,4 mld PLN)** + wymogi unijne **CER / NIS2**.
