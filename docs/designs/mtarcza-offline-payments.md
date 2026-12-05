# mTarcza — Offline-First Kryzysowy System Płatności i e-Recept

*   **Author:** antek
*   **Status:** Approved
*   **Date:** 2026-12-05

--------------------------------------------------------------------------------

## Overview

**mTarcza** to offline-first protokół kryzysowych płatności i realizacji e-Recept projektowany jako moduł polskiej aplikacji rządowej **mObywatel** (13–13,5 mln aktywnych użytkowników) i prototypowany w ramach 24-godzinnego hackathonu **B#L (BEST Hacking League)** jako monorepo TypeScript (izomorficzny rdzeń `@mtarcza/core`, progresywna aplikacja webowa PWA oraz serwer rozliczeniowy Node.js).

System umożliwia obywatelom kupowanie podstawowych dóbr (wody, żywności, leków) oraz realizację e-Recept podczas całkowitego braku prądu i internetu (blackoutu), używając zwykłych smartfonów zamiast dedykowanych terminali płatniczych POS. Aby ograniczyć wielokrotne wydawanie tych samych środków (double-spending) oraz klonowanie darmowych recept bez dostępu do sieci, terminale w sklepach i aptekach przekazują telefonom klientów podpisane kryptograficznie paczki stanów w formacie **Protobuf**, a klienci automatycznie w tle transakcji przenoszą je do kolejnych punktów sprzedaży (**Piggyback Gossip wyłącznie w wierzchołkach**, gdzie wierzchołkami grafu są sklepy i apteki — bez losowego skanowania na ulicy). Po powrocie sieci (lub przez pojedynczy punkt z łącznością) Centrala rozlicza sklepy, wykrywa dowody podwójnego wydania i udostępnia sztabowi kryzysowemu zanonimizowaną mapę braków towarów oraz ruchów ludności.

## The Problem

Podczas rozległego blackoutu w **Hiszpanii i Portugalii (28 kwietnia 2025, >50 mln osób bez prądu przez 10–16 godzin)** awaria sieci energetycznej wyłączyła infrastrukturę cyfrową w ciągu minut:

1. **Paraliż płatności i handlu:** Terminale kartowe, portfele mobilne, system płatności natychmiastowych (Bizum) i bankomaty przestały działać. Mieszkańcy nie mieli gotówki przy sobie, przed otwartymi sklepami tworzyły się długie kolejki, a mniejsze punkty zamykały drzwi. Według stowarzyszenia *Asedas* sieci spożywcze straciły dziesiątki milionów euro na niesprzedanym, psującym się towarze.
2. **Paraliż aptek i luka w polskich e-Receptach (P1):** Bez połączenia z centralnym systemem e-zdrowia P1 (Centrum e-Zdrowia) polska procedura awaryjna opiera się wyłącznie na papierowym oświadczeniu pacjenta pod rygorem odpowiedzialności karnej. Apteki nie mają mechanizmu technicznego, który wykryłby wielokrotne wykupienie tej samej e-Recepty — w tym darmowych leków refundowanych 65+ (0 PLN) — w kilku aptekach.
3. **Ograniczenia rozwiązań rynkowych:** Wdrożony od 1 lipca 2026 r. szwedzki model płatności kartowych offline (*Sveriges Riksbank*) wymaga certyfikowanego terminala POS z zasilaniem awaryjnym, nie działa w małych sklepach bez takiego sprzętu, nie obsługuje e-Recept ani racjonowania, a terminale pozostają przez 7 dni odizolowanymi wyspami bez wymiany informacji o nadużyciach.
4. **Brak danych sytuacyjnych sztabu kryzysowego:** Gdy sieci komórkowe ulegają awarii po 2–4 godzinach od wyczerpania baterii stacji bazowych **BTS** (w Hiszpanii stabilny zasięg spadł do ~40% użytkowników), sztab nie wie, w których dzielnicach kończy się woda lub leki ani dokąd przemieszczają się mieszkańcy.

**Proponowane rozwiązanie:**

Wykorzystanie istniejącej bazy **13–13,5 mln użytkowników mObywatela** do dystrybucji modułu klienckiego przez aktualizację aplikacji. Moduł udostępnia dwa portfele offline (Portfel Pieniędzy powiązany z bankiem + Portfel e-Recept chroniony ślepym 8-bajtowym hashem) z pasywną synchronizacją między terminalami przez klientów przy kasie.

## Goals

*   **Dostępność transakcji offline dla klienta i sprzedawcy:** Przeprowadzenie pełnej transakcji (płatność i/lub realizacja e-Recepty) na zwykłych smartfonach w trybie samolotowym bez zewnętrznego terminala POS.
*   **Minimalna złożoność interfejsu w sytuacji stresowej:** Ekran główny klienta ograniczony do jednego przycisku uruchamiającego skaner QR, z jednoznacznym ekranem potwierdzenia kwoty i nazwy sklepu przed podpisem oraz motywem wysokiego kontrastu (`#000000` tło, kontrast >= 7:1) oszczędzającym baterię ekranów OLED.
*   **Ograniczenie szkód z double-spendingu i klonowania recept bez sieci:**
    *   Natychmiastowa blokada ponownego użycia zamrożonego stanu w tym samym sklepie.
    *   Propagacja stanów między sklepami wyłącznie przy kasach (model `VERTEX_ONLY`, 0 mA zużycia baterii na skanowanie w tle) przez kompaktowe paczki Protobuf (`<= 650 B` raw na cały kod QR) podpisywane kluczami z pre-loaded katalogu kluczy terminali.
    *   Ochrona darmowych e-Recept (0 PLN) przez synchronizację 8-bajtowych ślepych hashy (`rx_nullifier`) bez ujawniania nazwy leku ani numeru **PESEL** (polskiego identyfikatora obywatela).
*   **Ochrona przed nadużyciem na wiele telefonów i kontami na osoby podstawione („atak na słupa”):**
    *   Jeden główny telefon na PESEL z **7-dniowym certyfikatem** (w produkcji odnawianym w tle online). Przeniesienie na drugi telefon jest natychmiastowe po zwrocie certyfikatu online; po zgubieniu telefonu stary certyfikat wygasa sam po 7 dniach albo blokuje wydanie kolejnego certyfikatu do ręcznego resetu w Centrali.
    *   W architekturze docelowej portfel pieniężny jest powiązany z weryfikacją bankową (środki lub zdolność na koncie, co blokuje zakładanie kont na niewypłacalne osoby podstawione), oddzielony od niskiego bonu socjalnego (80 PLN).
*   **Rozliczenie, wykrywanie konfliktów i telemetria po powrocie sieci:** Centrala (Node.js 24 + TypeScript + wbudowany `node:sqlite`) weryfikuje podpisane paragony, wykrywa konflikty sekwencji (`tx_seq`) z dowodem kryptograficznym podpisanym kluczem urządzenia powiązanym z tożsamością w Centrali, rozlicza uczciwe sklepy i udostępnia sztabowi zanonimizowaną mapę zużycia zasobów oraz bezpośrednich 1-skokowych przepływów ludności między dzielnicami.

## Non-Goals

*   **Brak gwarancji 0,00% oszustw w sieci całkowicie odciętej:** Zgodnie z twierdzeniem CAP system nie poświęca dostępności dla zerowego fraudu; celem jest ograniczenie maksymalnej szkody (bounded loss) poniżej akceptowalnego progu (w Europie ogólny fraud płatniczy wg EBC/EBA wynosi 0,002%).
*   **Brak losowych mijanek Bluetooth (BLE) między przechodniami na ulicy (`STREET_BLE`):** Odrzucone na podstawie poboru prądu (30–80 mA, tj. 10–15% baterii w 10h), blokady ciągłego skanowania w tle na iOS oraz wstępnych wyników symulacji zespołu wskazujących mały zysk przy wysokim narzucie.
*   **Brak papierowych kodów QR z PIN-em (tryb 0% baterii) w MVP:** Papierowy QR nie ma procesora do podpisania kwoty i ujawnia PIN nieuczciwemu sprzedawcy. W docelowym wdrożeniu tryb 0% baterii opiera się na pasywnym chipie NFC polskiego **e-Dowodu** (dowodu osobistego z warstwą elektroniczną).
*   **Brak forka kodu źródłowego Android/iOS mObywatela w MVP:** Kod opublikowany przez **COI** (Centralny Ośrodek Informatyki) zawiera wyłącznie wycinek warstwy UI bez backendu i kluczy; jego kompilacja w oknie czasowym hackathonu (16h na implementację) niesie zbyt wysokie ryzyko.
*   **Brak natywnego Bluetooth BLE, kodowania Base45, filtrów Blooma CRDT oraz dwufazowego `ForkChallenge` w kodzie MVP:** Prototyp używa statycznego kodu QR z Base64url oraz jednego prostego algorytmu Gossip (`hop_count <= 4`). Rdzeń `@mtarcza/core` operuje na `Uint8Array`, więc przejście na BLE przez Capacitor w przyszłości nie wymaga zmian w logice protokołu.
*   **Brak pełnego RBAC, wyzwania PoP, delt CRL i limitów wolumenu per sklep w kodzie MVP:** Mechanizmy te są udokumentowane w `## Risks & Mitigations` jako wymagania wdrożenia produkcyjnego z OAuth/mObywatel.
*   **Brak całkowitego zastępowania gotówki:** System uzupełnia gotówkę (szczególnie w nagłym blackoucie bez bankomatów oraz przy e-Receptach), ale nie działa po rozładowaniu telefonów obu stron.

## Open Questions

*   **Pytanie 1 (Finalne parametry symulacji do slajdów prezentacji):** Gałąź `simulation` dostarczy finalne wykresy porównawcze (w tym ocenę `LOCAL_4_HOPS` vs wariantu hybrydowego dla przyszłej skali produkcyjnej) do wklejenia na slajdy prezentacji finałowej; w kodzie MVP zamrażamy prostszy i bezpieczniejszy dla małych kodów QR wariant `hop_count <= 4`.
*   **Pytanie 2 (Docelowe limity produkcyjne):** W MVP przyjmujemy deterministycznie `max_tx_grosze = 8000` (80 PLN) oraz `max_total_grosze = 30000` (300 PLN) z poziomu certyfikatu; docelowe progi produkcyjne wymagają kalibracji z sektorem bankowym.

## Critical User Journeys (CUJs)

### CUJ 1: Zakup podstawowych produktów offline (ekran potwierdzenia + Gossip w tle)

