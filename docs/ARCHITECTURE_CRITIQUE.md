# Bezlitośnie uczciwy audyt projektu mTarcza (Principal Architect / Jury BHL 2026)

> Raport wygenerowany przez niezależnego agenta krytyka architektury (`harsh-arch-critic`), uzupełniony o status wdrożonych poprawek awaryjnych.

---

## 1. Czy ktokolwiek z tego realnie skorzysta? (Produkt, UX, adopcja)

### 1.1. Mit „80-letniego seniora i 1 kliknięcia” vs realny UX 2-stronnego gęstego QR po ciemku
W `docs/PRESENTATION_STRUCTURE.md:14` i `docs/PROJECT_STATE.md:14` obiecujecie: *„80-letni senior w stresie musi zapłacić 1 kliknięciem”*. **To nieprawda nawet w kodzie:**
1. Kasjer (`apps/pwa/src/pages/TerminalPage.tsx:326-380`) musi wpisać kwotę i **wybrać 1 kategorię na cały koszyk** (`Woda / Żywność / Leki` — co ma kliknąć kasjer, gdy klient kupuje wodę, chleb i paracetamol naraz?).
2. Senior musi odblokować telefon, wejść w moduł, kliknąć „Zapłać / Realizuj e‑Receptę” (`apps/pwa/src/pages/ClientPage.tsx:400-408`), wycelować trzęsącą się ręką w półmroku w ekran kasjera (często przyciemniony lub porysowany) i zeskanować gęsty kod QR #1 (przy najniższej korekcji błędów `errorCorrectionLevel: "L"`, `apps/pwa/src/components/QrDisplay.tsx`).
3. Następnie senior potwierdza kwotę (przy e-Recepcie wybiera radio buttonem właściwą receptę — `ClientPage.tsx:287-306`), klika „Zapłać” i wyświetla **gęstszy QR #2**.
4. Kasjer klika „Skanuj kod klienta”, odwraca telefon i skanuje ekran seniora (odblaski szkła, migotanie PWM ekranu OLED, brak autofokusa na tanich telefonach).
5. Senior klika „Gotowe” (`ClientPage.tsx:336`) — **nie dostając żadnego potwierdzenia z terminala**, że kod w ogóle się zeskanował!

Dodatkowo: istotna część seniorów 75–85+ (czyli główna grupa docelowa darmowych leków 65+!) w ogóle nie ma mObywatela, ma stary smartfon ze słabym aparatem albo telefon klawiszowy. W `docs/PROJECT_STATE.md:34` wyrzuciliście papierowy QR, a w zamian obiecujecie na slajdach chip NFC e-Dowodu (którego nie ma w kodzie i którego nie ma część starszych osób).

### 1.2. Problem adopcji B2B i „kury i jajka” z aktywacją przed blackoutem
Zobaczcie `apps/pwa/src/pages/TerminalPage.tsx:296-324` i `apps/pwa/src/pages/DashboardPage.tsx:524-529`:
- Każdy sklep i apteka **musi przed blackoutem** skontaktować się ze sztabem, dostać 8-znakowy kod aktywacyjny ważny 24 h (`apps/server/src/routes/merchants.ts:34`), aktywować **jeden konkretny telefon** online.
- **Kto w spokojny wtorek w maju przejdzie tę procedurę „na wypadek blackoutu”?** Mały spożywczak nie aktywuje telefonu, bo w 99,9% dni działają karty i BLIK. A gdy blackout już nastąpi — jest za późno (`TerminalPage.tsx:321`: *„Aktywacja po powrocie sieci”*).
- **Problem „kury i jajka” z katalogiem kluczy:** Sami przyznaliście w `DashboardPage.tsx:528`: *„Klienci pobierają listę aktywnych terminali razem z certyfikatem, więc aktywuj punkty przed wydawaniem certyfikatów”*. Jeśli sklep aktywuje terminal (albo wymieni rozbity telefon) **po** ostatniej synchronizacji klienta przed blackoutem, telefon klienta rzuci `MERCHANT_UNKNOWN` (`packages/core/src/handshake.ts:326-329`) i **odmówi płatności**.
- **Jeden sklep = jedna kasa:** W `apps/server/src/db/schema.ts:86-90` tabela `merchant_keys` ma `merchant_id INTEGER PRIMARY KEY`. Aktywacja drugiego telefonu w sklepie (np. druga kasa w aptece czy markecie) **unieważnia klucz pierwszego telefonu** (`merchants.ts:79-82,120`) i **odcina jego niezsynchronizowane paragony od rozliczenia**.

