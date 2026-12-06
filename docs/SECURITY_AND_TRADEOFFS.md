# Bezpieczeństwo, Krytyka „Main Telefonu”, Realne Dane i Trade-offy

---

## 1. Krytyka pomysłu: „Wybór głównego telefonu (main) w mObywatelu”

**Wasz pomysł:** Przy instalacji (gdy jest internet) użytkownik wybiera, który telefon jest `main`, i tylko na nim działa portfel offline.

### 3 poważne luki tego pomysłu:
1. **Atak „Tryb samolotowy przed przełączeniem” (Luka krytyczna!):**
   - Oszust ustawia **Telefon A** jako `main` → Telefon A pobiera ważny certyfikat offline (np. na 30 dni).
   - Oszust włącza na Telefonie A **tryb samolotowy** (odłącza go od internetu).
   - Na **Telefonie B** klika *„Ustaw ten telefon jako nowy main”*.
   - Serwer myśli, że przełączył main na Telefon B i wydaje mu drugi certyfikat!
   - **Efekt:** Telefon A **nie wie**, że przestał być `main` — oszust ma teraz **dwa w pełni legalne telefony z dwoma osobnymi limitami**, a terminale offline nie mogą tego sprawdzić!
2. **Zgubiony lub rozbity telefon `main` tuż przed kryzysem:**
   - Jeśli zablokujesz zmianę `main` na sztywno (np. na 30 dni), uczciwy człowiek po zgubieniu telefonu zostaje odcięty od portfela.
3. **Telefon rodzinny / brak własnego smartfona u seniora:**
   - Czasem opiekun chce wydzielić mniejszy limit na telefon dziecka lub dziadka.

### Dwa LEPSZE rozwiązania zamiast samego przycisku „wybierz main”:

- **Rozwiązanie A — Twarda dzierżawa + zwrot certyfikatu (Lease + Online Revocation):**
  - Certyfikat offline jest ważny krótko, np. **7 dni** (i automatycznie odnawia się w tle, gdy jest sieć).
  - Nie możesz przełączyć `main` na Telefon B, **dopóki**:
    1. Telefon A nie połączy się z serwerem i nie odeśle podpisanego potwierdzenia skasowania swojego klucza (*online handover*), **ALBO**
    2. Nie minie pełne **7 dni** do wygaśnięcia certyfikatu Telefonu A (cooldown).
  - *Efekt:* Atak z trybem samolotowym jest **w 100% zablokowany**!

- **Rozwiązanie B (Jeszcze czystsze!) — Dzielona pula rezerwowa (Pre-Funded Sub-Wallets):**
  - Zamiast pilnować „ile telefonów ma użytkownik”, pilnujesz **jednego limitu na PESEL (np. 300 zł)**.
  - Użytkownik sam decyduje online: *300 zł na 1 telefon* ALBO *200 zł na mój telefon + 100 zł na zapasowy/dla dziecka* (środki są z góry zarezerwowane na koncie lub w limicie).
  - *Efekt:* Atak z 2 telefonami **przestaje istnieć**, bo suma z obu telefonów i tak nigdy nie przekracza 300 zł!

---

## 2. Jakie jest REALNE prawdopodobieństwo pesymistycznego scenariusza? (Prawdziwe dane i badania)

Zamiast zgadywać, odwołajcie się przed jury do **3 twardych źródeł badań i danych**:

### A. Dane finansowe o oszustwach płatniczych (EBC / EBA / BIS)
- Według wspólnego raportu **EBC i EBA (European Banking Authority)** ogólny poziom oszustw płatniczych w Europie (EOG) wynosi zaledwie **0,002% wartości transakcji** (4,2 mld EUR w skali całej Europy).
- **Bank Rozrachunków Międzynarodowych (BIS)** i **EBC** (prace nad Digital Euro Offline) wskazują, że brak autoryzacji online zwiększa ryzyko oszustw, ale **da się je utrzymać pod kontrolą przez 3 mechanizmy**: niskie limity (caps), zabezpieczenia sprzętowe (Secure Element) i rozliczenie ex-post z pełną odpowiedzialnością prawną.
- **Szwecja (Sveriges Riksbank, porozumienie od 1.07.2026):** Szwedzkie banki i Visa/Mastercard **policzyły to ryzyko** i uznały, że dopuszczenie płatności offline aż do **7 dni** na żywność/leki/paliwo jest **akceptowalne ekonomicznie**, mimo że szwedzkie terminale EMV w ogóle NIE mają naszego Gossipu!

