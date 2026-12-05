# mTarcza — Offline-First Kryzysowy System Płatności i e-Recept

*   **Author:** antek
*   **Status:** Draft
*   **Date:** 2026-12-05

--------------------------------------------------------------------------------

## Overview

**mTarcza** to offline-first protokół kryzysowych płatności i realizacji e-Recept projektowany jako moduł aplikacji **mObywatel** (z prototypem w formie progresywnej aplikacji webowej PWA + backendu rozliczeniowego w TypeScript).

System pozwala obywatelom kupować podstawowe dobra (wodę, żywność, leki) oraz realizować e-Recepty podczas całkowitego braku prądu i internetu (blackoutu), używając zwykłych smartfonów zamiast dedykowanych terminali POS. Aby ograniczyć wielokrotne wydawanie tych samych środków (double-spending) i klonowanie recept bez dostępu do sieci, terminale w sklepach i aptekach przekazują telefonom klientów podpisane kryptograficznie paczki stanów w formacie **Protobuf**, a klienci nieświadomie przenoszą je do kolejnych punktów sprzedaży (**Piggyback Gossip wyłącznie w wierzchołkach**). Po powrocie sieci (lub przez pojedynczy punkt z łącznością) Centrala rozlicza sklepy, wykrywa kryptograficzne dowody oszustw i udostępnia sztabowi kryzysowemu zanonimizowaną mapę braków towaru oraz ruchów ludności.

## The Problem

Podczas rozległego blackoutu w **Hiszpanii i Portugalii (28 kwietnia 2025, >50 mln osób bez prądu przez 10–16 godzin)** awaria sieci energetycznej wyłączyła infrastrukturę cyfrową w ciągu minut:

1. **Paraliż płatności i handlu:** Terminale kartowe, portfele mobilne, system płatności natychmiastowych (Bizum) i bankomaty przestały działać. Ludzie nie mieli gotówki przy sobie, przed otwartymi sklepami tworzyły się długie kolejki, a mniejsze punkty zamykały drzwi. Według stowarzyszenia *Asedas* sieci spożywcze straciły dziesiątki milionów euro na niesprzedanym, psującym się towarze.
2. **Paraliż aptek i luka w polskich e-Receptach (P1):** Bez połączenia z centralnym systemem P1 (Centrum e-Zdrowia) polska procedura awaryjna opiera się wyłącznie na papierowym oświadczeniu pacjenta pod rygorem odpowiedzialności karnej. Apteki nie mają żadnego mechanizmu technicznego, który wykryłby wielokrotne wykupienie tej samej recepty — w tym darmowych leków refundowanych 65+ (0 zł) — w kilku aptekach.
3. **Ograniczenia rozwiązań rynkowych:** Wdrożony od 1 lipca 2026 r. szwedzki model płatności kartowych offline (*Sveriges Riksbank*) wymaga certyfikowanego terminala POS z zasilaniem awaryjnym, nie działa w małych sklepach bez takiego sprzętu, nie obsługuje e-Recept ani racjonowania, a terminale pozostają przez 7 dni odizolowanymi wyspami bez wymiany informacji o nadużyciach.
4. **Ślepota sztabu kryzysowego:** Gdy sieci komórkowe padają po 2–4 godzinach od wyczerpania baterii BTS (w Hiszpanii stabilny zasięg spadł do ~40% użytkowników), sztab nie wie, w których dzielnicach kończy się woda lub leki ani dokąd przemieszczają się mieszkańcy.

**Proponowane rozwiązanie:**
Wykorzystanie istniejącej bazy **13–13,5 mln użytkowników mObywatela** do wdrożenia jedną aktualizacją push dwuportfelowego systemu offline (Portfel Pieniędzy powiązany z bankiem + Portfel e-Recept chroniony ślepym hashem) z pasywną synchronizacją między terminalami przez klientów przy kasie.

## Goals

*   **Dostępność 100% offline dla klienta i sprzedawcy:** Przeprowadzenie pełnej transakcji (płatność i/lub realizacja e-Recepty) na zwykłych smartfonach w trybie samolotowym bez zewnętrznego terminala POS.
*   **Prostota użycia w stresie (UX dla 80-latka):** Ekran klienta ograniczony do 1 głównej akcji z trybem wysokiego kontrastu (OLED Black) oszczędzającym baterię; bezpieczeństwo i synchronizacja działają pod spodem bez udziału użytkownika.
*   **Ograniczenie szkód z double-spendingu i klonowania recept bez sieci:**
    *   Natychmiastowa blokada ponownego użycia zamrożonego stanu w tym samym sklepie.
    *   Propagacja stanów między sklepami wyłącznie w wierzchołkach (`VERTEX_ONLY`, 0% zużycia baterii na skanowanie w tle) przez kompaktowe paczki Protobuf podpisywane pre-loaded kluczami terminali.
    *   Ochrona darmowych e-Recept (0 zł) przez synchronizację 8-bajtowych ślepych hashy (`nullifier`) bez ujawniania danych medycznych ani PESEL-u.