### 1.3. Bateria — „OLED Black” to częściowa iluzja
Chwalicie się trybem `#000000` dla oszczędzania baterii OLED. Tymczasem:
- Przy każdym kliencie telefon kasjera wyświetla **biały kwadrat (`light: "#ffffff"`, `QrDisplay.tsx`)** — na ekranie OLED biały kolor zużywa maksymalny prąd — a potem uruchamia kamerę i dekoder JS w 12 fps (`QrScanner.tsx`).
- W kolejce w sklepie (1 klient / 1,5 min przez 10 h = 400 skanów) telefon kasjera bez dużego powerbanku padnie po 2–3 godzinach.

### 1.4. Dlaczego nie gotówka, szwedzkie karty EMV offline albo zeszyt?
- **Szwedzki model EMV offline (od 1.07.2026):** Nie wymaga baterii ani smartfona u klienta (działa fizyczna karta z prawdziwym sprzętowym Secure Element, odporna na rollback!), obsługuje 80-latka bez mObywatela, a wiele przenośnych terminali POS w Polsce **już ma wbudowaną baterię na 8–12 h** (nie potrzebują agregatu 230 V, wbrew temu co sugeruje `PRESENTATION_STRUCTURE.md:13`).
- **Zeszyt + mDowód / Dowód Osobisty:** W małym sklepie osiedlowym działa przy 0% baterii obu stron, bez pre-aktywacji i bez 2-stronnego skanowania QR.
- **Gdzie faktycznie macie realną przewagę:**
  1. **Polskie e-Recepty offline (luka P1 / CeZ)** — karty EMV w ogóle tego nie rozwiązują, a papierowe oświadczenie pacjenta nie ma żadnej kontroli przed wykupem 10 opakowań darmowej insuliny/opioidów 65+.
  2. **Bony kryzysowe / racjonowanie gminne** (punkty wydawania wody/leków przez samorząd, PCK, OSP — tam nigdy nie będzie terminali Visa/Mastercard).
  3. **Nagły brak gotówki u młodych/miejskich użytkowników**, gdy bankomaty padły w 1. minutę.
  Ale sprzedawanie tego jako „zastępstwo płatności dla 80-letniego seniora w ciemnym spożywczaku” jest łatwe do zbicia przez jury.

---

## 2. Rozbieżności między obietnicami (pitch / docs / symulacja) a tym, co NAPRAWDĘ robi kod

### 2.1. ROZBIEŻNOŚĆ #1: „Wystarczy 1 sklep ze Starlinkiem, żeby sztab widział braki z całej dzielnicy”
- **Co obiecujecie na slajdach, w docs i w symulacji:** `PRESENTATION_STRUCTURE.md:23,28`, `SECURITY_AND_TRADEOFFS.md:76`, `PROJECT_STATE.md:17`, `simulation/sim.py:21,191,220-245` — symulator wysyła dedykowane 12-bajtowe rekordy braków `TELE_REC_B = 12`, skąd pochodzi wykres „93–100% sklepów widocznych po 5 h z 1 Starlinkiem”.
- **Co NAPRAWDĘ jest w protokole i kodzie:** `proto/mtarcza.proto:69-73` (`GossipBatch`) ma **tylko** `source_district`, `wallet_records` i `rx_records` — **ZERO pola na braki towarów i ZERO stanów innych sklepów**. `SyncUpload` wysyła wyłącznie paragony **tego jednego sklepu** oraz 1-skokowe `flows`. Wykres w `DashboardPage.tsx` agreguje wyłącznie `settled_transactions` ze sklepów, które **same** połączyły się z internetem.
- **Werdykt:** Jeśli w dzielnicy tylko 1 punkt ma Starlinka, obecny kod MVP pokaże sztabowi **wyłącznie sprzedaż tego jednego punktu** (plus napływających do niego kurierów z sąsiednich dzielnic), a nie braki ze 100% sklepów jak na wykresie ze slajdu 4. W narracji trzeba to uczciwie rozdzielić (symulacja modelu docelowego vs zakres MVP 24h).