### B. Socjologia katastrof — czy w blackoucie ludzie masowo kradną? (Badania empiryczne)
- **Mit grabieży** pochodzi głównie z jednego historycznego wyjątku: **Nowy Jork 1977** (głęboki kryzys gospodarczy, bankructwo miasta, >3000 aresztowań).
- Badania socjologii katastrof (**Disaster Research Center — Enrico Quarantelli**) oraz dane z wielkich nowoczesnych blackoutów pokazują **odwrotny obraz**:
  - **Nowy Jork 2003 (55 mln ludzi bez prądu):** brak skoku przestępczości i grabieży; dominowała wzajemna pomoc, dzielenie się wodą/jedzeniem i lokalna współpraca.
  - **Hiszpania i Portugalia (28.04.2025, >50 mln ludzi bez prądu):** brak masowych zamieszek i rabunków; dominowała samoorganizacja i zwykłe zakupy podstawowych towarów.
- **Co to oznacza dla naszego Gossipu?** Założenie, że **95–99% ludzi podczas blackoutu zachowuje się uczciwie** (więc nie modyfikuje apki i nie usuwa paczek Gossip), jest **potwierdzone empirycznie**, a nie wzięte z sufitu!

### C. Symulacje sieci DTN w miastach (ONE Simulator / MIT Reality Mining / Pocket Switched Networks)
Badania naukowe nad sieciami bez infrastruktury przenoszonymi przez pieszych i pasażerów w miastach (DTN / Epidemic Gossip) potwierdzają:
1. **Wysoka skuteczność w dzień:** Epidemic/Gossip routing osiąga najwyższy wskaźnik dostarczalności (**Delivery Ratio**) i najniższe opóźnienie spośród protokołów offline.
2. **Kluczowa rola „kurierów międzydzielnicowych”:** Symulacje pokazują, że niewielki odsetek ludzi przemieszczających się na większe odległości (np. wracający pieszo/rowerem z pracy do domu) drastycznie przyspiesza roznoszenie danych między dzielnicami.
3. **Dwa realne ograniczenia z symulacji (które bezpośrednio zaadresowaliśmy!):**
   - *Buffer overflow:* nieograniczone kopiowanie wszystkiego zapycha bufory → stąd nasz **CRDT Compaction + kolejka priorytetowa + TTL**.
   - *Contact window bottleneck:* krótki czas kontaktu ogranicza objętość transferu → stąd **Protobuf (16 B/wpis)** i docelowo **BLE/Wi-Fi Direct** zamiast samego QR.

### D. Atak „na słupa” (Money Mule / Osoba niewypłacalna) i rola banków
- **Krytyczna luka czystego mObywatela:** mObywatel **nie jest sam w sobie powiązany z kontem bankowym**. Ma go każdy obywatel z PESEL-em — także osoba bezdomna lub niewypłacalna. Gdyby limit (np. 300–500 zł) dostawał każdy „na samo słowo” bez weryfikacji bankowej, przestępca mógłby zwerbować słupów (jak w raportach *Europol / EBF* o *money mules*), wykorzystać ich telefony i zniknąć bez ściągalności długu.
- **Rozwiązanie (model 2-poziomowy):**
  1. **Portfel bankowy (powiązany przez mojeID / bank):** Limit (np. 300–500 zł) jest **z góry zabezpieczony środkami na prawdziwym koncie** (albo zdolnością bankową). Słup bez pieniędzy nie dostanie tej puli.
  2. **Awaryjny bon podstawowy (dla osób bez konta):** Bardzo niski, celowy limit (np. 50–80 zł, wyłącznie podstawowa woda/chleb/leki z recepty) — nieopłacalny dla zorganizowanych oszustów.

### E. Równowaga (Equilibrium) uczciwych vs oszustów i przypadek „1 klienta”
- **Przypadek „przychodzi tylko 1 klient”:** Jeśli ruch w sklepie jest mały (np. 1–10 klientów), paczka QR (30–50 wpisów) mieści **100% danych sklepu** — nic nie jest ucinane! Paczka zapełnia się dopiero przy dużym ruchu, kiedy do sklepu wchodzi wielu klientów i każdy zabiera kolejną porcję (najpierw krytyczne alerty FORK + losową próbkę).
- **Czy duża liczba oszustów sama rozniesie dane?** **NIE.** Oszust ze zmodyfikowaną apką może wyrzucić paczkę Gossip. Więcej oszustów osłabia sieć. Nasze bezpieczeństwo opiera się na **udokumentowanym fakcie empirycznym** (NYC 2003, Hiszpania 2025, EBC 0,002% fraudu), że złośliwych graczy jest znikomy ułamek, a uczciwych klientów w kolejkach — zdecydowana większość.