*   **Given**: Klient posiada w IndexedDB aktywny, podpisany wcześniej online przez Centralę 7-dniowy certyfikat (`max_total_grosze = 30000`, `max_tx_grosze = 8000`) oraz nieeksportowalny klucz prywatny urządzenia. Zarówno telefon klienta, jak i telefon sklepu (*Sklep Spożywczy Kłos*, dzielnica Mokotów) działają w trybie samolotowym. Oba urządzenia mają pobrany online katalog kluczy aktywowanych terminali (terminal aktywowany wcześniej kodem ze sztabu, z własnym kluczem wygenerowanym na telefonie) oraz przypięty w bundlu klucz publiczny CA (`ca_pubkey`).
*   **When**: Kasjer wpisuje kwotę (45 PLN) i kategorię (`CATEGORY_FOOD`) na terminalu i wyświetla kod QR #1 (`QrFrame` zawierający podpisany `PaymentRequest` z 8-bajtowym `merchant_nonce` oraz osobno podpisany `GossipBatch`). Klient otwiera aplikację w trybie OLED (`#000000`), naciska główny przycisk „Zapłać”, skanuje QR #1, widzi na ekranie zweryfikowaną nazwę sklepu i kwotę `45,00 PLN`, zatwierdza 1 kliknięciem i wyświetla kod QR #2 (`QrFrame` zawierający podpisany `PaymentReceipt` z `cumulative_spent_grosze = 4500` oraz zachowaną wcześniej paczkę `GossipBatch` z poprzedniego sklepu). Kasjer skanuje QR #2.
*   **Then**: Terminal weryfikuje offline certyfikat klienta (wobec `ca_pubkey` i własnego zegara), wiązanie `signer_pubkey == cert.client_pubkey`, podpis paragonu, zgodność `merchant_nonce`/kwoty/kategorii oraz brak konfliktu w lokalnym CRDT. Transakcja trafia do pełnego rejestru rozliczeniowego sklepu (bez ewikcji), obie strony scalają paczki Gossip, a na ekranie pojawia się zielone potwierdzenie bez połączenia z siecią.

### CUJ 2: Realizacja darmowej e-Recepty offline i blokada klonu w drugiej aptece

*   **Given**: Pacjent ma zapisaną lokalnie w aplikacji podpisaną przez CA strukturę `PrescriptionCertificate` dla darmowego leku refundowanego 65+ (*Insulina 100 j.m.*, cena 0 PLN, unikalne `prescription_id` i losowa sól `salt` zaszyta przez wystawcę). *Apteka Centrum* (Mokotów) oraz *Apteka Wola* (Wola) działają całkowicie offline. Oszust sklonował zapis tej samej e-Recepty przez cofnięcie stanu aplikacji (Rollback).
*   **When**: W *Aptece Centrum* farmaceuta wybiera tryb e-Recepty (`amount_grosze = 0`, `category = CATEGORY_PRESCRIPTION`) i wyświetla QR #1. Oszust skanuje QR #1, wybiera swoją e-Receptę i w QR #2 przesyła `PaymentReceipt` wraz z podpisanym `PrescriptionCertificate`. *Apteka Centrum* weryfikuje podpis CA na recepcie, odczytuje nazwę leku do wydania, oblicza `rx_nullifier = SHA256(prescription_id || salt)[0..8]`, sprawdza, że nie ma go w lokalnym zbiorze `DISPENSED`, wydaje lek i dodaje **wyłącznie 8-bajtowy `rx_nullifier`** do swojej paczki `GossipBatch` (bez nazwy leku i danych osobowych). Uczciwy klient robi zakupy w *Aptece Centrum*, a następnie idzie do *Apteki Wola*, przenosząc w tle podpisany `GossipBatch`. Oszust próbuje zrealizować sklonowaną e-Receptę w *Aptece Wola*.
*   **Then**: *Apteka Wola* weryfikuje podpis CA, oblicza ten sam `rx_nullifier`, znajduje go w lokalnym zbiorze `DISPENSED` i odrzuca wydanie leku z kodem `RX_ALREADY_DISPENSED` na czerwonym ekranie alarmowym. Żaden pośredniczący klient ani sklep nie poznał nazwy leku ani tożsamości pacjenta.

### CUJ 3: Atak zamrożenia aplikacji (Double-Spending) zatrzymany offline przez Gossip

*   **Given**: Oszust posiada ważny portfel z limitem 300 PLN. *Sklep Spożywczy Kłos* i *Piekarnia Róg* (Mokotów) działają w trybie samolotowym.
*   **When**: Oszust płaci 80 PLN w *Sklepie Spożywczym Kłos* (`tx_seq = 1`, `cumulative_spent_grosze = 8000`, `tx_hash = H1`). Następnie uruchamia przycisk symulacji Rollbacku (cofa `tx_seq = 0`, `cumulative_spent = 0`, usuwa `carried_gossip`, zachowując ten sam klucz prywatny). Uczciwy klient robi zakupy w *Sklepie Spożywczym Kłos*, a potem w *Piekarni Róg*, przenosząc podpisany `GossipBatch` z rekordem `(wallet_id_short, max_tx_seq = 1, total_spent = 8000, last_tx_hash = H1)`. Oszust wchodzi do *Piekarni Róg* i próbuje zapłacić 80 PLN z `tx_seq = 1` (`tx_hash = H2`).
*   **Then**: *Piekarnia Róg* wykrywa konflikt (`tx_seq <= known_max_tx_seq` oraz `H2 != H1`) dla tego samego `wallet_id_short`, odrzuca transakcję kodem `FORK_DETECTED` (sklep nie traci pieniędzy), zapisuje odrzucony paragon do audytu w Centrali i ustawia flagę `FLAG_FORK_DETECTED` na szczycie kolejki priorytetowej swojej paczki `GossipBatch`.

### CUJ 4: Powrót sieci — rozliczenie, wykrycie forków i telemetria dla sztabu kryzysowego

*   **Given**: Po zakończeniu blackoutu terminale odzyskują połączenie z Centralą (Node.js 24 + `node:sqlite`). W rejestrach terminali znajdują się zaległe transakcje, w tym co najmniej jedna nieprzechwycona offline próba podwójnego wydania w dwóch odległych dzielnicach (*Mokotów* i *Wola*) oraz lokalne liczniki 1-skokowych przejść między dzielnicami.
*   **When**: Terminale wysyłają podpisane koperty `SyncUpload` na `POST /api/sync`.
*   **Then**: Centrala weryfikuje wszystkie podpisy, idempotentnie zapisuje paragony (`INSERT OR IGNORE`), rozlicza uczciwe sklepy dla każdego ważnego paragonu w ramach limitu pojedynczej transakcji (model gwarancji funduszu kryzysowego), wykrywa wszystkie konflikty `tx_seq` i klony `rx_nullifier` między sklepami oraz mapuje `wallet_id` na konta bankowe/PESEL w bazie Centrali. Dashboard sztabu kryzysowego prezentuje rozliczenia, wykryte forki z dowodami dwóch paragonów, zagregowane zużycie kategorii produktów per dzielnica (ze zsynchronizowanych paragonów) oraz anonimową macierz bezpośrednich 1-skokowych przepływów ludności między dzielnicami.

--------------------------------------------------------------------------------

## Technical Plan (Architecture)

### 1. Architektura 3-pakietowego monorepo (pod 1 osobę lub 3 równoległe maszyny)

Projekt wykorzystuje 3-pakietowe monorepo TypeScript (npm workspaces) uruchamiane na **Node.js 24+** (bez natywnych modułów C++ wymagających kompilacji na Windowsie). W Etapie 0 na `main` zamrażamy cały kontrakt (`proto/mtarcza.proto`, statycznie wygenerowany kod Protobuf, typy/stałe/seed oraz **kompilujące się zaślepki eksportów `@mtarcza/core` i szkielet `apps/pwa` z pustym `DashboardPage.tsx`**), dzięki czemu wszystkie 3 strumienie kompilują się od pierwszej godziny:

```text
+----------------------------------------------------------------------+
|  ETAP 0 (zamrożony na main przed podziałem na 3 gałęzie)             |
|  - proto/mtarcza.proto + wygenerowany packages/core/src/generated/   |
|  - packages/core/src/{constants,types,seed,index}.ts (kompilujący    |
|    się kontrakt i zaślepki API)                                      |
|  - minimalny szkielet apps/pwa (package.json, vite.config,           |
|    placeholder DashboardPage.tsx)                                    |
+----------------------------------------------------------------------+
         |                           |                       |
         v (Maszyna 1)               v (Maszyna 2)           v (Maszyna 3)
+----------------------+  +----------------------+  +-----------------------+
| packages/core/       |  | apps/pwa/            |  | apps/server/          |
| (@mtarcza/core)      |  | (React+Vite+PWA)     |  | (Fastify+node:sqlite) |
| - Web Crypto P-256   |  | - ClientPage (OLED)  |  | - Certyfikaty 7-dni   |
|   (natywne 65 B raw) |  | - TerminalPage (QR)  |  | - Katalog kluczy      |
| - SignedEnvelope     |  | - IndexedDB (klucz   |  | - POST /api/sync      |
|   z PayloadType      |  |   per merchantId)    |  | - Detektor forków     |
| - CRDT & Gossip      |  | - Service Worker     |  | + DashboardPage.tsx   |
| - Handshake Engine   |  |   (offline precache) |  |   (w apps/pwa/pages/) |
| - Vitest (env: node) |  |                      |  | - Vitest (inject)     |
+----------------------+  +----------------------+  +-----------------------+
```

**Kluczowe wybory technologiczne:**
- **Natywny Web Crypto API (`globalThis.crypto.subtle`, ECDSA P-256 + SHA-256):** Działa identycznie w przeglądarkach (Chrome/Safari) oraz Node.js 24+ bez bibliotek zewnętrznych. Używamy **natywnych 65-bajtowych nieskompresowanych kluczy `"raw"`** (`0x04 || x || y`) oraz 64-bajtowych podpisów IEEE P1363 (`r || s`), co całkowicie eliminuje ręczną arytmetykę krzywych eliptycznych w `BigInt`. Klucze prywatne portfela klienta są generowane z `extractable: false`.
- **Przypięty klucz CA (`ca_pubkey`):** Klucz publiczny Centrali (CA) jest przypięty statycznie w `@mtarcza/core/src/seed.ts` (bundlowany w PWA), aby skompromitowany serwer HTTP nie mógł podmienić głównego klucza zaufania.
- **Pre-loaded katalog kluczy terminali:** Każdy terminal i klient przechowuje lokalnie katalog `(merchantId: uint32, pubkeyRaw65B, merchantType, districtId)`. W MVP deterministyczne pary kluczy JWK dla 6 punktów demo są współdzielone przez `seed.ts` (dla serwera i offline `TerminalPage`), co eliminuje brak kluczy prywatnych w przeglądarce. W produkcji katalog 100 000 punktów (~7,1 MB przy 65 B `raw`) pobiera się inkrementalnie online, a w QR sprzedawca wysyła wyłącznie 4-bajtowe `signer_id`.
- **Brak natywnego `better-sqlite3`:** Serwer używa wbudowanego w Node 24 modułu **`node:sqlite` (`DatabaseSync`)** — zero błędów `node-gyp`/MSVC na Windowsie i zero zależności natywnych.
- **Niezależność transportu:** Cały `@mtarcza/core` operuje na `Uint8Array`. W MVP warstwa UI koduje ramkę `QrFrame` w **Base64url** (prefiks `MT1:`) i renderuje kod QR (`errorCorrectionLevel: 'L'`). Przejście na BLE w Capacitor w przyszłości podmienia wyłącznie warstwę wysyłki `Uint8Array`.

