# mTarcza: dokumentacja projektu

**BEST Hacking League 2026, ścieżka Software: „Cyfrowa Tarcza: systemy odporne na kryzys”**

mTarcza to kryzysowy moduł mObywatela. Działa na zwykłych smartfonach bez prądu w sieci i bez internetu i pozwala
**płacić w sklepach oraz realizować e-Recepty**. Telefony klienta i kasjera wymieniają dwa podpisane kody QR. Ochronę
przed podwójnym wydaniem zapewnia *Piggyback Gossip*: telefony klientów przy okazji zakupów przenoszą między sklepami
ostrzeżenia o oszustach. Po powrocie sieci Centrala rozlicza sklepy, wykrywa nadużycia i pokazuje sztabowi kryzysowemu
obraz sytuacji: co się kończy, w której dzielnicy i dokąd przemieszczają się ludzie.

Ten dokument jest wymaganą dokumentacją projektu. Wykorzystane rozwiązania opisują sekcje 2 i 5–10, a wykorzystane
technologie sekcja 4. Dokument opisuje też testy, uruchomienie i ograniczenia prototypu. Szczegółowe analizy są w dokumentach podlinkowanych w [sekcji 13](#13-dokumenty-szczegółowe).

---

## Spis treści

1. [Problem](#1-problem)
2. [Wykorzystane rozwiązania (w skrócie)](#2-wykorzystane-rozwiązania-w-skrócie)
3. [Role i kluczowe scenariusze](#3-role-i-kluczowe-scenariusze)
4. [Wykorzystane technologie](#4-wykorzystane-technologie)
5. [Architektura](#5-architektura)
6. [Protokół transakcji offline](#6-protokół-transakcji-offline)
7. [Gossip i CRDT](#7-gossip-i-crdt)
8. [Centrala: API, rozliczenie i baza danych](#8-centrala-api-rozliczenie-i-baza-danych)
9. [Bezpieczeństwo i prywatność](#9-bezpieczeństwo-i-prywatność)
10. [Projekt interfejsu](#10-projekt-interfejsu)
11. [Testy, symulacje i jakość kodu](#11-testy-symulacje-i-jakość-kodu)
12. [Uruchomienie i pokaz](#12-uruchomienie-i-pokaz)
13. [Dokumenty szczegółowe](#13-dokumenty-szczegółowe)
14. [Ograniczenia i dalszy rozwój](#14-ograniczenia-i-dalszy-rozwój)

---

## 1. Problem

W blackoucie w Hiszpanii i Portugalii (28.04.2025, ponad 50 mln osób przez 10–16 h) w ciągu kilku minut przestały
działać terminale kartowe, płatności mobilne i bankomaty. Ludzie bez gotówki nie mogli kupić wody ani jedzenia, a sklepy
zamykały się z pełnymi półkami.

Problemy, na które odpowiada mTarcza:

- **Płatności:** bez sieci nie da się zapłacić niczym poza gotówką.
- **e-Recepty:** bez połączenia z systemem P1 apteka nie ma technicznego sposobu, żeby wykryć wielokrotną realizację tej
  samej recepty, także darmowej (leki 65+ za 0 zł).
- **Rozwiązania rynkowe:** szwedzkie płatności kartowe offline (od 1.07.2026) wymagają certyfikowanego terminala z
  zasilaniem awaryjnym. Terminale nie wymieniają się informacjami o nadużyciach i nie obsługują recept.
- **Brak obrazu sytuacji:** po 2–4 godzinach padają stacje bazowe i sztab nie wie, gdzie kończą się woda i leki.

## 2. Wykorzystane rozwiązania (w skrócie)

| Cecha | Jak to działa |
| --- | --- |
| **Zero nowego sprzętu** | Klient i kasjer używają zwykłych telefonów. W docelowym wdrożeniu moduł trafia do 13 mln użytkowników mObywatela aktualizacją aplikacji. |
| **Pełne działanie offline** | Transakcja to wymiana dwóch kodów QR podpisanych kryptograficznie (ECDSA P-256). Obie strony weryfikują się bez sieci. |
| **Dwa portfele** | Portfel pieniędzy z limitem (300 zł, jedna transakcja do 80 zł) oraz portfel e-Recept. |
| **Ochrona przed podwójnym wydaniem** | Każda transakcja ma numer kolejny i skrót poprzedniej. Sklepy wymieniają się stanem portfeli przez telefony klientów (Gossip), a Centrala po powrocie sieci wykrywa każde nadużycie. |
| **Prywatność** | W kodach QR i w Gossipie są wyłącznie skróty: 8-bajtowy identyfikator portfela i 8-bajtowy „ślepy” skrót recepty. Nie ma w nich PESEL-u, nazwiska ani nazwy leku. |
| **Obraz sytuacji dla sztabu** | Rozliczenia sklepów, zużycie towarów w dzielnicach, przepływy ludności, alerty o oszustwach z kontem do windykacji. |
| **Oszczędzanie baterii** | Nic nie działa w tle. Dane wymieniane są tylko przy kasie, a czarny motyw oszczędza ekrany OLED. |

Założenie projektowe: w sieci całkowicie odciętej nie da się zagwarantować zera oszustw, bo wynika to z twierdzenia CAP.
Celem jest **ograniczona strata**: limity kwot, wykrycie 100% nadużyć po powrocie sieci i windykacja z konta bankowego
przypisanego do portfela. Sklep dostaje pieniądze za każdy ważny paragon przyjęty offline, bo wypłaca je fundusz
gwarancyjny.

## 3. Role i kluczowe scenariusze

Jedna aplikacja PWA, trzy role pod osobnymi adresami. Każda rola widzi tylko swój ekran.

| Rola | Adres | Co robi |
| --- | --- | --- |
| **Klient** (obywatel) | `/` | Pobiera 7-dniowy certyfikat portfela, gdy jest sieć. Offline płaci i realizuje e-Recepty. |
| **Terminal** (kasjer sklepu lub apteki) | `/terminal` | Aktywuje się kodem ze sztabu. Offline przyjmuje płatności i wydaje leki, a po powrocie sieci sam synchronizuje się z Centralą. |
| **Sztab kryzysowy** | `/dashboard` | Loguje się tokenem i aktywuje terminale. Ogląda rozliczenia, alerty i telemetrię. |

Tryb prezentera (`?demo=1`) odblokowuje na potrzeby pokazu przełączanie profili oraz symulację ataku (Snapshot i
Rollback portfela).

**Kluczowe scenariusze (CUJ)**, wszystkie pokrywa test E2E:

1. **Zakup offline:** kasjer wpisuje 45 zł i pokazuje QR #1. Klient skanuje, widzi zweryfikowaną nazwę sklepu i kwotę,
   zatwierdza i pokazuje QR #2. Kasjer skanuje i widzi zielony ekran. Żadna strona nie ma sieci.
2. **Klon darmowej e-Recepty:** recepta zrealizowana w jednej aptece zostaje odrzucona w drugiej (`RX_ALREADY_DISPENSED`),
   bo informację o realizacji przyniósł telefon innego klienta.
3. **Atak cofnięcia stanu (Rollback):** oszust przywraca portfel sprzed zakupu i płaci ponownie w innym sklepie. Terminal
   rozpoznaje konflikt numerów transakcji (`FORK_DETECTED`) i odrzuca płatność.
4. **Powrót sieci:** terminale same wysyłają paragony. Centrala rozlicza sklepy i wykrywa nadużycia, których nie złapano
   offline. Panel sztabu pokazuje alerty z parą podpisanych paragonów jako dowodem.

## 4. Wykorzystane technologie

| Obszar | Technologia | Dlaczego |
| --- | --- | --- |
| Język | **TypeScript 5.9** w całym monorepo | Jeden kod protokołu dla telefonu i serwera, wspólne typy. |
| Struktura | **npm workspaces**, 3 pakiety | Rdzeń protokołu współdzielony przez PWA i Centralę. |
| Serializacja | **Protocol Buffers** (`protobufjs` 7, statycznie generowany kod) | Paczki 3–4 razy mniejsze niż JSON. Mieszczą się w jednym kodzie QR. |
| Kryptografia | **Web Crypto API**: ECDSA P-256, SHA-256 | Wbudowane w przeglądarki i Node.js, bez zewnętrznych bibliotek. Klucze prywatne generowane jako nieeksportowalne (`extractable: false`). |
| Aplikacja mobilna | **PWA**: React 19, Vite 7, `vite-plugin-pwa` (Service Worker, Workbox) | Działa na Androidzie i iPhonie bez sklepu z aplikacjami. Po pierwszym wejściu startuje bez sieci. Instaluje się na ekranie głównym. |
| Dane na telefonie | **IndexedDB** (`idb`) | Trwały magazyn: klucze, certyfikaty, rejestr paragonów, stan CRDT i kolejka synchronizacji. |
| Kody QR | `qrcode` (generowanie), `html5-qrcode` (skanowanie kamerą) | Kanał dostępny na każdym telefonie. Przeglądarka na iOS nie da dostępu do BLE ani Wi-Fi Direct. |
| Centrala | **Node.js 24**, **Fastify 5**, wbudowany **`node:sqlite`** | Lekki serwer bez natywnych zależności: działa na każdym systemie bez kompilacji. |
| Czcionka | Atkinson Hyperlegible | Projektowana z myślą o czytelności dla osób słabowidzących. |
| Testy | **Vitest 3**, **Playwright** (`playwright-core`) | Testy jednostkowe, integracyjne, zgodności ze specyfikacją i E2E na wielu symulowanych telefonach. |
| Jakość kodu | ESLint 10 (typescript-eslint, react-hooks), Prettier 3, `tsc --noEmit` | Uruchamiane w CI. |
| CI | GitHub Actions (`.github/workflows/ci.yml`) | Build, typecheck, lint, formatowanie, wszystkie warstwy testów. |
| Pokaz | **Cloudflare Quick Tunnel** (`cloudflared`) | Publiczny adres HTTPS dla telefonów bez konta i domeny. HTTPS jest wymagany przez kamerę i Service Workera. |
| Symulacja | **Python 3**, NumPy, Matplotlib | Model Monte Carlo miasta w 10-godzinnym blackoucie, porównanie wariantów protokołu. |

## 5. Architektura

```text
  Telefon klienta (/)  ── QR #1: żądanie zapłaty + Gossip sklepu ──▶  Telefon kasjera (/terminal)
  portfel, e-Recepty   ◀── QR #2: podpisany paragon + Gossip ───────  rejestr paragonów, CRDT
         │                                                                    │
         │ online: certyfikat 7 dni                                           │ online: aktywacja,
         │ + katalog aktywnych terminali                                      │ POST /api/sync po powrocie sieci
         ▼                                                                    ▼
  ┌────────────────────────────────────────────────────────────────────────────────────┐
  │ Centrala (Fastify + node:sqlite): urząd certyfikacji (CA), katalog terminali,      │
  │ rozliczenia, wykrywanie podwójnych wydań i klonów e-Recept, telemetria             │
  └────────────────────────────────────────────────────────────────────────────────────┘
                                          ▲
                                          │ token sztabu
                              Laptop sztabu (/dashboard)
```

### Pakiety

| Pakiet | Zawartość |
| --- | --- |
| `packages/core` (`@mtarcza/core`) | Izomorficzny rdzeń protokołu, ten sam w przeglądarce i w Node.js: koperty `SignedEnvelope` (`proto.ts`), podpisy i klucze (`crypto.ts`), silnik CRDT i Gossip (`crdt.ts`), maszyna stanów wymiany dwóch kodów QR (`handshake/`: `request`, `client`, `commit`, `receipts`, `state`), aktywacja terminala (`activation.ts`), stałe i limity (`constants.ts`), dane demo (`seed.ts`). |
| `apps/pwa` (`@mtarcza/pwa`) | Strony `ClientPage`, `TerminalPage` i `DashboardPage` (części panelu w `pages/dashboard/`). Magazyn IndexedDB (`storage/db.ts`). Kotwice zaufania offline (`lib/trust.ts`), automatyczna synchronizacja terminala (`lib/terminalSync.ts`), role (`lib/roles.ts`), język PL/EN (`lib/i18n.ts`), wibracja i dźwięk (`lib/feedback.ts`). Komponenty QR. |
| `apps/server` (`@mtarcza/server`) | Trasy: `certificates`, `merchants`, `sync`, `telemetry`. Wykrywanie konfliktów (`settlement/conflicts.ts`), klucz CA (`crypto/ca.ts`), schemat bazy (`db/schema.ts`), uwierzytelnienie sztabu (`auth.ts`). |
| `proto/mtarcza.proto` | Schemat wszystkich wiadomości. Po zmianie trzeba uruchomić `npm run proto:gen`. |

### Cykl życia systemu

1. **Przed kryzysem (online):** sztab generuje jednorazowe kody aktywacyjne `XXXX-XXXX`. Kasjer aktywuje nimi terminal:
   telefon tworzy parę kluczy i wysyła do Centrali wyłącznie klucz publiczny. Klient pobiera 7-dniowy certyfikat portfela
   i e-Recept. Razem z certyfikatem dostaje katalog kluczy publicznych aktywnych terminali.
2. **W czasie blackoutu (offline):** zakupy i realizacja recept przez wymianę dwóch kodów QR. Terminal zapisuje każdy
   paragon. Telefony klientów przenoszą Gossip między sklepami.
3. **Po powrocie sieci:** terminal sam wysyła niewysłane paragony: ok. 2 s po zdarzeniu `online` i po każdym kliencie, z
   ponawianiem co 30 s. Centrala rozlicza i wykrywa nadużycia, a sztab widzi wynik w panelu.

## 6. Protokół transakcji offline

Transakcja to trzy kroki i dwa kody QR. Każdy kod niesie ramkę `QrFrame` zakodowaną w Base64url z prefiksem `MT1:`.
Budżet ramki to **co najwyżej 650 B**, co daje kod QR szybki do zeskanowania w półmroku.

```text
  KLIENT                                                 TERMINAL
                                Krok 1: kasjer wpisuje kwotę i kategorię,
                                terminal podpisuje PaymentRequest (z jednorazowym nonce)
                                oraz osobno GossipBatch
          ◀═══════ QR #1: QrFrame(żądanie, gossip sklepu) ═══════
  Krok 2: weryfikuje podpis sklepu z katalogu,
  pokazuje nazwę sklepu i kwotę, sprawdza limity,
  podpisuje PaymentReceipt (tx_seq+1, suma wydatków,
  skrót poprzedniej transakcji, ew. certyfikat recepty)
          ═══════ QR #2: QrFrame(paragon, gossip z poprzedniego sklepu) ═══════▶
                                Krok 3: weryfikuje certyfikat (podpis CA, ważność),
                                podpis klienta, zgodność nonce, kwoty i kategorii,
                                limity, stan CRDT (konflikt → FORK_DETECTED),
                                nullifier recepty (powtórka → RX_ALREADY_DISPENSED).
                                Zielony albo czerwony ekran.
```

Najważniejsze reguły:

- **Koperta podpisu:** podpisywane są surowe bajty `payload`, a nie obiekt po ponownym zakodowaniu, bo Protobuf nie
  gwarantuje identycznych bajtów. Podpis obejmuje prefiks domeny `MTARCZA_V1:` i typ wiadomości, więc podpisu z jednego
  kontekstu nie da się użyć w innym.
- **Łańcuch transakcji:** każdy paragon ma rosnący `tx_seq`, narastającą sumę wydatków (`cumulative_spent_grosze`) i
  skrót poprzedniego paragonu (`prev_tx_hash`).
- **Bezpieczne ponowienie:** jeśli skan QR #2 się nie uda, klient pokazuje identyczny kod ponownie. Jeśli kasjer anuluje
  transakcję, klient przeskakuje numer, nie doliczając kwoty. Skoki numerów w górę są dozwolone, więc uczciwy klient
  nigdy nie wywoła fałszywego alarmu.
- **Limity:** portfel bankowy ma 300 zł na cały okres offline, maks. 80 zł na transakcję. Bon socjalny ma 80 zł.
- **e-Recepty:** kategoria „recepta” jest przyjmowana tylko przez terminale typu apteka. Apteka liczy
  `rx_nullifier = SHA-256(prescription_id ‖ salt)[0..8]` i sprawdza go w zbiorze już wydanych recept.
- **Czas:** ważność certyfikatu sprawdza zegar terminala, a kolejność transakcji wyznacza `tx_seq`, nie zegar klienta.

## 7. Gossip i CRDT

Gossip to krótka paczka stanów portfeli (**do 160 B** w ramce QR). Sklep daje ją klientowi w QR #1, a klient oddaje ją w
QR #2 w następnym sklepie. Dzięki temu informacje o oszustach krążą między sklepami bez sieci i bez działania w tle.

- **Typy rekordów:**
  - `WalletStateRecord`: skrót portfela, najwyższy znany `tx_seq`, suma wydatków, flagi i liczba przeskoków.
  - `RxNullifierRecord`: 8-bajtowy skrót wydanej recepty.
- **Scalanie (CRDT oparte na stanie):** łączenie bierze maksimum numeru i sumy oraz sumę logiczną flag. Dwa różne
  paragony z tym samym numerem ustawiają flagę `FORK`. Wydane recepty tworzą zbiór, który tylko rośnie (G-Set). Wynik
  scalania nie zależy od kolejności spotkań.
- **Zasięg:** rekord przechodzi najwyżej 4 przeskoki między sklepami.
- **Kolejność pakowania przy ograniczonym miejscu:**
  1. portfele oznaczone jako oszustwo;
  2. wydane recepty;
  3. pozostałe portfele, od najświeżej zaktualizowanych.
- **Telemetria przepływów:** gdy klient przynosi paczkę podpisaną przez sklep z innej dzielnicy, terminal zwiększa
  licznik przejść między tymi dzielnicami. Licznik nie jest powiązany z żadnym portfelem, więc sztab widzi ruch ludności
  bez śledzenia osób.

Pełny terminal nie gubi żadnej transakcji: limit dotyczy tylko paczki ostrzegawczej. Rejestr rozliczeniowy sklepu jest
kompletny i w całości trafia do Centrali.

## 8. Centrala: API, rozliczenie i baza danych

### API

| Endpoint | Kto | Opis |
| --- | --- | --- |
| `POST /api/certificates/issue` | klient | 7-dniowy certyfikat portfela i certyfikaty e-Recept. Jeden telefon na PESEL: na drugim zwraca `409 ACTIVE_LEASE_CONFLICT`. Najwyżej jedna zmiana telefonu, dopóki poprzedni certyfikat jest ważny offline (inaczej `429 HANDOVER_LIMIT_EXCEEDED`). |
| `POST /api/certificates/revoke` | klient | Zwrot certyfikatu przy zmianie telefonu. Mapowanie portfel → PESEL zostaje na potrzeby rozliczeń. |
| `GET /api/merchants/directory` | klient, terminal | Katalog kluczy publicznych aktywnych terminali, przechowywany offline. |
| `POST /api/merchants/enroll` | terminal | Aktywacja: jednorazowy kod i klucz publiczny wygenerowany na telefonie. |
| `POST /api/sync` | terminal | Binarna koperta `SyncUpload` z paragonami i przepływami. Idempotentne: ponowna wysyłka niczego nie dubluje. |
| `GET /api/dashboard/telemetry` | sztab | Obraz sytuacji: rozliczenia, alerty, zużycie w dzielnicach, przepływy. |
| `GET /api/admin/merchants`, `POST /api/admin/merchants/:id/activation-code` | sztab | Stan aktywacji punktów i kody aktywacyjne: ważne 24 h, jednorazowe, blokowane po 5 błędach. |

Endpointy sztabu wymagają nagłówka `Authorization: Bearer <MTARCZA_STAFF_TOKEN>`, inaczej zwracają `401`.

### Rozliczenie (`POST /api/sync`)

1. Weryfikacja podpisu terminala na całej paczce, potem każdego paragonu z osobna.
2. Idempotentny zapis paragonów (klucz: `tx_hash`; cała paczka: `upload_hash`).
3. Wykrywanie nadużyć (`settlement/conflicts.ts`):
   - **podwójne wydanie:** ten sam portfel i `tx_seq`, inny paragon. Zapisywana jest para dowodowa z najwcześniejszym
     paragonem i kontem do windykacji;
   - **manipulacja sumą:** rosnący `tx_seq` przy zamrożonej albo cofniętej sumie wydatków;
   - **klon e-Recepty:** ten sam `rx_nullifier` w dwóch paragonach. Alert nie zawiera danych pacjenta.
4. Wypłata: fundusz gwarancyjny pokrywa każdy ważny paragon przyjęty offline. Paragony, które terminal sam odrzucił
   offline, służą wyłącznie do audytu.

### Baza danych (SQLite)

| Tabela | Zawartość |
| --- | --- |
| `system_keys` | Klucz CA instancji. |
| `citizens` | Obywatele demo: skrót PESEL, konto bankowe, poziom portfela. |
| `active_leases` | Dzierżawy certyfikatów: portfel ↔ PESEL ↔ klucz urządzenia. |
| `merchant_keys`, `merchant_activation_codes` | Aktywowane terminale i kody aktywacyjne. |
| `settled_transactions` | Rozliczone paragony z oryginalną kopertą jako dowodem. |
| `detected_forks`, `detected_rx_clones` | Wykryte podwójne wydania i klony e-Recept. |
| `sync_uploads` | Przyjęte paczki synchronizacji (idempotencja). |
| `district_flows` | Zagregowane przepływy ludności między dzielnicami. |

## 9. Bezpieczeństwo i prywatność

| Zagrożenie | Zabezpieczenie |
| --- | --- |
| Podrobiony paragon, zmiana jednego bajtu | Podpis ECDSA P-256 na surowych bajtach. Klucz CA jest wbudowany w aplikację, więc serwer nie może go podmienić. |
| Podwójne wydanie (Rollback, dwa telefony) | Łańcuch `tx_seq` i `prev_tx_hash`, Gossip z flagą FORK, para dowodowa w Centrali, windykacja. |
| Podbijanie numeru przy zamrożonej sumie | Centrala i terminale sprawdzają, czy suma wydatków rośnie razem z numerem transakcji. |
| Klon darmowej e-Recepty | Nullifier w CRDT (`RX_ALREADY_DISPENSED` offline), alert w Centrali. |
| Drugi telefon z tym samym PESEL-em | 7-dniowa dzierżawa jednego urządzenia (`409`). Najwyżej dwa urządzenia z ważnym certyfikatem, więc strata jest ograniczona do dwukrotności limitu. |
| Fałszywy terminal | Aktywacja jednorazowym kodem ze sztabu. Klucz prywatny powstaje na telefonie i nie da się go wyeksportować. Build PWA sprawdza, czy w bundlu nie ma kluczy prywatnych (`check-no-private-keys.mjs`). |
| Podgląd danych sztabu | Token porównywany w stałym czasie. Serwer z `NODE_ENV=production` nie wystartuje bez tokenu. Reset bazy przez API jest wtedy wyłączony. |
| Wyciek danych osobowych i medycznych | W kodach QR tylko skróty. Testy audytują bajty QR pod kątem PESEL-u, numeru konta i nazwy leku. Mapowanie portfel → osoba istnieje wyłącznie w Centrali. |
| Pomyłka ról w stresie | Każda rola ma tylko swój ekran. Narzędzia ataku są dostępne wyłącznie w trybie prezentera. |

Znane ograniczenia prototypu i planowane poprawki: [SECURITY_AND_TRADEOFFS.md, sekcja 4](./docs/SECURITY_AND_TRADEOFFS.md#4-zabezpieczenia-wdrożone-w-mvp-i-znane-ograniczenia).

## 10. Projekt interfejsu

Interfejs jest projektowany pod sytuację stresową i starsze osoby:

- **Klient ma jeden główny przycisk** („Zapłać”). Przed podpisem widzi jednoznaczny ekran z nazwą sklepu i kwotą.
- **Czarne tło (`#000000`) i jeden kolor sygnałowy.** Kontrast wynosi co najmniej 7:1, a czarne piksele OLED nie
  zużywają prądu.
- **Duże cele dotykowe** (co najmniej 48 px) i czytelna czcionka Atkinson Hyperlegible.
- **Wynik terminala jest wyraźny:** zielony albo czerwony ekran, do tego wibracja i dźwięk.
- **Ekran nie gaśnie** przy kodzie QR i skanerze (Wake Lock). **Kamera wyłącza się** od razu po odczycie.
- **Spokojne komunikaty offline** i przypomnienie o odnowieniu certyfikatu na 48 h przed wygaśnięciem, póki jest sieć.
- **Interfejs po polsku, z przełącznikiem na angielski** (przycisk EN albo `?lang=en`).
- **Zapasowa ścieżka bez kamery:** kod QR można skopiować i wkleić jako tekst.

## 11. Testy, symulacje i jakość kodu

| Warstwa | Polecenie | Co sprawdza |
| --- | --- | --- |
| Jednostkowe i integracyjne | `npm test` | Rdzeń: kryptografia, CRDT, handshake. Centrala: certyfikaty, aktywacja, rozliczenie, konflikty. PWA: logika stron i synchronizacji. |
| Zgodność ze specyfikacją | `npm run test:spec` | Wirtualny świat wielu telefonów i terminali na prawdziwym serwerze. Budżety bajtów QR, audyt prywatności, przejścia stanów, 8 pełnych symulacji ataków, także scenariusz uczciwego klienta z zerem fałszywych alarmów. |
| E2E | `npm run test:e2e` | Do 7 izolowanych przeglądarek naraz (Playwright), prawdziwy tryb offline i Service Worker. CUJ 1–4, izolacja ról, synchronizacja terminala, język, przypomnienia. |
| Fizyczny telefon | `npm run test:device` | Most przez `adb` z konsolą weryfikującą prawdziwe kody QR skanowane telefonem. |
| Statyczne | `npm run typecheck`, `npm run lint`, `npm run format:check` | Typy, ESLint, Prettier. |

Wszystkie warstwy uruchamia CI na GitHub Actions przy każdym pushu. Opis frameworka testowego: [tests/README.md](./tests/README.md).

### Symulacje

- **Model Monte Carlo** (`simulation/`, Python) to miasto w 10-godzinnym blackoucie, 100 powtórzeń na wariant. Gossip
  przy kasie zmniejsza stratę na oszusta o **94%** (z 2 893 zł do 167 zł). Łapie 100% oszustów i daje 0 fałszywych
  blokad. Mijanki Bluetooth na ulicy dodatkowo zmniejszają stratę, ale kosztem do 11 punktów procentowych baterii u
  każdego użytkownika, dlatego zostały odrzucone. Wyniki: [simulation/wnioski.md](./simulation/wnioski.md).
- **Symulacja klientów na działającej aplikacji** (`scripts/simulate-clients.ts`) używa prawdziwego kodu, podpisów i
  API. Centrala wykrywa **100% nadużyć bez fałszywych alarmów**. Oszust seryjny jest blokowany przy kasie średnio po 4,7
  ataku, a kloner recept po 2,2 próby. Wyniki i ograniczenia: [Wnioski.md](./Wnioski.md).

## 12. Uruchomienie i pokaz

Wymagany **Node.js 24 lub nowszy**: wbudowany `node:sqlite` i Web Crypto.

```bash
npm install
npm run build          # core -> server -> pwa (z Service Workerem)
npm test               # testy jednostkowe i integracyjne

# Tryb deweloperski (dwa terminale)
npm run dev:server     # Centrala: http://localhost:3001 (token sztabu w dev: "sztab-demo")
npm run dev:pwa        # PWA:      http://localhost:5173 (proxy /api -> :3001)
```

Zmienne środowiskowe Centrali:

| Zmienna | Znaczenie |
| --- | --- |
| `MTARCZA_DB` | Ścieżka bazy SQLite, domyślnie `mtarcza.sqlite`. |
| `MTARCZA_STAFF_TOKEN` | Token sztabu. W produkcji wymagany. |
| `PORT` | Port serwera, domyślnie 3001. |
| `NODE_ENV=production` | Wymusza token i wyłącza reset bazy przez API. |

### Pokaz na telefonach

Kamera i Service Worker wymagają HTTPS. Skrypt `scripts/tunnel.sh` uruchamia osobną Centralę z własną bazą i losowym
tokenem sztabu, zbudowaną PWA i Cloudflare Quick Tunnel z publicznym adresem HTTPS:

| Komenda | Działanie |
| --- | --- |
| `scripts/tunnel.sh start` | Uruchamia całość i wypisuje adres oraz token sztabu. |
| `scripts/tunnel.sh snapshot` | Zapisuje bieżącą bazę jako czysty stan pokazu. |
| `scripts/tunnel.sh reset` | Przywraca czysty stan. Adres tunelu się nie zmienia. |
| `scripts/tunnel.sh stop` | Zatrzymuje wszystkie procesy. |

Na telefonie aplikacja otwiera się w przeglądarce i można ją dodać do ekranu głównego, wtedy działa jak zwykła
aplikacja. Każdy telefon musi raz wejść na stronę z internetem, potem działa offline. Instrukcje: [setup.md](./setup.md),
scenariusz pokazu: [docs/DEMO_RUNBOOK.md](./docs/DEMO_RUNBOOK.md), obsługa krok po kroku: [HowToUse.md](./HowToUse.md).

## 13. Dokumenty szczegółowe

| Dokument | Zawartość |
| --- | --- |
| [docs/designs/mtarcza-offline-payments.md](./docs/designs/mtarcza-offline-payments.md) | Pierwotny dokument projektowy: cele, CUJ, schemat Protobuf, odrzucone alternatywy. Część liczb sprzed implementacji jest nieaktualna, np. budżet Gossipu 400 B zamiast obecnych 160 B. |
| [docs/ARCHITECTURE_AND_PROTOCOL.md](./docs/ARCHITECTURE_AND_PROTOCOL.md) | Kanały transmisji (QR, BLE, Wi-Fi Direct), pamięć na urządzeniach, wzorzec koperty. |
| [docs/SECURITY_AND_TRADEOFFS.md](./docs/SECURITY_AND_TRADEOFFS.md) | Model zagrożeń, dane o oszustwach, świadome kompromisy, znane ograniczenia. |
| [docs/ARCHITECTURE_CRITIQUE.md](./docs/ARCHITECTURE_CRITIQUE.md) | Krytyczny przegląd architektury. |
| [docs/SIMULATION_SPEC.md](./docs/SIMULATION_SPEC.md), [simulation/wnioski.md](./simulation/wnioski.md), [Wnioski.md](./Wnioski.md) | Specyfikacja i wyniki symulacji. |
| [docs/MARKET_AND_USE_CASES.md](./docs/MARKET_AND_USE_CASES.md), [docs/EVIDENCE_AND_DATA.md](./docs/EVIDENCE_AND_DATA.md) | Rynek, konkurencja, koszty, zweryfikowane źródła. |
| [docs/PROJECT_STATE.md](./docs/PROJECT_STATE.md), [docs/POPRAWKI.md](./docs/POPRAWKI.md) | Stan implementacji, decyzje architektoniczne, poprawki po testach na telefonach. |
| [tests/README.md](./tests/README.md) | Framework testowy. |

## 14. Ograniczenia i dalszy rozwój

**Świadomie poza zakresem prototypu:**

- Logowanie mObywatelem i weryfikacja bankowa (mojeID): w prototypie wybiera się profil testowy.
- Klucz CA w sprzętowym module (HSM) i logowanie sztabu przez SSO: w prototypie klucz demonstracyjny i token.
- Transport BLE i NFC: przeglądarka na iOS go nie udostępnia. Rdzeń operuje na `Uint8Array`, więc zmiana kanału nie
  wymaga zmian w protokole.

**Dalszy rozwój:**

- **Natywny moduł mObywatela** z BLE i NFC: większe paczki Gossip i synchronizacja różnicowa, czyli przesyłanie tylko
  brakujących rekordów.
- **Tryb bez baterii** oparty na chipie NFC e-Dowodu.
- **Wiązanie certyfikatu e-Recepty z portfelem**, podpisany zwrot certyfikatu, ograniczanie liczby zapytań na adres IP.
- **Kalibracja limitów** z sektorem bankowym. Niższe limity nocą, bo przy małym ruchu Gossip wolniej się rozchodzi.