*   **Zabezpieczenie przed nadużyciem na wiele telefonów i „na słupa”:**
    *   Jeden główny telefon na PESEL z 7-dniowym certyfikatem (brak możliwości przełączenia bez zwrotu online lub wygaśnięcia).
    *   Portfel pieniężny powiązany z weryfikacją bankową (środki/zdolność na koncie), oddzielony od niskiego bonu podstawowego.
*   **Pełne rozliczenie, wykrywanie konfliktów i telemetria po powrocie sieci:** Centrala (Node.js + TypeScript + SQLite) weryfikuje łańcuchy transakcji, wykrywa forki (niepodważalny dowód kryptograficzny przypisany do tożsamości), rozlicza uczciwe sklepy i prezentuje sztabowi zanonimizowaną mapę braków produktów oraz przepływu ludzi.
*   **Decyzje oparte na danych z symulacji:** Porównanie wariantów `NO_SYNC`, `VERTEX_ONLY` (`Lokalny <= 4 przeskoki` vs `Hybryda`, paczki `800 B` / `4 KB` / `FULL`) oraz `STREET_BLE` w dedykowanym symulatorze przed prezentacją finałową.

## Non-Goals

*   **Brak gwarancji 0,00% oszustw w sieci całkowicie odciętej:** Zgodnie z twierdzeniem CAP system nie próbuje osiągnąć zerowego fraudu kosztem dostępności; celem jest ograniczenie ryzyka ogonowego (bounded loss) poniżej akceptowalnego progu bankowego.
*   **Brak losowych mijanek Bluetooth (BLE) między przechodniami na ulicy:** Odrzucone ze względu na zużycie baterii (30–80 mA, tj. 10–15% w 10h), blokadę ciągłego skanowania w tle na iOS oraz urywanie paczek przy krótkim kontakcie.
*   **Brak papierowych kodów QR z PIN-em (tryb 0% baterii) w MVP:** Papierowy QR nie posiada procesora do podpisania kwoty i jest podatny na kradzież PIN-u przez nieuczciwego sprzedawcę. W wizji produkcyjnej tryb 0% baterii opiera się na pasywnym chipie NFC polskiego e-Dowodu.
*   **Brak forka kodu źródłowego Android/iOS mObywatela w MVP:** Publiczny kod COI obejmuje jedynie fragment UI bez backendu i kluczy; jego kompilacja w 16 godzin jest obarczona zbyt wysokim ryzykiem. Prototyp budujemy jako PWA stylizowaną na moduł mObywatela.
*   **Brak natywnego Bluetooth BLE w pierwszym przebiegu PWA:** Przeglądarka nie pozwala na tryb serwera BLE telefon-do-telefonu; prototyp wykorzystuje kod QR przy oddzielonej warstwie transportu (gotowej do ewentualnego spakowania przez Capacitor).
*   **Brak całkowitego zastępowania gotówki:** System uzupełnia gotówkę (szczególnie w nagłym blackoucie bez dostępu do bankomatów oraz przy e-Receptach i racjonowaniu), ale nie działa po całkowitym rozładowaniu telefonów obu stron.

## Open Questions

*   **Pytanie 1 (Zasięg propagacji Gossip — Lokalny vs Hybryda):** Symulacja (`docs/SIMULATION_SPEC.md`) ma rozstrzygnąć liczbowo, czy w wariancie Hybrydowym globalne zużyte e-Recepty nie zapychają małych paczek QR kosztem lokalnego wykrywania oszustw finansowych, i jaki sztywny podział slotów (np. osobna pula miejsc na alarmy `FORK` i recepty) jest optymalny.
*   **Pytanie 2 (Dokładne limity kwotowe w demo i w produkcji):** Do potwierdzenia docelowe wartości `max_single_tx` (wstępnie 80–100 PLN) oraz `max_total_allowance` (wstępnie 300–500 PLN) i sposób ich parametryzacji z poziomu certyfikatu.
*   **Pytanie 3 (Podział prac na 3 osoby):** Przypisanie konkretnych modułów (Rdzeń Protobuf/Crypto + PWA Klient/Terminal + Backend/Panel Sztabu + Symulator) przed rozpoczęciem implementacji.
*   **Pytanie 4 (Utrata telefonu głównego tuż przed blackoutem):** Przy 7-dniowej blokadzie zmiany telefonu (`Lease`) uczciwy użytkownik po zgubieniu telefonu czeka do 7 dni na nowy certyfikat; otwarte pozostaje, czy w produkcji przewidzieć awaryjny wyjątek (np. ręczne unieważnienie w placówce banku z niższym limitem).

## Critical User Journeys (CUJs)

### CUJ 1: Zakup podstawowych produktów offline przez seniora (1-klikowy UX + Gossip w tle)