### 2. Zamrożony schemat Protobuf (`proto/mtarcza.proto`)

Każda wiadomość podpisana przechodzi przez `SignedEnvelope` z jawnym typem domenowym `PayloadType`. Podpis ECDSA P-256 jest liczony ZAWSZE na bajtach preimage: `UTF8("MTARCZA_V1:") || byte(payload_type) || payload`. Weryfikator sprawdza podpis **przed** parsowaniem `payload` (z wyjątkiem kroku odczytu `wallet_cert`, gdzie najpierw weryfikowany jest podpis CA na `wallet_cert`, a następnie podpis koperty paragonu wobec `wallet_cert.client_pubkey` z jawnym sprawdzeniem `bytesEqual(envelope.signer_pubkey, wallet_cert.client_pubkey)`).

```protobuf
syntax = "proto3";
package mtarcza.v1;

enum ProductCategory {
  CATEGORY_UNSPECIFIED = 0;
  CATEGORY_WATER = 1;
  CATEGORY_FOOD = 2;
  CATEGORY_MEDICINE = 3;
  CATEGORY_PRESCRIPTION = 4;
}

enum PayloadType {
  PAYLOAD_UNSPECIFIED = 0;
  PAYLOAD_WALLET_CERT = 1;
  PAYLOAD_RX_CERT = 2;
  PAYLOAD_GOSSIP_BATCH = 3;
  PAYLOAD_PAYMENT_REQUEST = 4;
  PAYLOAD_PAYMENT_RECEIPT = 5;
  PAYLOAD_SYNC_UPLOAD = 6;
}

// Koperta kryptograficzna z separacją domenową (podpis na: "MTARCZA_V1:" || payload_type || payload)
message SignedEnvelope {
  PayloadType payload_type = 1;
  uint32 signer_id = 2;         // 0 = CA (weryfikuj wyłącznie wobec przypiętego ca_pubkey) lub klient; >0 = merchant_id z katalogu
  bytes signer_pubkey = 3;      // Puste dla CA i terminali z katalogu; 65 B raw P-256 dla klienta
  bytes payload = 4;            // Dokładne surowe bajty zakodowanej wiadomości
  bytes signature = 5;          // 64 B ECDSA P-256 (r || s)
}

// 7-dniowy certyfikat portfela klienta wydawany online przez Centralę (podpisany przez CA)
message WalletCertificate {
  bytes wallet_id = 1;          // 16 B losowy UUID (RODO-safe; mapowany na PESEL tylko w Centrali)
  bytes client_pubkey = 2;      // 65 B raw P-256 klucz urządzenia
  uint32 max_total_grosze = 3;  // 30000 (300 PLN)
  uint32 max_tx_grosze = 4;     // 8000 (80 PLN)
  uint64 valid_until_sec = 5;   // Unix timestamp wygaśnięcia (7 dni)
  uint32 tier = 6;              // 1 = Bankowy, 2 = Bon socjalny
}

// Podpisana przez CA/P1 e-Recepta przechowywana w telefonie pacjenta i weryfikowana offline w aptece
message PrescriptionCertificate {
  string prescription_id = 1;   // Unikalne ID e-Recepty
  bytes salt = 2;               // 16 B losowa sól zaszyta przez wystawcę (deterministyczny rx_nullifier)
  string drug_label = 3;        // Etykieta leku dla farmaceuty (NIE trafia do Gossipu!)
  uint64 valid_until_sec = 4;   // Ważność e-Recepty
}

// Portfel 1 (Pieniądze): zagregowany stan CRDT jednego portfela (~28 B)
message WalletStateRecord {
  bytes wallet_id_short = 1;    // 8 B SHA256(wallet_id)[0..8]
  uint32 max_tx_seq = 2;        // Najwyższy widziany numer sekwencyjny
  uint32 total_spent = 3;       // Najwyższa widziana suma cumulative_spent_grosze
  uint32 flags = 4;             // Bit 0: FLAG_FORK_DETECTED (1)
  uint32 hop_count = 5;         // 0 u źródła, +1 przy odbiorze, max 4
  bytes last_tx_hash = 6;       // 8 B SHA256(receiptEnvelope.payload)[0..8]
}

// Portfel 2 (e-Recepty): 8-bajtowy ślepy hash zużytej recepty (zero danych medycznych)
message RxNullifierRecord {
  bytes rx_nullifier = 1;       // 8 B SHA256(UTF8(prescription_id) || salt)[0..8]
  uint32 hop_count = 2;         // 0 u źródła, +1 przy odbiorze, max 4
}

// Podpisywana osobno przez terminal paczka Gossip (zawsze <= 400 B raw)
message GossipBatch {
  uint32 source_district = 1;   // ID dzielnicy terminala podpisującego paczkę (do 1-skokowej telemetrii)
  repeated WalletStateRecord wallet_records = 2;
  repeated RxNullifierRecord rx_records = 3;
}

// KROK 1 (Terminal -> Klient, pole primary w QR #1)
message PaymentRequest {
  uint32 merchant_id = 1;
  bytes merchant_nonce = 2;     // 8 B losowy nonce (jednorazowy, ochrona przed Replay Attack)
  uint32 amount_grosze = 3;     // 0 dla darmowej e-Recepty 65+
  ProductCategory category = 4;
  uint64 merchant_timestamp_sec = 5; // Zegar sklepu (audyt w Centrali)
}

// KROK 2 (Klient -> Terminal, pole primary w QR #2 — czyste rozliczenie bez gossipu!)
message PaymentReceipt {
  SignedEnvelope wallet_cert = 1;          // SignedEnvelope(PAYLOAD_WALLET_CERT) podpisany przez CA
  uint32 merchant_id = 2;
  bytes merchant_nonce = 3;                // Wiąże podpis dokładnie z żądaniem QR #1
  uint32 amount_grosze = 4;
  uint32 cumulative_spent_grosze = 5;      // Łączne wydatki klienta po tej tx (naprawia max(total_spent) w CRDT!)
  ProductCategory category = 6;
  uint32 tx_seq = 7;                       // Monotoniczny licznik (1, 2, 3...; skoki dozwolone po anulowaniu)
  bytes prev_tx_hash = 8;                  // 8 B (genesis dla tx_seq=1: 8 bajtów zerowych)
  SignedEnvelope prescription_cert = 9;    // Opcjonalny SignedEnvelope(PAYLOAD_RX_CERT) przy e-Recepcie
  uint64 merchant_timestamp_sec = 10;      // Echo znacznika czasu z PaymentRequest
}

// Zewnętrzna ramka transportowa QR #1 i QR #2 (całość <= 650 B raw -> <= ~880 znaków Base64url)
message QrFrame {
  SignedEnvelope primary = 1;              // PaymentRequest (QR #1) lub PaymentReceipt (QR #2)
  SignedEnvelope gossip = 2;               // Opcjonalny SignedEnvelope(PAYLOAD_GOSSIP_BATCH) podpisany przez terminal
}

// 1-skokowe zliczenie fizycznego przejścia klienta między dzielnicami
message DistrictFlowEdge {
  uint32 from_district = 1;
  uint32 to_district = 2;
  uint32 crossing_count = 3;
}

// Synchronizacja z Centralą po odzyskaniu sieci (POST /api/sync — opakowane w SignedEnvelope terminala!)
message SyncUpload {
  uint32 merchant_id = 1;
  uint32 district_id = 2;
  repeated SignedEnvelope receipts = 3;    // Pełny rejestr rozliczeniowy (zaakceptowane + odrzucone forki do audytu)
  repeated DistrictFlowEdge flows = 4;     // Anonimowe 1-skokowe przejścia dzielnic zliczone z carried_gossip
  repeated bytes rejected_tx_hashes = 5;   // 8 B tx_hash paragonów ODRZUCONYCH offline (FORK/RX) — tylko audyt, bez wypłaty
}
```

### 3. Przepływ transakcji offline (wymiana 2 kodów QR w 3 krokach maszyny stanów)

```text
  KLIENT (PWA Offline)                        TERMINAL SKLEPU / APTEKI (PWA Offline)
  [IndexedDB: cert, key,                      [IndexedDB (partycjonowane per merchantId):
   tx_seq, cumulative_spent,                   settlement_log, crdt_store, flow_counts,
   pending_tx, carried_gossip]                 pending_nonces, merchant_directory]
           |                                                  |
           |          Krok 1 (Terminal):                      |
           |          - Kasjer wpisuje kwotę / tryb e-Recepty |
           |          - Buduje SignedEnvelope(PaymentRequest) |
           |            + osobny SignedEnvelope(GossipBatch)  |
           |          - Zapisuje expected_nonce + żądanie     |
           |                                                  |
           | <======= [QR #1: QrFrame(request, gossip_A)]     |
           |                                                  |
  Krok 2 (Klient):                                            |
  - Weryfikuje podpis sklepu z katalogu                       |
  - Wyświetla ekran potwierdzenia (sklep + kwota)             |
  - Sprawdza: amount <= max_tx,                               |
    cumulative + amount <= max_total                          |
  - Odczytuje stare carried_gossip (z poprz. sklepu),         |
    a nowe gossip_A odkłada jako next_carried_gossip          |
  - Tworzy i zapisuje w pending_tx (idempotentne retry):      |
    PaymentReceipt (tx_seq+1, cumulative+amount,              |
    prev_tx_hash, opcjonalnie prescription_cert)              |
           |                                                  |
           | [QR #2: QrFrame(receipt, old_gossip)] ========>  |
           |                                                  |
           |                 Krok 3 (Terminal — wszystkie niezmienniki obowiązkowe):
           |                 1. Weryfikuje CA podpis na wallet_cert (ca_pubkey) i valid_until > now
           |                 2. Sprawdza bytesEqual(receiptEnv.signer_pubkey, cert.client_pubkey)
           |                 3. Weryfikuje podpis klienta na receiptEnv (PAYLOAD_PAYMENT_RECEIPT)
           |                 4. Sprawdza zgodność merchant_id, amount, category, merchant_nonce
           |                    i atomowo usuwa wykorzystany merchant_nonce (single-use)
           |                 5. Sprawdza amount <= cert.max_tx_grosze oraz cumulative <= max_total
           |                 6. Jeśli obecne old_gossip: weryfikuje podpis poprzedniego sklepu
           |                    z katalogu (błędne old_gossip jest ignorowane bez blokady płatności);
           |                    scala CRDT; jeśli source_district != self.district_id -> flow_counts++
           |                 7. Sprawdza CRDT dla wallet_id_short:
           |                    - Jeśli FLAG_FORK_DETECTED -> ODRZUĆ (FORK_DETECTED)
           |                    - Jeśli tx_seq <= known_max_tx_seq (i inny tx_hash) -> ODRZUĆ (FORK_DETECTED)
           |                    - Jeśli tx_seq > known_max_tx_seq i amount > 0 i
           |                      cumulative < known_spent + amount -> ODRZUĆ (FORK_DETECTED)
           |                    - Jeśli cumulative > cert.max_total_grosze -> ODRZUĆ (WALLET_LIMIT_EXCEEDED)
           |                 8. Jeśli prescription_cert: weryfikuje podpis CA, valid_until > now,
           |                    liczy rx_nullifier i sprawdza G-Set -> jeśli istnieje -> ODRZUĆ (RX_ALREADY_DISPENSED)
           |                 9. OK -> zapis do settlement_log + aktualizacja CRDT -> ZIELONY EKRAN
           |                    KONFLIKT -> zapis dowodu w settlement_log + flaga FORK w CRDT -> CZERWONY EKRAN
```