### 2.2. ROZBIEŻNOŚĆ #2: Symulator (`sim.py`) bada inny wariant budżetu/topologii niż kod MVP (`@mtarcza/core`)
- **Budżet paczki Gossip:** Symulator używa **800 B** lub **4000 B** (`sim.py:61`), a kod MVP ma limit koperty `<= 400 B` (a po naprawie budżetu QR #2 `<= 650 B` wychodzący payload to ~205 B, czyli ~7 rekordów portfeli).
- **Rozmiar rekordu:** Symulacja zakłada **18 B** (`sim.py:19`), w Protobuf `WalletStateRecord` waży **~28 B**.
- **Limit przeskoków (`hop_count`):** `sim.py` nie ma limitu 4 hopów (`LOCAL_MAX_HOPS = 4` w `crdt.ts`).
- **Pamięć klienta i moment przekazania paczki:** W `sim.py` klient ma pełny CRDT i dostaje paczkę *po* własnej płatności; w kodzie klient to 1-slotowy listonosz (`carriedGossipB64Url`) i dostaje paczkę w QR #1 (*przed* własną płatnością).
- **Priorytety pakowania:** W `crdt.ts:339-349` duża liczba `rx_records` może zająć budżet przed `regularWallets` (głodzenie Portfela 1 w bardzo ruchliwej aptece).
- **Definicja „straty”:** `max(0, fraud_accepted - limit)` (`sim.py:505`) — pierwsze 300–1000 zł nie jest liczone jako strata, przez co przy limicie 1000 zł wychodzi „0 zł straty”.

### 2.3. ROZBIEŻNOŚĆ #3: Budżet QR 650 B w QR #2 i duplikat 67 B `signer_pubkey`
- **Problem wykryty w kodzie:** `PaymentReceipt` wysyła w zewnętrznym `SignedEnvelope` 65 B `signer_pubkey` (duplikat `wallet_cert.client_pubkey`), a `GossipBatch` o rozmiarze 400 B podbijał QR #2 do ~750 B (zwykły zakup) lub ~883 B (e-Recepta), przekraczając budżet `QR_FRAME_MAX_RAW_BYTES = 650 B`.
- **[NAPRAWIONE w MVP]:** Ograniczono budżet wychodzącego Gossipu w `merchantCreateRequest` do 205 B payloadu (~283 B koperty), dzięki czemu QR #2 zwykłego zakupu mieści się zawsze `<= 650 B`, oraz dodano twardy bezpiecznik w `clientProcessRequestAndSign`, który dla cięższych ramek z `prescription_cert` pomija `old_gossip`, jeśli suma przekroczyłaby 650 B.

### 2.4. ROZBIEŻNOŚĆ #4: „3,6 MB za całą Polskę” (nieaktualna matematyka ze slajdów)
- Slajd 3 (`PRESENTATION_STRUCTURE.md:19`) i `ARCHITECTURE_AND_PROTOCOL.md:64` podają **3,6 MB** (dla 36 B/sklep).
- W kodzie używane są **65 B nieskompresowane klucze raw P-256** (88 znaków Base64url + metadane JSON = ~200–250 B/sklep, czyli ~7 MB binarnie lub ~20–25 MB JSON dla 100 tys. punktów). `App.tsx` + `db.ts:216-222` przy każdym powrocie sieci nadpisuje całą tabelę zamiast syncu przyrostowego / ETag.

### 2.5. BŁĄD KSIĘGOWY W KODZIE: Fundusz gwarancyjny w `sync.ts`
- `qSettlements` (`apps/server/src/routes/sync.ts`) oznacza **oba** paragony konfliktu (A i B) jako `fund_guaranteed`, przez co łączne KPI na dashboardzie potrafi policzyć kwotę podwójnie (np. 2×80 zł = 160 zł zamiast 80 zł straty nadmiarowej), a także zalicza paragon A do `fund_guaranteed` nawet wtedy, gdy Sklep B skutecznie zablokował oszusta offline (`REJECTED_OFFLINE`). *(Uwaga: w MVP zachowano semantykę pod istniejące testy integracyjne `server.test.ts`; w produkcji do zmiany na księgowanie wyłącznie nadmiarowych transakcji powyżej salda / limitu).*

---

## 3. Krytyczne luki architektoniczne, kryptograficzne i operacyjne

1. **Brak uwierzytelniania na `/api/certificates/*` + Multi-cert na 1 urządzeniu (`routes/certificates.ts`):**
   - W MVP brak OAuth/mObywatel przed wydaniem certyfikatu; `peselHash` bez soli z 11 cyfr jest łatwy do odwrócenia offline.
   - Odnowienie certyfikatu na tym samym `device_pubkey_b64` tworzy nowy `wallet_id` i oznacza stary jako `revoked_at_sec = now`, ale **Centrala przy `/api/sync` nie blokuje paragonów z unieważnionego `wallet_id` ani nie sumuje wydatków per `pesel_hash`**. W produkcji odnowienie musi zachowywać ten sam `wallet_id` lub przenosić wykorzystane saldo.
2. **Zmowa sprzedawcy / skradziony terminal = drukarka pieniędzy + DoS dzielnicy:**
   - Jeśli nieuczciwy kasjer ze znajomym nabije 500 paragonów po 80 zł, fundusz wypłaca je w ślepo (brak reguły „zero wypłaty za self-fork / nadmiar powyżej 300 zł w jednym sklepie” oraz brak limitów wolumenu offline per NIP).
   - Flaga `FLAG_FORK_DETECTED` w `GossipBatch` nie niesie dowodu kryptograficznego (`CompactForkProof`), więc przejęty terminal może zablokować uczciwe portfele w promieniu 4 hopów (w produkcji do zastąpienia dwoma podpisami klienta).
3. **Manipulacja `cumulative_spent` przy rosnącym `tx_seq` (luka wykryta w `sync.ts`):**
   - **[NAPRAWIONE w MVP]:** `sync.ts` weryfikuje teraz dodatkowo `cumulativeSpentGrosze <= maxTotalGrosze`, `merchantTimestampSec < certValidUntilSec`, blokuje e-Recepty ze sklepów niebędących aptekami oraz wykrywa naruszenie monotoniczności `cumulative_spent_grosze` przy rosnącym `tx_seq` (`1→2→3→4` z zamrożoną sumą).
4. **Bug w `clientCancelPending` dla e-Recept + brak potwierdzenia ze sklepu:**
   - **[NAPRAWIONE w MVP]:** `clientCancelPending` przywraca teraz `dispensed: false` dla anulowanej e-Recepty (`PendingClientTx.prescriptionId`). Nadal pozostaje ryzyko UX, że klient ręcznie anuluje już zeskanowany kod (brak kanału zwrotnego z terminala do klienta).
5. **Utrata telefonu sklepu + niepodpisany katalog kluczy:**
   - Rejestr `terminal_settlement_log` i klucz prywatny terminala są tylko w IndexedDB jednego telefonu.
   - `GET /api/merchants/directory` to niepodpisany JSON (w produkcji powinien być podpisany przez CA lub zastąpiony 130-bajtowym certyfikatem terminala w QR #1).
6. **Zegar offline (Clock Skew):**
   - Rozjechany zegar telefonu kasjera psuje `valid_until_sec` i kolejność chronologiczną w `detected_forks`.
7. **RODO art. 9 (dane medyczne) i 8-bajtowy `tx_hash`:**
   - Pełny `PaymentReceipt` zawiera `PrescriptionCertificate` (z `drug_label`), który trafia do `settled_transactions.raw_envelope_b64url` i przy forku do `localStorage` przeglądarki Sztabu (w produkcji: osobny klucz/paragon dla recepty bez łączenia z kontem bankowym i bez wysyłania `PrescriptionCertificate` na dashboard).
   - 8-bajtowy `tx_hash` jako `PRIMARY KEY` w `settled_transactions` ma ~2,4% szansy kolizji urodzinowej przy 30 mln transakcji (w produkcji: pełny 32-bajtowy SHA-256).

---

## 4. Przeinżynierowanie vs brakujące fundamenty

- **Przeinżynierowane:** Globalny katalog kluczy wszystkich sklepów (20–25 MB JSON, problem kury i jajka, 1 telefon na sklep) zamiast małego certyfikatu sklepu podpisanego przez CA przesyłanego w QR #1; kodowanie Base64url zamiast Base45.
- **Brakujące fundamenty (poza naprawionymi w §3.3 i §3.4):** brak pola braków towarów w `GossipBatch` mimo narracji o Starlinku, brak reguły anty-zmowowej („zero wypłaty za self-fork”) i limitów wolumenu per sklep, brak backupu utargu terminala.

---

## 5. Top 5 „zabójczych” pytań od Jury (3-minutowe Q&A) + uczciwe odpowiedzi

1. **„Na slajdzie pokazujecie 1 Starlink → braki z 100% sklepów i paczkę 800 B. Co dokładnie przenosi wasz Gossip w kodzie i ile wpisów mieści QR?”**
   - *Odpowiedź:* „Rozdzieliliśmy model docelowy z symulatora (800 B–4 KB po BLE w natywnym mObywatelu z 12-bajtowym rekordem braków) od 24h prototypu PWA na statycznym QR (`<= 650 B` ramki). W działającym kodzie Gossip przenosi portfele, 8-bajtowe hashe e-Recept oraz 1-skokowe przepływy dzielnic, a zużycie kategorii pochodzi ze zsynchronizowanych paragonów. Dodanie `StoreShortageRecord` do `GossipBatch` to jedno pole w `mtarcza.proto`.”
2. **„Fundusz gwarancyjny wypłaca każdy paragon. Co powstrzymuje sklep przed zmową ze znajomym i nabiciem 500 paragonów po 80 zł?”**
   - *Odpowiedź:* „W produkcji gwarancja funduszu ma 3 twarde bezpieczniki po stronie Centrali: brak wypłaty przy *self-forku* (gdy ten sam sklep wyśle kolidujące paragony lub powyżej limitu portfela — dowód złamania CRDT), dynamiczny limit wolumenu offline per NIP powiązany z obrotem sklepu oraz odpowiedzialność prawna obu podpisujących stron (firma + konto bankowe).”
3. **„Skradziony terminal może bez dowodu oflagować pół dzielnicy jako FORK, a klient przed blackoutem może pobrać 10 certyfikatów po 300 zł. Jak się przed tym chronicie?”**
   - *Odpowiedź:* „W 24h MVP na małym QR `GossipBatch` jest podpisany kluczem terminala — fałszywa flaga zostawia dowód nadużycia tego konkretnego punktu. W produkcji nad BLE (4 KB+) flagę zastępujemy kryptograficznym `CompactForkProof` (2 sprzeczne podpisy klienta), a odnowienie certyfikatu przed wygaśnięciem zachowuje ten sam `wallet_id` bez mnożenia limitu 300 zł.”
4. **„Dlaczego mTarcza, a nie gotówka albo szwedzki model kart EMV offline?”**
   - *Odpowiedź:* „Nie zastępujemy gotówki — uzupełniamy 3 luki, których EMV i gotówka nie rozwiązują: (1) polskie darmowe e-Recepty 65+ przy awarii P1 (gdzie dziś apteka bierze kartkę papieru bez żadnej kontroli), (2) bony i racjonowanie w punktach kryzysowych bez POS-ów, (3) wymianę ostrzeżeń między punktami zamiast 7 dni ślepych wysp. 2-stronny QR to transport 24h demo w przeglądarce; w natywnym mObywatelu warstwę transportu podmieniamy na BLE/NFC (1 tap).”
5. **„Jak przekonacie 100 tys. sklepów do aktywacji telefonów przed blackoutem i 13,5 mln obywateli do 25 MB katalogu kluczy? Co gdy kasjer rozbije telefon?”**
   - *Odpowiedź:* „W produkcji nie robimy tego ręcznie ze sztabem: apteki wchodzą automatycznie przez rejestr P1/CeZ, sklepy przez KAS/agentów rozliczeniowych. Zamiast 25 MB katalogu terminal wysyła w QR #1 / BLE swój 130-bajtowy certyfikat podpisany przez CA (zero problemu kury i jajka i obsługa wielu kas), a paragony są lokalnie backupowane między kasami.”