*   **Given**: Klient posiada aktywny, podpisany wcześniej online 7-dniowy certyfikat portfela bankowego (limit 300 PLN, `max_single_tx = 80 PLN`). Oba telefony (klienta i sklepu spożywczego) działają w trybie samolotowym bez dostępu do internetu. Terminal sklepu ma wgrany wcześniej katalog kluczy publicznych terminali oraz lokalną bazę CRDT.
*   **When**: Kasjer wpisuje kwotę (45 PLN) i kategorię (Woda / Żywność) na terminalu i wyświetla kod QR żądania płatności (zawierający losowy `merchant_nonce` oraz paczkę Gossip z ostatnich transakcji). Klient otwiera aplikację w trybie wysokiego kontrastu OLED, naciska jeden przycisk „Zapłać”, skanuje QR sklepu i pokazuje wygenerowany QR potwierdzenia (podpisana transakcja + paczka Gossip przyniesiona z poprzedniego sklepu). Kasjer skanuje QR klienta.
*   **Then**: Terminal weryfikuje offline podpis klienta, zgodność `merchant_nonce`, ważność certyfikatu względem własnego zegara oraz brak konfliktu w lokalnej bazie CRDT. Transakcja zostaje zapisana w 100% kompletnym rejestrze rozliczeniowym sklepu, obie strony łączą paczki Gossip przez CRDT, a na ekranie pojawia się wyraźne zielone potwierdzenie bez żadnego połączenia z siecią.

### CUJ 2: Realizacja darmowej e-Recepty offline i blokada klonu w drugiej aptece

*   **Given**: Pacjent ma zapisaną lokalnie w aplikacji ważną, podpisaną e-Receptę na lek refundowany (cena 0 PLN dla seniora 65+). Apteka A i Apteka B działają całkowicie offline. Oszust sklonował zapis tej samej e-Recepty na zamrożonym stanie aplikacji.
*   **When**: Oszust realizuje e-Receptę w Aptece A. Apteka A zapisuje w swoim rejestrze wydanie leku i dodaje do swojej paczki Gossip wyłącznie 8-bajtowy ślepy hash `SHA256(prescription_id + salt)[0..8]` z flagą `DISPENSED` (bez nazwy leku i bez danych osobowych). Uczciwy klient z kolejki robi zakupy w Aptece A, a następnie przechodzi do Apteki B, przekazując w tle paczkę Gossip. Oszust próbuje zrealizować sklonowaną receptę w Aptece B.
*   **Then**: Apteka B wylicza offline 8-bajtowy hash przedstawionej e-Recepty, znajduje dopasowanie w lokalnym zbiorze `DISPENSED` i natychmiast odrzuca wydanie leku na czerwonym ekranie alarmowym. Żaden pośredniczący klient ani sklep nie poznał nazwy leku ani tożsamości pacjenta.

### CUJ 3: Atak zamrożenia aplikacji (Double-Spending) zatrzymany offline przez Gossip

*   **Given**: Oszust posiada ważny portfel z limitem 300 PLN. Sklep A i Sklep B działają w trybie samolotowym.
*   **When**: Oszust płaci 80 PLN w Sklepie A (`tx_seq = 1`, hash `H1`), a następnie uruchamia funkcję symulującą zamrożenie/cofnięcie stanu aplikacji (wraca do `tx_seq = 0`, `spent = 0`) i usuwa otrzymaną paczkę Gossip. W międzyczasie uczciwy klient robi zakupy w Sklepie A i następnie w Sklepie B, przenosząc w tle podpisaną przez Sklep A paczkę Protobuf zawierającą rekord `(wallet_oszust, seq = 1, spent = 80, hash = H1)`. Oszust wchodzi do Sklepu B i próbuje zapłacić 80 PLN z `tx_seq = 1` (hash `H2`).
*   **Then**: Sklep B wykrywa dwa różne hashe (`H1 != H2`) dla tego samego `wallet_id` i `tx_seq = 1`. Transakcja zostaje natychmiast odrzucona (Sklep B nie traci pieniędzy), a portfel oszusta otrzymuje nieodwracalną flagę `FORK_DETECTED` z dowodem kryptograficznym, która trafia na szczyt kolejki priorytetowej kolejnych paczek Gossip.

### CUJ 4: Powrót sieci — rozliczenie, egzekucja oszustw i telemetria dla sztabu kryzysowego

*   **Given**: Po zakończeniu blackoutu (lub w punkcie ze Starlinkiem / chwilowym zasięgiem 2G) terminale sklepów i aptek odzyskują połączenie z Centralą (Node.js + SQLite). W pamięci terminali znajdują się zaległe transakcje, w tym co najmniej jedna nieprzechwycona offline próba double-spendingu z dwóch odległych dzielnic.
*   **When**: Terminale wysyłają zbiorcze paczki Protobuf do Centrali.
*   **Then**: Centrala weryfikuje wszystkie podpisy, rozlicza uczciwe sklepy w ramach gwarantowanego limitu, wykrywa wszystkie forki w łańcuchach transakcji i mapuje anonimowe `wallet_id` oszustów na konta bankowe/PESEL do windykacji. Równocześnie dashboard sztabu kryzysowego aktualizuje zanonimizowaną mapę zużycia zasobów (woda, żywność, leki) w dzielnicach oraz kierunki przepływu ludności wyliczone z przejść paczek między punktami.