**Ochrona przed przypadkowym samowykluczeniem seniora (Abort w Kroku 2):**
- Po podpisaniu QR #2 klient przechowuje gotową ramkę w slocie `pending_tx`. Jeśli skan się nie powiedzie, przycisk „Pokaż kod ponownie” wyświetla **identyczny** QR #2 (100% idempotentny).
- Jeśli kasjer anuluje transakcję i wystawi nowe QR #1 z nowym `merchant_nonce`, klient trwale wycofuje poprzedni numer `tx_seq` (przeskakuje na `tx_seq + 1` bez doliczania anulowanej kwoty do `cumulative_spent_grosze`). Terminale i Centrala akceptują monotoniczne skoki `tx_seq > known_max_tx_seq`, dzięki czemu uczciwy klient nigdy nie wywoła fałszywego forka.

### 4. Silnik CRDT Gossip i budżet bajtów QR

1. **Monotoniczne łączenie (State-based CRDT):**
   - `WalletStateRecord`: dla danego `wallet_id_short` przyjmujemy `max(max_tx_seq)`, `max(total_spent)` oraz logiczne OR flag (`flags |= incoming.flags`). Jeśli dla tego samego `max_tx_seq` pojawi się inny `last_tx_hash`, ustawiamy `FLAG_FORK_DETECTED`.
   - `RxNullifierRecord`: zbiór rosnący (G-Set) — raz widziany `rx_nullifier` pozostaje oznaczony jako zrealizowany.
   - **Reguła `hop_count`:** Rekord utworzony lokalnie w sklepie ma `hop_count = 0`. Przy odbiorze paczki od innego terminala przyjmujemy `nextHop = incoming.hop_count + 1`; rekordy z `nextHop > 4` są odrzucane. Przy scalaniu tego samego stanu bierzemy `min(hop_count)`.
2. **Jeden prosty algorytm budowania paczki w MVP (`buildOutboundBatch(maxBytes = 400)`):**
   - Budżet całej ramki `QrFrame` wynosi `<= 650 B` raw (`<= ~880` znaków Base64url, szybko skanowalne w półmroku), z czego do `400 B` przypada na podpisany `GossipBatch`.
   - Kolejność pakowania (z lokalnym znacznikiem `receivedAt` w pamięci — 0 bajtów na drucie):
     1. Rekordy `WalletStateRecord` z flagą `FLAG_FORK_DETECTED` (od najświeższych lokalnie).
     2. Rekordy `RxNullifierRecord` (od najświeższych lokalnie).
     3. Pozostałe rekordy `WalletStateRecord` posortowane po lokalnym czasie aktualizacji (`receivedAt` malejąco), aż do wyczerpania limitu `400 B`.
3. **Telemetria przepływu ludności (bez śledzenia portfeli):**
   - Zamiast zapisywać dzielnicę na rekordzie portfela, terminal inkrementuje lokalny licznik `flow_counts[old_gossip.source_district][self.district_id]++`, gdy klient dostarczy paczkę podpisaną przez sklep z innej dzielnicy. Mierzy to bezpośrednie 1-skokowe fizyczne przejścia ludzi bez powiązania z żadnym `wallet_id`.

### 5. Kontrakt HTTP Centrali (`apps/server`, Node.js 24 + Fastify + `node:sqlite`)

Wszystkie endpointy działają przy połączeniu z siecią (przed blackoutem i po powrocie łączności).

| Metoda i ścieżka | Format wejścia / wyjścia | Logika kluczowa |
| --- | --- | --- |
| `POST /api/certificates/issue` | JSON (`IssueCertRequest` -> `IssueCertResponse` / `409`) | Sprawdza w `active_leases`, czy `peselHash` ma aktywny, nieunieważniony i niewygasły certyfikat na innym `clientPubkeyB64`. Jeśli tak -> zwraca `409 Conflict` (`ACTIVE_LEASE_CONFLICT`). Jeśli nie -> zapisuje nowy wiersz (klucz główny `wallet_id`) i zwraca podpisany `WalletCertificate` (`Base64url`). |
| `POST /api/certificates/revoke` | JSON (`RevokeCertRequest` -> `RevokeCertResponse`) | Ustawia `revoked_at_sec = now` na aktywnym wierszu `wallet_id` (nie usuwa wiersza — zachowuje mapowanie `wallet_id -> peselHash` dla opóźnionych paragonów!). W MVP przyjmuje `peselHash` + `walletId` (reset demo / handover online). |
| `GET /api/merchants/directory` | JSON (`MerchantDirectoryResponse`) | Zwraca listę 6 punktów demo (`merchantId`, `name`, `merchantType`, `districtId`, `districtName`, `pubkeyB64`). Klucz CA jest przypięty statycznie w kliencie, a klucze prywatne demo pochodzą z deterministycznego `seed.ts`. |
| `POST /api/sync` | Binarny `application/octet-stream` (`SignedEnvelope(PAYLOAD_SYNC_UPLOAD)`) -> JSON (`SyncResponse`) | Weryfikuje podpis terminala na `SyncUpload`, weryfikuje każdy `PaymentReceipt` przez `@mtarcza/core`, zapisuje transakcje idempotentnie (`INSERT OR IGNORE` po `tx_hash`), wykrywa konflikty `tx_seq` i klony `rx_nullifier` między wszystkimi sklepami (zapisując oba paragony w `detected_forks`), sumuje `flows` do `district_flows` i zwraca raport rozliczenia. |
| `GET /api/dashboard/telemetry` | JSON (`TelemetryDashboardResponse`) | Zwraca: (1) rozliczenia sklepów, (2) wykryte forki i klony recept z mapowaniem `wallet_id -> displayName / bankAccountId`, (3) zagregowane zużycie per dzielnica i kategoria ze zsynchronizowanych paragonów, (4) anonimową macierz `district_flows`. |

--------------------------------------------------------------------------------

## Non-Functional Requirements

### Security & Privacy

*   **Prywatność wobec sklepów i przechodniów (RODO — Rozporządzenie o Ochronie Danych Osobowych):** Certyfikat i paczki Gossip nie zawierają numeru PESEL ani nazwiska — wyłącznie losowy 16-bajtowy `wallet_id` (8 B skrótu w Gossipie). Mapowanie `wallet_id <-> PESEL / konto bankowe` istnieje wyłącznie w bazie Centrali.
*   **Prywatność medyczna e-Recept:** Paczki Gossip zawierają wyłącznie jednokierunkowy 8-bajtowy `rx_nullifier` bez nazwy leku, dawki i danych pacjenta; `drug_label` widzi wyłącznie apteka realizująca receptę.
*   **Ochrona przed atakiem Replay i fałszywym sprzedawcą:** Dwustronna weryfikacja podpisów z domenową separacją `PayloadType` i jednorazowym `merchant_nonce`.
*   **Ochrona przed cofniętym zegarem klienta (Clock Skew):** Ważność `valid_until_sec` sprawdzana względem zegara terminala; kolejność transakcji wyznacza monotoniczny `tx_seq`.

### Performance, Bandwidth & Energy

*   **Budżet transferu QR:** Cała ramka `QrFrame` `<= 650 B` raw (`<= ~880` znaków Base64url, poziom korekcji błędów QR `L`), w tym `GossipBatch <= 400 B` raw. Docelowy czas skanowania w półmroku: `<= 3 s`.
*   **Oszczędzanie energii:** Zero skanowania w tle (0 mA między transakcjami); widok klienta w motywie `#000000` (docelowy kontrast >= 7:1, cele dotykowe >= 48 px); strumień kamery zamykany natychmiast po odczycie QR.
*   **Dostępność offline:** Service Worker (`vite-plugin-pwa`) cache'uje wszystkie zasoby statyczne aplikacji; docelowy czas ponownego uruchomienia offline (`DOMContentLoaded` na `vite preview`): `<= 500 ms`.

### Rollout & Parallel Development Constraints

*   **HTTPS dla kamer mobilnych:** Testy na fizycznych telefonach wymagają HTTPS (np. lokalny tunel HTTPS z Vite proxy `/api -> http://localhost:3001`, aby uniknąć błędów mixed-content).
*   **Zamrożony kontrakt na `main`:** Etap 0 dostarcza kompilujący się kontrakt (`proto/mtarcza.proto`, wygenerowane moduły Protobuf, zaślepki `@mtarcza/core` oraz szkielet `apps/pwa` z placeholderem `DashboardPage.tsx`) przed rozgałęzieniem na 3 maszyny.

--------------------------------------------------------------------------------

## Risks & Mitigations