### F. Czy synchronizacja w ogóle ma sens, skoro oszustów jest mało? (Jawny Trade-off!)

To kluczowe pytanie architektoniczne. Oto **uczciwe porównanie** (`NO_SYNC` vs `VERTEX_ONLY Gossip`):
- **Problem:** Oszustów jest mało (<1%), ale w systemie offline **bez żadnej synchronizacji (`NO_SYNC`)** pojedynczy oszust ma **nieograniczony potencjał straty (Fat-Tail Risk)** — może zrobić nie 1, ale 15–30 transakcji albo wykupić darmowe leki z 10 aptek. Banki i państwo boją się nie średniej straty, lecz niekontrolowanego ryzyka ogonowego.
- **Druga, często pomijana wartość synchronizacji (niezależna od oszustów!):**
  1. **Telemetria dla sztabu przez „pierwszy podłączony punkt”:** Jeśli w dzielnicy 1 apteka ma Starlinka albo 1 telefon złapie na 10 s sieć 2G, to dzięki Gossipowi sztab dostaje **obraz braków z całej dzielnicy**, nie tylko z tego jednego sklepu!
  2. **Ochrona deficytowych leków (e-Recepty) i racjonowania:** W kryzysie strata 500 zł to mały problem — ale wykupienie 10 opakowań deficytowej insuliny przez jednego spekulanta zagraża życiu innych pacjentów!
- **Trade-off (dlaczego robimy `VERTEX_ONLY`, a NIE `STREET_BLE`):**
  - **Odrzucamy losowe mijanki BLE na ulicy (`STREET_BLE`):** Ciągłe skanowanie BLE zjada **30–80 mA (~10–15% baterii w 10h)**, iOS je blokuje w tle, a krótkie mijanie (1–2 s) urywa paczki.
  - **Wybieramy wymianę tylko w wierzchołkach (`VERTEX_ONLY`, model *Throwbox* — Zhao et al. 2006):** 0% zużycia baterii w tle, gwarantowany czas kontaktu przy kasie, brak problemów z iOS — a twarde porównanie obu modeli pokaże nasza symulacja ([SIMULATION_SPEC.md](./SIMULATION_SPEC.md)).

### G. Case e-Recept: Klonowanie recept, dane wrażliwe i model „Dwóch Portfeli”

- **Krytyka pomysłu „nie synchronizujmy recept, synchronizujmy tylko pieniądze, bo za leki trzeba zapłacić”:**
  - *Zaleta:* Prostsze + i tak nie gorsze niż obecne prawo polskie (gdzie przy awarii P1 pacjent podpisuje papierowe oświadczenie pod rygorem karnym).
  - *Poważna luka:* W Polsce wiele krytycznych leków (insulina, leki kardiologiczne, silne leki przeciwbólowe / psychotropowe, lista **65+ i dzieci 18-**) ma **100% refundację (cena 0 zł!)** albo ryczałt **3,20 zł**. Sam limit pieniędzy (300 zł) **w ogóle nie zatrzyma** oszusta przed wykupieniem 10 opakowań darmowej insuliny lub opioidów na sklonowaną receptę!
- **Jak obejść problem danych wrażliwych (RODO / tajemnica medyczna) przy synchronizacji recept?**
  - W paczce Gossip **NIE przesyłamy nazwy leku, dawki, PESEL-u ani imienia!**
  - Wysyłamy wyłącznie **8-bajtowy jednokierunkowy ślepy hash (*nullifier*): `SHA256(prescription_id + salt)[0..8]`** + 1 bit `DISPENSED`.
  - **Efekt prywatności:** Dla każdego sklepu spożywczego, przechodnia i innej apteki to tylko 8 losowych bajtów — nikt nie wie, jaki to lek ani czyj.
  - **Efekt bezpieczeństwa:** Jeśli oszust pokaże sklonowaną e-Receptę w Aptece B, apteka liczy hash jej ID, trafia w ten sam 8-bajtowy wpis na liście `DISPENSED` i **natychmiast blokuje wydanie leku!**
- **Architektura „Dwa Portfele” na jednym protokole:**
  1. **Portfel 1 (Pieniądze):** powiązany z bankiem (`wallet_hash[8B]`, `max_seq`, `spent`).
  2. **Portfel 2 (Recepty / Przydziały):** zbiór zużytych 8-bajtowych ślepych hashy (`rx_hash[8B]`, `DISPENSED`). Koszt rozmiaru jest minimalny (~9 B na zrealizowaną receptę!), a zamyka lukę darmowych leków bez ujawniania jakichkolwiek danych medycznych.