| Ryzyko / Tryb awarii | Skutek | Mitygacja (MVP vs Produkcja) |
| --- | --- | --- |
| **Skompromitowany (skradziony) terminal** | Złodziej może podpisać fałszywy `GossipBatch` z flagą `FLAG_FORK_DETECTED`, blokując uczciwego klienta w promieniu 4 przeskoków. | **MVP:** Każdy `GossipBatch` ma podpis `signer_id` terminala — fałszerstwo zostawia dowód do audytu w Centrali (akceptowany trade-off na 24h MVP). **Produkcja:** Dwufazowy `ForkChallenge` / `CompactForkProof` (2 podpisy klienta) + klucz terminala w sprzętowym Keystore. |
| **Ręczne unieważnienie zgubionego telefonu offline** | Terminal bez internetu nie wie o unieważnieniu i może przyjmować skradziony telefon przez pozostały okres 7-dniowego certyfikatu. | **MVP:** Zgłoszenie unieważnia wydawanie nowych certyfikatów i oznacza rozliczenia po syncu. **Produkcja:** Delty czarnej listy (CRL) w katalogu pre-blackout + tymczasowy bon zastępczy Tier 2 (80 PLN) do wygaśnięcia starego certyfikatu. |
| **Odpowiedzialność finansowa i zmowa sklepu przy double-spendzie** | Uczciwy Sklep B nie przyjmie płatności bez gwarancji wypłaty; z kolei bezwarunkowa gwarancja kusi do zmowy sklep–klient. | **Model polityki (proza):** Fundusz gwarancyjny pokrywa każdy poprawnie podpisany paragon uczciwego sklepu w ramach `max_tx_grosze = 80 PLN`, a Centrala windykuje dług od zmapowanego konta bankowego oszusta; w produkcji dochodzą limity wolumenu offline per sklep. |
| **Czyszczenie IndexedDB i brak background sync w Safari iOS PWA** | System może wyczyścić niezsynchronizowany rejestr sklepu; PWA na iOS nie odświeża certyfikatu niezawodnie w tle. | **MVP:** Wywołanie `navigator.storage.persist()` i instalacja na ekranie głównym; widoczny przycisk ręcznego odświeżenia certyfikatu online. **Produkcja:** Natywny moduł w mObywatelu z Android StrongBox / iOS Secure Enclave. |
| **Klonowanie profilu przeglądarki na zrootowanym telefonie** | W MVP klucz `extractable: false` w IndexedDB nie chroni przed skopiowaniem całego profilu systemu plików. | Ograniczenie limitu (`80 PLN/tx`, `300 PLN/portfel`), detekcja offline przez Gossip i pełny dowód dwóch podpisów w Centrali; w produkcji sprzętowy Secure Enclave / StrongBox. |
| **Korelacja 7-dniowego pseudonimu `wallet_id_short`** | Pasywny obserwator zbierający paczki Gossip może powiązać wizyty tego samego pseudonimu w różnych sklepach w trakcie jednego blackoutu. | Akceptowany kompromis wymagany do wykrywania double-spendingu offline (brak PESEL-u i danych osobowych); rotacja `wallet_id` przy każdym odnowieniu 7-dniowego certyfikatu. |
| **Skok obciążenia Centrali po powrocie prądu** | Pojedynczy proces Node.js + `node:sqlite` nie obsłuży jednoczesnego powrotu 100 000 terminali (miliony podpisów ECDSA). | `node:sqlite` jest zakresem MVP dla hackathonu; w produkcji `POST /api/sync` trafia do kolejki z bezstanowymi workerami weryfikującymi podpisy, partycjonowaną bazą i backoffem z jitterem po stronie terminali. |
| **Rozmiar lokalnej bazy CRDT w wielodniowym kryzysie** | Przy dużym ruchu baza CRDT rośnie liniowo z liczbą unikalnych aktywnych portfeli (~32–40 MB dla 2 mln osób). | W MVP (<5 KB danych demo) brak potrzeby ewikcji; w produkcji limit 30 MB LRU na cache CRDT (pełny `settlement_log` nigdy nie podlega ewikcji przed syncem). |

--------------------------------------------------------------------------------

## Alternatives Considered

### Alternative A: Brak synchronizacji offline (`NO_SYNC`, model szwedzkich kart EMV)

*   **Pros**: Najprostsza architektura; zerowy narzut bajtów w kodzie QR; brak modułu CRDT.
*   **Cons**: Pojedynczy oszust z zamrożoną aplikacją nie jest zatrzymywany między sklepami (przy 10h blackoutu i kolejkach szacunkowo 10–15 transakcji); brak ochrony przed wielokrotnym wykupem darmowych e-Recept 65+; brak danych o przepływach między dzielnicami przed pełnym powrotem sieci.
*   **Reason for Rejection**: Wstępne symulacje zespołu na gałęzi `simulation` wskazują wyraźny spadek strat z oszustw przy synchronizacji offline względem `NO_SYNC`. Wariant `NO_SYNC` pozostaje wyłącznie jako linia bazowa w prezentacji.

### Alternative B: Losowe mijanki Bluetooth (BLE) między przechodniami na ulicy (`STREET_BLE`)

*   **Pros**: Potencjalnie szybsze rozchodzenie się paczek bez wchodzenia do sklepów.
*   **Cons**: Ciągłe skanowanie BLE w tle pobiera 30–80 mA (~10–15% baterii w 10h); iOS blokuje ciągłe skanowanie w tle dla aplikacji zewnętrznych, a Android 8+ je dławi; krótkie mijanie (1–2 s) powoduje urwane transfery.
*   **Reason for Rejection**: Wstępne symulacje zespołu potwierdziły mały zysk względem dużego kosztu baterii i ograniczeń systemów mobilnych. Wariant wykluczony z wdrożenia.

### Alternative C: W pełni globalna propagacja wpisów Gossip (brak limitu przeskoków)

*   **Pros**: Brak licznika `hop_count`; szansa dotarcia zwykłego zakupu do odległej dzielnicy przed wykryciem oszustwa.
*   **Cons**: W małej paczce QR (`<= 400 B` na Gossip) wpisy z odległych dzielnic wypierają najświeższe wpisy z najbliższej okolicy.
*   **Reason for Rejection**: Efekt szumu w ograniczonym budżecie QR; w MVP zamrażamy wariant lokalny `hop_count <= 4` (a w symulatorze oceniamy osobno wariant hybrydowy pod przyszły transport BLE).

### Alternative D: Sztywne strefowanie geograficzne (`zone_id` z zameldowania)

*   **Pros**: Ogranicza zasięg zmotoryzowanego oszusta do kilku sklepów w dzielnicy zameldowania.
*   **Cons**: Odcina uczciwych obywateli, których blackout zaskoczył w pracy w innej dzielnicy lub w podróży.
*   **Reason for Rejection**: Nieakceptowalne ograniczenie dostępności dla obywateli poza miejscem zameldowania.

### Alternative E: Papierowa karta QR z 4-cyfrowym PIN-em (tryb 0% baterii w MVP)

*   **Pros**: Działa przy rozładowanym telefonie klienta oraz dla seniorów bez smartfona.
*   **Cons**: Podatność na nieuczciwego sprzedawcę (wpisanie PIN-u na cudzym terminalu ujawnia QR i PIN; 4 cyfry to 10 000 kombinacji; papier nie ma procesora do podpisania kwoty).
*   **Reason for Rejection**: Brak procesora kryptograficznego po stronie nośnika; w produkcji tryb 0% baterii obsługuje pasywny chip NFC w polskim e-Dowodzie.

### Alternative F: Dzielona pula (Sub-Wallets) lub swobodne przełączanie telefonu bez 7-dniowego certyfikatu

*   **Pros**: Dzielona pula obsługuje wiele telefonów; swobodne przełączanie nie blokuje konta po zgubieniu telefonu.
*   **Cons**: Swobodne przełączanie otwiera atak z trybem samolotowym (dwa aktywne portfele offline naraz); dzielona pula komplikuje UI ręcznym podziałem limitów przed kryzysem.
*   **Reason for Rejection**: Prostszy interfejs i mocniejsza ochrona przed duplikacją portfela przez 7-dniowy certyfikat jednego głównego telefonu z natychmiastowym zwrotem online.

### Alternative G: Synchronizacja wyłącznie pieniędzy (bez synchronizacji e-Recept)

*   **Pros**: Mniej kodu i brak osobnego rekordu w `GossipBatch`.
*   **Cons**: Leki 100% refundowane (0 PLN dla 65+ i dzieci 18-, np. insulina) omijają limit pieniężny, pozwalając na wielokrotny wykup z klonowanej e-Recepty.
*   **Reason for Rejection**: 8-bajtowy `rx_nullifier` zamyka lukę darmowych leków kosztem 10–12 B na rekord bez przesyłania danych medycznych.

### Alternative H: Fork kodu Android mObywatela (`mobywatel-android`, Kotlin) lub nowa aplikacja natywna

*   **Pros**: Natywny dostęp do BLE i Android Keystore.
*   **Cons**: Publiczny kod COI to wycinek UI bez backendu i kluczy; wysokie ryzyko utraty 6–10h z okna hackathonu (16h na implementację) na walkę z Gradle; brak działania na iOS bez konta Apple Developer.
*   **Reason for Rejection**: Zbyt wysokie ryzyko harmonogramowe; PWA stylizowana na mObywatela działa offline na docelowych smartfonach Android/iOS (Chrome/Safari) oraz laptopach, a warstwa rdzenia jest niezależna od transportu.

### Alternative I: Format JSON, certyfikaty terminali w QR oraz kompresja 33 B kluczy P-256

*   **Pros**: Czytelność JSON-a; 32 B oszczędności przy kompresji 33 B.
*   **Cons**: JSON powiększa paczki 3–4×; wysyłanie ~150 B certyfikatu sklepu w każdym QR zabiera ~23% budżetu 650 B; Web Crypto API nie wspiera natywnie 33 B kluczy P-256 (`DataError`).
*   **Reason for Rejection**: Statyczny Protobuf + pre-loaded katalog kluczy terminali + natywne 65 B `raw` P-256 łączą minimalny rozmiar ramki z zerową liczbą ręcznych algorytmów krzywych eliptycznych.

### Alternative J: Backend w Pythonie (FastAPI) lub brak serwera (`BroadcastChannel`) oraz `better-sqlite3`

*   **Pros**: FastAPI dzieli język z symulatorem; `better-sqlite3` jest popularne.
*   **Cons**: Python wymaga podwójnej implementacji Protobuf/ECDSA; brak serwera uniemożliwia synchronizację dwóch fizycznych telefonów; `better-sqlite3` na Windowsie (Node 24) grozi błędami kompilacji C++ `node-gyp`.
*   **Reason for Rejection**: Node.js 24 + Fastify + wbudowany `node:sqlite` współdzieli 100% kodu `@mtarcza/core` z PWA bez żadnej kompilacji natywnej.

--------------------------------------------------------------------------------

## Additional Resources

*   [PROJECT_STATE.md](../PROJECT_STATE.md) — bieżący stan ustaleń zespołu.
*   [ARCHITECTURE_AND_PROTOCOL.md](../ARCHITECTURE_AND_PROTOCOL.md) — analiza pamięci i kanałów transmisji.
*   [SECURITY_AND_TRADEOFFS.md](../SECURITY_AND_TRADEOFFS.md) — model zagrożeń, atak na osoby podstawione i tabela kompromisów.
*   [MARKET_AND_USE_CASES.md](../MARKET_AND_USE_CASES.md) — porównanie ze Szwecją (Riksbank VII 2026), Digital Euro, Crunchfish i TCO.
*   [EVIDENCE_AND_DATA.md](../EVIDENCE_AND_DATA.md) — zweryfikowane źródła (Hiszpania 2025, EBC/EBA, NYC 2003, Vahdat & Becker 2000, Zhao et al. 2006, Eagle & Pentland 2006, Keränen et al. 2009, pomiary BLE).
*   [SIMULATION_SPEC.md](../SIMULATION_SPEC.md) — specyfikacja symulatora (gałąź `simulation`).
*   [PRESENTATION_STRUCTURE.md](../PRESENTATION_STRUCTURE.md) — plan 5-minutowego wystąpienia finałowego.

## Future Improvements

*   **Transport BLE / Wi-Fi Direct z Set Reconciliation (Capacitor / natywny mObywatel):** Przejście z kodów QR na krótkodystansowy Bluetooth/Wi-Fi Direct przy kasie z synchronizacją różnicową (Bloom Filter / IBLT) oraz ewentualnym kodowaniem Base45 dla trybu awaryjnego QR.
*   **Dwufazowy `ForkChallenge` / `CompactForkProof` i epokowy filtr Blooma CRDT:** Kryptograficzne udowadnianie forków między sklepami przeciw skompromitowanym terminalom oraz skalowanie globalnej detekcji e-Recept (z ostrzeżeniem ręcznej weryfikacji dla trafień spoza dzielnicy).
*   **Rozdzielenie tożsamości medycznej i bankowej:** Osobny klucz/paragon `RxDispenseReceipt` bez łączenia bankowego `wallet_id` z apteką.
*   **Obsługa 0% baterii przez pasywny chip NFC e-Dowodu oraz sprzętowy Keystore (StrongBox / Secure Enclave):** Odporność na rozładowany telefon i klonowanie profilu na zrootowanych urządzeniach.
*   **Bony gminne i racjonowanie zasobów:** Trzeci typ rekordu CRDT (np. dzienny przydział wody lub paliwa) na tym samym protokole.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

Plan obejmuje **1 etap przygotowawczy na `main`** (zamrażający kontrakt, wygenerowany Protobuf i kompilujące się zaślepki) oraz **3 równoległe strumienie robocze** bez nakładających się plików:

*   **Etap 0 (`main` — Zamrożony Kontrakt i Szkielety):** `package.json`, `tsconfig.base.json`, `.gitignore`, `proto/mtarcza.proto`, wygenerowane `packages/core/src/generated/mtarcza.{js,d.ts}`, kontrakt (`constants.ts`, `types.ts`, `seed.ts`) + kompilujące się zaślepki w `packages/core`, oraz szkielet `apps/pwa` (z `package.json`, `vite.config.ts`, `vite-env.d.ts`, ikonami i pustym `DashboardPage.tsx`).
*   **Strumień 1 — Maszyna 1 (`feat/core-crypto`):** pełna implementacja `packages/core/src/{proto,crypto,crdt,handshake}.ts` + 3 pliki testowe Vitest (`environment: 'node'`).
*   **Strumień 2 — Maszyna 2 (`feat/pwa-ui`):** `apps/pwa/src/` **z wyłączeniem `pages/DashboardPage.tsx`** (IndexedDB partycjonowane per `merchantId`, `QrDisplay`, `QrScanner` ze strażnikiem StrictMode, `ClientPage`, `TerminalPage`, `App.tsx`, `theme.css`).
*   **Strumień 3 — Maszyna 3 (`feat/backend-dashboard`):** cały `apps/server/` (Fastify + wbudowany `node:sqlite`, testy integracyjne) oraz implementacja `apps/pwa/src/pages/DashboardPage.tsx` (czystym CSS/SVG, zero dodatkowych pakietów).

---

### Zamrożone kontrakty DTO i stanów (`packages/core/src/types.ts`)

Wszystkie 3 strumienie implementują dokładnie te interfejsy:

```ts
export type MerchantType = "GROCERY" | "PHARMACY" | "BAKERY" | "WATER_POINT";

export enum ErrorCode {
  INVALID_SIGNATURE = "INVALID_SIGNATURE",
  EXPIRED_CERTIFICATE = "EXPIRED_CERTIFICATE",
  MERCHANT_UNKNOWN = "MERCHANT_UNKNOWN",
  NONCE_MISMATCH = "NONCE_MISMATCH",
  TX_LIMIT_EXCEEDED = "TX_LIMIT_EXCEEDED",
  WALLET_LIMIT_EXCEEDED = "WALLET_LIMIT_EXCEEDED",
  FORK_DETECTED = "FORK_DETECTED",
  RX_ALREADY_DISPENSED = "RX_ALREADY_DISPENSED",
  ACTIVE_LEASE_CONFLICT = "ACTIVE_LEASE_CONFLICT",
}

export interface MerchantDirectoryEntry {
  merchantId: number;
  name: string;
  merchantType: MerchantType;
  districtId: number;
  districtName: string;
  pubkeyB64Url: string; // 65 B raw P-256 w Base64url
}

// 1. POST /api/certificates/issue
export interface IssueCertRequest {
  peselHash: string;
  clientPubkeyB64Url: string; // 65 B raw P-256
  tier?: 1 | 2;
}
export interface IssueCertResponse {
  walletId: string;           // UUID hex
  walletCertEnvelopeB64Url: string;
  validUntilSec: number;
  prescriptionsB64Url: string[]; // Podpisane przez CA SignedEnvelope(PAYLOAD_RX_CERT) dla profilu demo
}

// 2. POST /api/certificates/revoke (reset dzierżawy / handover demo)
export interface RevokeCertRequest {
  peselHash: string;
  walletId: string;
}
export interface RevokeCertResponse {
  revoked: boolean;
  revokedAtSec: number;
}

// 3. GET /api/merchants/directory (JSON)
export interface MerchantDirectoryResponse {
  caPubkeyB64Url: string;
  merchants: MerchantDirectoryEntry[];
}

// 4. POST /api/sync (body: raw bytes SignedEnvelope(PAYLOAD_SYNC_UPLOAD))
export interface SyncResponse {
  acceptedReceipts: number;
  duplicateIgnored: number;
  invalidRejected: number;
  newForksDetected: number;
  newRxClonesDetected: number;
}

// 5. GET /api/dashboard/telemetry
export interface TelemetryDashboardResponse {
  settlements: Array<{
    merchantId: number;
    merchantName: string;
    districtName: string;
    txCount: number;
    totalGrosze: number;
  }>;
  detectedForks: Array<{
    id: number;
    walletId: string;
    displayName: string;
    bankAccountId: string;
    conflictingSeq: number;
    merchantA: string;
    merchantB: string;
    receiptAB64Url: string;
    receiptBB64Url: string;
  }>;
  rxClones: Array<{
    rxNullifierHex: string;
    merchantA: string;
    merchantB: string;
  }>;
  districtConsumption: Array<{
    districtId: number;
    districtName: string;
    category: number;
    txCount: number;
    totalGrosze: number;
  }>;
  districtFlows: Array<{
    fromDistrict: string;
    toDistrict: string;
    crossingCount: number;
  }>;
}
```

---

### Target Files to Create/Modify (19 modułów logicznych)

#### Etap 0 — Zamrożony Kontrakt i Szkielety (`main`)

##### 1. `package.json`, `tsconfig.base.json`, `.gitignore` (Create)
*   **Type / Scope**: Konfiguracja 3-pakietowego monorepo (`workspaces: ["packages/core", "apps/server", "apps/pwa"]`), wymagany Node `>= 24.0.0`.
*   **Proposed Changes**:
    *   `package.json`: topologiczny skrypt `build` (`npm run build -w @mtarcza/core && npm run build -w @mtarcza/server && npm run build -w @mtarcza/pwa`), `typecheck` (dla 3 pakietów), `test` (`core` + `server`), `proto:gen` (`pbjs -t static-module -w esm --force-number --keep-case -o packages/core/src/generated/mtarcza.js proto/mtarcza.proto && pbts -o packages/core/src/generated/mtarcza.d.ts packages/core/src/generated/mtarcza.js`), `dev:server`, `dev:pwa`.
    *   `tsconfig.base.json`: `strict: true`, `target: "ES2022"`, `module: "NodeNext"`, `moduleResolution: "NodeNext"` (dla `packages/core` i `apps/server`; `apps/pwa/tsconfig.json` nadpisuje `moduleResolution: "Bundler"`).
    *   `.gitignore`: `node_modules/`, `dist/`, `*.sqlite`, `*.sqlite-wal`, `*.sqlite-shm`, `.env`.

##### 2. `proto/mtarcza.proto` & `packages/core/src/generated/mtarcza.{js,d.ts}` (Create)
*   **Type / Scope**: Zamrożony schemat Protobuf v3 i jego statycznie wygenerowany moduł ESM.
*   **Proposed Changes**: Zawiera dokładnie wiadomości z sekcji Technical Plan §2 (`QrFrame`, `SignedEnvelope` z `PayloadType`, `WalletCertificate`, `PrescriptionCertificate`, `WalletStateRecord`, `RxNullifierRecord`, `GossipBatch`, `PaymentRequest`, `PaymentReceipt` z `cumulative_spent_grosze`, `DistrictFlowEdge`, `SyncUpload`). Statyczny plik JS działa offline w Vite bez wczytywania `.proto` w runtime.

##### 3. `packages/core/package.json`, `packages/core/tsconfig.json`, `packages/core/vitest.config.ts` (Create)
*   **Type / Scope**: Pakiet izomorficzny `@mtarcza/core` (`dependencies: { "protobufjs": "^7.4.0" }`, `devDependencies: { "protobufjs-cli": "^1.1.3", "vitest": "^3.0.0", "tsup": "^8.0.0" }`).
*   **Proposed Changes**: `vitest.config.ts` ustawia `test: { environment: "node" }` (zapewnia natywny `globalThis.crypto.subtle`). Budowanie przez `tsup` do ESM + `.d.ts`.