### H. Konsekwencje paniki i kolejek podczas blackoutu (Hiszpania 2025 + badania retail)
- **Co działa na naszą korzyść:**
  1. **Naturalny hamulec na oszusta:** Długie kolejki przy otwartych punktach i korki bez świateł fizycznie uniemożliwiają objechanie 50 sklepów w dzień.
  2. **Maksymalna prędkość Gossipu:** Tłum uczciwych ludzi krążących między sklepami i aptekami błyskawicznie roznosi ostrzeżenia.
  3. **Czas pakowania = darmowe okno transferu (BLE):** Przy ręcznym liczeniu zakupów klient i tak stoi przy kasie ~15–30 s; Bluetooth (BLE) zsynchronizuje dane w tle bez wydłużania kolejki.
- **Ryzyka kolejek, o których trzeba pamiętać:**
  1. **Bateria kasjera:** Ciągłe świecenie ekranu i skanowanie QR w długiej kolejce szybko rozładowuje telefon sprzedawcy (konieczny tryb **OLED Black** i powerbank).
  2. **Zbyt długie zatrzymywanie przy kasie (np. +30 s na QR):** Pogarsza frustrację w kolejce i zjada baterię — dlatego przy QR trzymamy krótki skan (2–3 s), a większe paczki zostawiamy dla BLE/Wi-Fi Direct w produkcji.
  3. **Wykupywanie zapasów (panic buying):** Płynne płatności bez limitów mogłyby przyspieszyć wyczyszczenie półek — nasze **limity kwotowe/ilościowe** działają tu jako bezpiecznik.

### G. Oszacowanie szansy na pesymistyczny scenariusz (podsumowanie)
- **Scenariusz „99% ludzi okrada sklepy”:** skrajnie mało prawdopodobny (przeczy mu socjologia NYC 2003 i Hiszpanii 2025 oraz powiązanie z PESEL-em w mObywatelu — oszust podpisuje na siebie wyrok za kilka butelek wody).
- **Scenariusz „kilku złośliwych graczy / zorganizowana mała grupa obskakuje sklepy”:** **REALNY (prawdopodobny)** — szczególnie w pierwszych 20 minutach, w nocy (mały ruch) lub przy szybkich skokach między dzielnicami.
- **Wniosek:** Nie wyeliminujemy go do 0,00%, ale **Gossip + limit 80 zł/tx + odpowiedzialność pod PESEL-em** ścina potencjalne straty do bezpiecznego marginesu (rzędu ułamka procenta obrotu kryzysowego).

---

## 3. Tabela Trade-offów (Świadome kompromisy)

| Trade-off | Co zyskujemy | Co poświęcamy | Skala kompromisu |
| --- | --- | --- | --- |
| **Brak sztywnej strefy (`zone_id`)** | System działa, gdy blackout złapie Cię w delegacji / innym mieście | Oszust autem może skakać między dzielnicami | Średni — łagodzony przez niski limit/tx i PESEL |
| **1-klikowy UX dla seniora** | 80-latek obsłuży płatność w stresie bez instrukcji | Brak ręcznych kodów potwierdzających po stronie klienta | Niski — bezpieczeństwo przeniesione do kryptografii |
| **QR w MVP zamiast BLE** | Działa w przeglądarce na każdym telefonie bez instalacji | Mała paczka (~40 wpisów) = wolniejszy Gossip dla starych wpisów | Wysoki w MVP, **znika** w natywnej apce z BLE/Wi-Fi Direct |
| **Gwarancja rozliczenia dla sklepów (Floor Limit)** | Sklepy i apteki nie boją się otwierać w blackoucie | Państwo/bank bierze na siebie drobny % straty od niewypłacalnych oszustów | Niski (~0,5–1% obrotu w 1-dniowym kryzysie) |
| **Pseudonim `wallet_id` w Gossipie** | Zgodność z RODO (sklepy nie znają PESEL-u klientów) | Centrala musi zmapować oszusta dopiero po powrocie sieci | Niski — brak realnego minusa w trakcie kryzysu |

---

## 4. Zabezpieczenia wdrożone w MVP i znane ograniczenia

Stan kodu na 6.12.2026. Każdy punkt jest sprawdzony w implementacji, nie tylko zaplanowany.

### Wdrożone