##### 4. `packages/core/src/constants.ts`, `packages/core/src/types.ts`, `packages/core/src/seed.ts` (Create)
*   **Type / Scope**: Zamrożony kontrakt stałych, DTO, stanów i deterministycznego seeda demo.
*   **Proposed Changes**:
    *   `constants.ts`: `DEFAULT_LEASE_SECONDS = 604800`, `BANK_TIER_LIMIT_GROSZE = 30000`, `BANK_TIER_MAX_TX_GROSZE = 8000`, `SOCIAL_TIER_LIMIT_GROSZE = 8000`, `QR_FRAME_MAX_RAW_BYTES = 650`, `GOSSIP_BATCH_MAX_RAW_BYTES = 400`, `LOCAL_MAX_HOPS = 4`, `FLAG_FORK_DETECTED = 1`, `QR_PREFIX = "MT1:"`, `DOMAIN_PREFIX = "MTARCZA_V1:"`.
    *   `types.ts`: wszystkie interfejsy DTO z sekcji powyżej + typy `ClientWalletState`, `TerminalState`, `CommitResult`, `MergeResult`, `ClientRollbackSnapshot`.
    *   `seed.ts`: deterministyczne pary kluczy demo ECDSA P-256 (JWK) dla CA (`ca_pubkey` przypięty statycznie!) oraz dokładnie 6 punktów w 2 dzielnicach: **Mokotów (ID 1)**: `1: Apteka Centrum`, `2: Sklep Spożywczy Kłos`, `3: Piekarnia Róg`; **Wola (ID 2)**: `4: Apteka Wola`, `5: Market Wola`, `6: Punkt Wody`. Plus 3 profile obywateli: `Senior 65+` (z e-Receptą *Insulina 100 j.m.*, `prescription_id = "RX-INS-2026-001"`, `salt` 16 B, cena 0 PLN), `Uczciwy Klient`, `Oszust` (z bankAccountId do audytu w Centrali).

##### 5. `packages/core/src/index.ts` + kompilujące się zaślepki `proto.ts`, `crypto.ts`, `crdt.ts`, `handshake.ts` (Create)
*   **Type / Scope**: Zamrożona fasada eksportów `@mtarcza/core` w Etapie 0.
*   **Proposed Changes**: Eksportuje pełne sygnatury funkcji i klasy `CrdtGossipStore` (w Etapie 0 jako zaślepki pozwalające na natychmiastowy `typecheck` Maszyn 2 i 3).

##### 6. Szkielet `apps/pwa/` (Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/vite-env.d.ts`, `public/icon.svg`, `src/pages/DashboardPage.tsx`)
*   **Type / Scope**: Szkielet PWA na `main` odblokowujący jednoczesną pracę Strumienia 2 i Strumienia 3.
*   **Proposed Changes**:
    *   `vite.config.ts`: `vite-plugin-pwa` (Workbox precache, `display: "standalone"`, `navigateFallback: "/index.html"`, `navigateFallbackDenylist: [/^\/api\//]`), `optimizeDeps: { include: ["protobufjs", "protobufjs/minimal"] }`, dev proxy `/api -> http://localhost:3001`.
    *   `src/vite-env.d.ts`: `/// <reference types="vite-plugin-pwa/client" />`.
    *   `src/pages/DashboardPage.tsx`: placeholder `export function DashboardPage() { return null; }` przejmowany przez Strumień 3.

---

#### Strumień 1 — Rdzeń Protokołu i Kryptografii (`feat/core-crypto`, Maszyna 1)

##### 7. `packages/core/src/proto.ts` (Modify stub)
*   **Type / Scope**: Enkodowanie/dekodowanie wygenerowanego Protobuf i Base64url.
*   **Proposed Changes**: Eksportuje typowane wrappery nad `src/generated/mtarcza.js` (z konwersją `Number(valid_until_sec)`), `toBase64Url(bytes): string`, `fromBase64Url(str): Uint8Array`, `encodeQrFrame(frame): string` (z prefiksem `MT1:`), `decodeQrFrame(raw): QrFrame`.

##### 8. `packages/core/src/crypto.ts` (Modify stub)
*   **Type / Scope**: Natywna kryptografia Web Crypto (`ECDSA P-256`, `SHA-256`, 65 B `raw` pubkeys).
*   **Proposed Changes**: Implementuje:
    *   `generateDeviceKeyPair(extractable = false)`, `importJwkKeyPair(jwk)`, `exportRawPubKey(key): Promise<Uint8Array>` (65 B), `importRawPubKey(bytes): Promise<CryptoKey>`.
    *   `sha256Short(bytes, len = 8)` i `computeTxHash(receiptPayloadBytes)` (8 B) oraz `computeRxNullifier(prescriptionId, salt)` (`SHA256(UTF8(prescriptionId) || salt)[0..8]`).
    *   `createSignedEnvelope(payloadType, signerId, signerPubkey, payloadBytes, privateKey)` oraz `verifyAndOpenEnvelope(envelope, expectedType, resolvePubKey)` — buduje preimage `UTF8("MTARCZA_V1:") || byte(payloadType) || payload`, weryfikuje podpis przed dekodowaniem (dla `PAYLOAD_WALLET_CERT` i `PAYLOAD_RX_CERT` używa wyłącznie przypiętego `caPubKey`).

##### 9. `packages/core/src/crdt.ts` (Modify stub)
*   **Type / Scope**: Silnik stanu CRDT Gossip i pakowania paczek `<= 400 B`.
*   **Proposed Changes**: Implementuje `CrdtGossipStore`:
    *   `mergeBatch(batch, nowMs): MergeResult` — zwiększa `hop_count + 1`, odrzuca `> 4`, łączy `WalletStateRecord` przez `max(max_tx_seq)`, `max(total_spent)`, `flags |= incoming.flags`, `min(hop_count)`, oznacza `FLAG_FORK_DETECTED` przy niezgodnym `last_tx_hash` dla tego samego `max_tx_seq`, zapisuje lokalny `receivedAt = nowMs`, dodaje `RxNullifierRecord` do G-Set.
    *   `checkAndRecordLocalTx(walletIdShort, txSeq, amountGrosze, cumulativeSpent, txHash, rxNullifier?)` — sprawdza wszystkie niezmienniki z Kroku 3 (fork, monotoniczność wydatków, zużyta recepta), aktualizuje stan z `hop_count = 0`.
    *   `buildOutboundBatch(sourceDistrict, maxBytes = 400): GossipBatch` — pakuje w kolejności: 1. `FLAG_FORK_DETECTED`, 2. `RxNullifierRecord`, 3. pozostałe `WalletStateRecord` wg `receivedAt` malejąco, pilnując rozmiaru binarnego `<= maxBytes`.
    *   `toJSON()` / `fromJSON()` — serializacja do IndexedDB.

##### 10. `packages/core/src/handshake.ts` (Modify stub)
*   **Type / Scope**: Maszyna stanów wymiany 2 kodów QR (3 kroki: `merchantCreateRequest`, `clientProcessRequestAndSign`, `merchantVerifyAndCommit`).
*   **Proposed Changes**: Implementuje wszystkie sprawdzenia z sekcji Technical Plan §3: weryfikację podpisu sklepu z katalogu, weryfikację certyfikatu CA, wiązanie `signer_pubkey == cert.client_pubkey`, jednorazowy `merchant_nonce`, obsługę idempotentnego slotu `pending_tx` (wycofanie anulowanego `tx_seq`), niezależne weryfikowanie `old_gossip` (błędny gossip ignorowany bez blokowania płatności), liczenie 1-skokowych przejść dzielnic oraz weryfikację `PrescriptionCertificate` w QR #2.

##### 11. `packages/core/test/crypto.test.ts`, `packages/core/test/crdt.test.ts`, `packages/core/test/handshake.test.ts` (Create)
*   **Type / Scope**: Testy jednostkowe Vitest (`environment: 'node'`).
*   **Proposed Changes**: Pokrywają: tamper 1 bajtu w `SignedEnvelope`, pomylenie `PayloadType`, podszycie się pod `caPubKey`, replay attack (`NONCE_MISMATCH`), wygasły certyfikat (`EXPIRED_CERTIFICATE`), `TX_LIMIT_EXCEEDED`, `WALLET_LIMIT_EXCEEDED`, `cumulative_spent` w 2 odłączonych sklepach, pełny CUJ 1 (zakup 45 PLN), CUJ 2 (blokada klonu darmowej e-Recepty 0 PLN), CUJ 3 (Rollback wykryty przez Gossip), idempotentne `pending_tx` bez self-forka oraz twardy limit `QrFrame <= 650 B` i `GossipBatch <= 400 B`.

---

#### Strumień 2 — Aplikacja PWA: Klient + Terminal (`feat/pwa-ui`, Maszyna 2)

##### 12. `apps/pwa/src/storage/db.ts` (Create)
*   **Type / Scope**: Trwały zapis IndexedDB (`idb`), baza `mtarcza-db` v1 + `navigator.storage.persist()`.
*   **Proposed Changes**: Object stores:
    *   `client_wallet` (klucz `"active"`): klucz `CryptoKey` (`extractable: false`), certyfikat, `tx_seq`, `prev_tx_hash`, `cumulative_spent`, `pending_tx`, lista lokalnych `PrescriptionCertificate`, `carried_gossip`, oraz serializowalny `rollback_snapshot` (nigdy nie nadpisuje `CryptoKey`!).
    *   `terminal_states` (**partycjonowany po `merchantId`!**): `{ merchantId, crdtJson, flowCounts, pendingRequest }`.
    *   `terminal_settlement_log` (**indeksowany po `merchantId`!**): `{ id, merchantId, txHash, receiptEnvelopeB64Url, status: "ACCEPTED" | "FORK_REJECTED", synced: boolean }`.
    *   `merchant_directory`: pre-loaded katalog kluczy publicznych.

##### 13. `apps/pwa/src/components/QrDisplay.tsx` & `apps/pwa/src/components/QrScanner.tsx` (Create)
*   **Type / Scope**: Wyświetlanie (`qrcode`, `errorCorrectionLevel: 'L'`) i skanowanie (`html5-qrcode`) ramek `QrFrame`.
*   **Proposed Changes**: Pokazują na żywo rozmiar ramki (`QrFrame: 438 B | Gossip: 12 wpisów`), udostępniają fallback kopiuj/wklej tekstu `MT1:...` (testy na jednym laptopie bez kamery) oraz zawierają strażnik `isMounted` + `scanner.isScanning` zapobiegający crashom w React `<StrictMode>` i natychmiast zamykający kamerę po odczycie.

##### 14. `apps/pwa/src/pages/ClientPage.tsx` (Create)
*   **Type / Scope**: Widok Klienta stylizowany na moduł mObywatela w motywie kryzysowym OLED (`#000000`).
*   **Proposed Changes**:
    *   Ekran główny: saldo offline, ważność 7-dniowego certyfikatu, aktywne e-Recepty (*Insulina 100 j.m. — 0 PLN*), wskaźnik sieci (`ONLINE` / `OFFLINE`), jeden główny przycisk **„Zapłać / Realizuj e-Receptę”** otwierający skaner QR.
    *   Po skanie QR #1: ekran potwierdzenia nazwy sklepu i kwoty (1 klik → podpis i wyświetlenie QR #2) + przycisk „Pokaż ostatni QR ponownie” (`pending_tx`) i „Anuluj (wycofaj numer tx)”.
    *   Zwijany panel demo: wybór profilu (*Senior 65+*, *Uczciwy Klient*, *Oszust*), pobranie/zwrot certyfikatu online oraz przyciski **„Zapisz stan (snapshot)”** i **„Symuluj Rollback + usuń Gossip”** do demonstracji CUJ 2 i CUJ 3.

##### 15. `apps/pwa/src/pages/TerminalPage.tsx` (Create)
*   **Type / Scope**: Widok Terminala Sklepu/Apteki obsługujący transakcje offline (synchronizacja rozliczeń online).
*   **Proposed Changes**:
    *   Przełącznik aktywnego z 6 punktów demo (*Apteka Centrum*, *Sklep Spożywczy Kłos*, *Piekarnia Róg*, *Apteka Wola*, *Market Wola*, *Punkt Wody*) — ładuje odizolowany stan IndexedDB dla danego `merchantId` i klucz prywatny demo z `seed.ts`.
    *   Formularz transakcji (kwota + kategoria lub tryb e-Recepty 0 PLN) → generuje QR #1 → skanuje QR #2 → wyświetla duży zielony ekran akceptacji (dla apteki wraz z `drug_label`) albo czerwony ekran odrzucenia z dokładnym `ErrorCode`.
    *   Podgląd stanu lokalnego: pełna lista transakcji sklepu, licznik wpisów CRDT i przejść dzielnic oraz przycisk **„Synchronizuj z Centralą”** (`POST /api/sync`).

##### 16. `apps/pwa/src/App.tsx`, `apps/pwa/src/main.tsx`, `apps/pwa/src/styles/theme.css` (Create)
*   **Type / Scope**: Nawigacja między 3 rolami (`Klient`, `Terminal`, `Sztab` przez pasek górny z synchronizacją hash/path `/dashboard`), rejestracja Service Workera i style OLED (`#000000`, kontrast >= 7:1, przyciski >= 48 px).

---

#### Strumień 3 — Backend Centrali i Dashboard Sztabu (`feat/backend-dashboard`, Maszyna 3)

##### 17. `apps/server/package.json`, `apps/server/tsconfig.json`, `apps/server/src/db/schema.ts`, `apps/server/src/crypto/ca.ts` (Create)
*   **Type / Scope**: Serwer Node.js 24 + Fastify + `@fastify/cors` + wbudowany **`node:sqlite` (`DatabaseSync`)** + `tsx` (dev) + `tsup` (build).
*   **Proposed Changes**:
    *   `schema.ts` tworzy tabele w `mtarcza.sqlite`:
        *   `system_keys(key_name PRIMARY KEY, jwk_json TEXT)` (trwały klucz CA z `seed.ts`).
        *   `citizens(pesel_hash TEXT PRIMARY KEY, display_name TEXT, bank_account_id TEXT, tier INTEGER)`.
        *   `active_leases(wallet_id TEXT PRIMARY KEY, wallet_id_short TEXT, pesel_hash TEXT, device_pubkey_b64 TEXT, valid_until_sec INTEGER, revoked_at_sec INTEGER)` + `CREATE UNIQUE INDEX idx_active_lease ON active_leases(pesel_hash) WHERE revoked_at_sec IS NULL` (zachowuje pełną historię mapowania po zmianie telefonu!).
        *   `settled_transactions(tx_hash TEXT PRIMARY KEY, wallet_id TEXT, merchant_id INTEGER, district_id INTEGER, amount_grosze INTEGER, cumulative_spent_grosze INTEGER, category INTEGER, tx_seq INTEGER, prev_tx_hash TEXT, rx_nullifier TEXT, status TEXT, raw_envelope_b64url TEXT, synced_at_sec INTEGER)`.
        *   `detected_forks(id INTEGER PRIMARY KEY AUTOINCREMENT, wallet_id TEXT, pesel_hash TEXT, conflicting_seq INTEGER, merchant_a INTEGER, merchant_b INTEGER, receipt_a_b64url TEXT, receipt_b_b64url TEXT, detected_at_sec INTEGER)`.
        *   `detected_rx_clones(rx_nullifier TEXT PRIMARY KEY, merchant_a INTEGER, merchant_b INTEGER, detected_at_sec INTEGER)`.
        *   `district_flows(from_district INTEGER, to_district INTEGER, crossing_count INTEGER, PRIMARY KEY (from_district, to_district))`.
    *   `ca.ts`: wczytuje klucz CA z `system_keys` (lub zapisuje deterministyczny klucz CA z `@mtarcza/core/seed` przy pierwszym starcie), seed'uje 3 obywateli i podpisuje `WalletCertificate` oraz `PrescriptionCertificate`.

##### 18. `apps/server/src/routes/{certificates,merchants,sync}.ts`, `apps/server/src/index.ts`, `apps/server/test/server.test.ts` (Create)
*   **Type / Scope**: 5 endpointów HTTP + testy integracyjne (`fastify.inject` + Vitest).
*   **Proposed Changes**:
    *   `index.ts`: rejestruje `@fastify/cors`, `fastify.addContentTypeParser('application/octet-stream', { parseAs: 'buffer' }, ...)` oraz zamknięcie bazy `node:sqlite` na `SIGINT`/`SIGTERM`.
    *   `certificates.ts`: `POST /api/certificates/issue` (`409 Conflict` na drugim urządzeniu) oraz `POST /api/certificates/revoke`.
    *   `merchants.ts`: `GET /api/merchants/directory` (JSON).
    *   `sync.ts`: `POST /api/sync` (weryfikacja podpisu terminala na `SyncUpload`, idempotentny `INSERT OR IGNORE` po `tx_hash`, wykrywanie forków między sklepami + klonów `rx_nullifier`, agregacja `flows`) oraz `GET /api/dashboard/telemetry`.
    *   `server.test.ts`: testy dla `409 Conflict`, handoveru po `revoke`, zachowania mapowania starego `wallet_id`, idempotentnego powtórzenia `POST /api/sync`, wykrycia cross-shop double-spendingu, klonu darmowej e-Recepty i poprawności telemetrii.

##### 19. `apps/pwa/src/pages/DashboardPage.tsx` (Modify stub) & `README.md` (Modify)
*   **Type / Scope**: Widok Panelu Sztabu Kryzysowego (czysty CSS/SVG bez zewnętrznych bibliotek wykresów) + aktualizacja dokumentacji głównej.
*   **Proposed Changes**:
    *   `DashboardPage.tsx`: pobiera `GET /api/dashboard/telemetry` i wyświetla: (1) tabelę rozliczeń sklepów, (2) alerty wykrytych forków i klonów e-Recept z nazwą/kontem z bazy Centrali, (3) słupkowy wykres SVG/CSS zużycia kategorii produktów per dzielnica, (4) tabelę/graf bezpośrednich 1-skokowych przepływów ludności między dzielnicami.
    *   `README.md`: instrukcja uruchomienia (`npm install`, `npm run build`, `npm run dev:server`, `npm run dev:pwa`), opis architektury i poprawny link do `./docs/designs/mtarcza-offline-payments.md`.

---

### Verification Plan

*   **Compilation & Typecheck:**
    *   `npm run typecheck` (`tsc --noEmit` bez błędów w `@mtarcza/core`, `@mtarcza/server`, `@mtarcza/pwa`).
    *   `npm run build` (topologiczna kompilacja: `core -> server -> pwa`, w tym wygenerowany `apps/pwa/dist/sw.js`).
*   **Unit & Integration Tests (`npm test` — Vitest):**
    *   Wszystkie testy przechodzą w `packages/core/test/{crypto,crdt,handshake}.test.ts` (`environment: 'node'`) oraz `apps/server/test/server.test.ts`.
    *   Obowiązkowe asercje w testach automatycznych:
        1. Zmiana 1 bajtu w `SignedEnvelope.payload` lub zamiana `PayloadType` zwraca `INVALID_SIGNATURE`.
        2. Powtórzenie paragonu z innym `merchant_nonce` zwraca `NONCE_MISMATCH`.
        3. Wygasły certyfikat zwraca `EXPIRED_CERTIFICATE`; przekroczenie limitu zwraca `TX_LIMIT_EXCEEDED` / `WALLET_LIMIT_EXCEEDED`.
        4. Dwa zakupy po 45 PLN w odłączonych sklepach poprawnie scalają `total_spent = 9000` przez `cumulative_spent_grosze`.
        5. Rozmiar całej ramki `QrFrame` w testach CUJ 1–3 nie przekracza `650 B` raw (`GossipBatch <= 400 B`).
        6. Klon darmowej e-Recepty 0 PLN przeniesiony Gossipem zostaje odrzucony kodem `RX_ALREADY_DISPENSED` bez wycieku `drug_label`.
        7. Rollback oszusta wykryty przez Gossip w drugim sklepie zwraca `FORK_DETECTED`; powtórzenie `pending_tx` nie powoduje self-forka.
        8. Próba wydania certyfikatu na drugie urządzenie bez `revoke` zwraca `409 Conflict`; po `revoke` handover działa, a stary `wallet_id` nadal mapuje się na `bank_account_id` w `POST /api/sync`.
        9. Ponowne wysłanie tej samej paczki `POST /api/sync` jest idempotentne (`duplicateIgnored > 0`, `newForksDetected == 0`).
*   **E2E / Manual Demo Verification (na `vite preview` + uruchomionym `apps/server`):**
    1. Załadować `apps/pwa` (`npm run build && npx vite preview -w @mtarcza/pwa`), pobrać certyfikat i katalog kluczy, włączyć **tryb samolotowy / DevTools Offline** i odświeżyć stronę (`DOMContentLoaded <= 500 ms` z Service Workera).
    2. Przejść **CUJ 1** (1 klik uruchamia skaner QR → potwierdzenie `Sklep Spożywczy Kłos / 45,00 PLN` → podpis i QR #2 → zielony ekran).
    3. Przejść **CUJ 2** (realizacja darmowej *Insuliny 100 j.m.* w *Aptece Centrum* → przejście uczciwego klienta do *Apteki Wola* → odrzucenie klonu z kodem `RX_ALREADY_DISPENSED`).
    4. Przejść **CUJ 3** (zakup 80 PLN w *Sklepie Spożywczym Kłos* → Rollback + usunięcie Gossipu → przejście uczciwego klienta do *Piekarni Róg* → odrzucenie oszusta z kodem `FORK_DETECTED`).
    5. Wyłączyć tryb offline, kliknąć „Synchronizuj z Centralą” na terminalach i zweryfikować **CUJ 4** w widoku `Sztab` (`/dashboard` — rozliczenia, wykryte forki z kontem bankowym, zużycie per dzielnica, 1-skokowe przepływy między dzielnicami).