| Zagrożenie | Zabezpieczenie | Gdzie |
| --- | --- | --- |
| Podrobiony paragon lub zmiana 1 bajtu | Podpis ECDSA P-256 na surowych bajtach koperty, domena `MTARCZA_V1:`, kotwica CA wbudowana w aplikację | `packages/core` (handshake, envelope) |
| Podwójne wydanie (Rollback, dwa telefony) | Łańcuch `tx_seq` + `prev_tx_hash`, Gossip z flagą FORK, w Centrali para dowodowa paragonów i konto do windykacji | `packages/core`, `apps/server/src/routes/sync.ts` |
| „Sprytny oszust” podbijający `tx_seq` przy zamrożonej sumie wydatków | Centrala sprawdza monotoniczność `cumulative_spent_grosze` względem sąsiednich `tx_seq` | `apps/server/src/routes/sync.ts` |
| Klon darmowej e-Recepty | 8-bajtowy nullifier `SHA256(id‖salt)[0..8]` w CRDT, `RX_ALREADY_DISPENSED` offline, klony raportowane w Centrali | `packages/core`, Panel Sztabu |
| e-Recepta realizowana w sklepie | Kategoria `PRESCRIPTION` przyjmowana tylko od punktów typu apteka (klient i terminal) | `packages/core/src/handshake.ts` |
| Drugi telefon z tym samym PESEL-em | 7-dniowa dzierżawa jednego urządzenia, `409 Conflict` przy próbie wydania drugiego certyfikatu | `apps/server/src/routes/certificates.ts` |
| Fałszywy terminal | Terminal działa dopiero po aktywacji jednorazowym kodem ze sztabu (24 h, blokada po 5 błędnych próbach); klucz prywatny powstaje na telefonie jako `CryptoKey` z `extractable: false`; bundel PWA jest sprawdzany pod kątem kluczy prywatnych przy każdym buildzie | `apps/server/src/routes/merchants.ts`, `apps/pwa/scripts/check-no-private-keys.mjs` |
| Podgląd danych sztabu | `/api/dashboard/*` i `/api/admin/*` wymagają tokenu sztabu (porównanie skrótów w stałym czasie); serwer produkcyjny nie wystartuje bez ustawionego tokenu | `apps/server/src/auth.ts` |
| Pomyłka ról w kryzysie | Klient, kasjer i sztab widzą tylko swój ekran; narzędzia ataku tylko w trybie prezentera | `apps/pwa/src/lib/roles.ts` |
| Wyciek danych medycznych i PESEL-u | W Gossipie tylko skróty: `wallet_id_short`, nullifier recepty; nazwa leku tylko w certyfikacie klienta i paragonie apteki; testy audytują bajty QR | `tests/spec/protocol-conformance.test.ts` |

### Znane ograniczenia (do domknięcia po hackathonie)

| Ograniczenie | Skutek | Poprawka |
| --- | --- | --- |
| Certyfikat e-Recepty nie zawiera `wallet_id` | Kopię certyfikatu recepty da się dołączyć do paragonu z innego portfela (klon i tak wykrywa nullifier — jedna realizacja na receptę) | Dodać `wallet_id` do `PrescriptionCertificate`, terminal porównuje z portfelem płacącym |
| `POST /api/certificates/revoke` bez podpisu urządzenia | Kto zna `peselHash` i `walletId`, może unieważnić czyjś certyfikat | Żądanie podpisane kluczem portfela |
| Ważność e-Recepty liczona od pobrania certyfikatu | Ponowne pobranie certyfikatu przedłuża ważność recepty o 30 dni | Liczyć od daty wystawienia recepty |
| Brak limitu zapytań na adres IP | Wydawanie certyfikatów i próby aktywacji ograniczone tylko per kod (5 prób) | Rate limiting w Fastify |
| Ostatni obraz sytuacji sztabu w `localStorage` | Konta do windykacji zostają w przeglądarce, jeśli ktoś zamknie ją bez „Wyloguj” (token jest w `sessionStorage`) | Trzymać obraz w `sessionStorage` lub szyfrować |
| Demonstracyjny klucz CA w repozytorium | Każdy może podpisać certyfikat ważny dla tej instancji | Klucz CA w HSM Centrali, rotacja kotwic w aktualizacji aplikacji |
| Tryb prezentera `?demo=1` dostępny dla każdego | Zwykły użytkownik może włączyć narzędzia Snapshot/Rollback (to tylko symulacja ataku na własnym portfelu) | Włączać wyłącznie po zalogowaniu sztabu na urządzeniu |
| Rollback offline w dwóch aptekach bez kuriera Gossipu | Lek może zostać wydany dwa razy, zanim wiadomość dotrze; wykrycie i windykacja po synchronizacji | Ograniczenie świadome: limit kwot, PESEL, odpowiedzialność ex-post (sekcja 2) |
