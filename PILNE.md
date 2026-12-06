# PILNE: łatwe sposoby wyłudzenia pieniędzy (do naprawy)

Oba problemy wynikają z lektury kodu, ataków nie uruchamiano.

---

## Problem 4: portfel na cudzy PESEL

### Na czym polega

`POST /api/certificates/issue` (`apps/server/src/routes/certificates.ts`) wydaje 7-dniowy certyfikat portfela
każdemu, kto poda `peselHash` i klucz publiczny swojego telefonu. Nie ma żadnego uwierzytelnienia osoby.

`peselHash` to zwykłe `SHA-256(PESEL)` bez soli i bez tajnego klucza. PESEL nie jest tajny: często wycieka,
a nawet bez wycieku da się przeliczyć wszystkie numery (data urodzenia i kilka cyfr, czyli kilkaset milionów
kombinacji, minuty na zwykłym komputerze). Endpoint zdradza też, czy PESEL istnieje w bazie
(`404 CITIZEN_UNKNOWN` wobec `200` lub `409`).

### Scenariusz ataku

1. Oszust zna PESEL ofiary (wyciek, dokument, przeliczenie skrótów).
2. Przed blackoutem pobiera certyfikat na ofiarę na swój telefon.
3. W czasie blackoutu wydaje offline 300 zł (Tier 1) w sklepach.
4. Po powrocie sieci fundusz gwarancyjny płaci sklepom. Przy podwójnym wydaniu windykacja trafia na konto
   bankowe **ofiary** przypisane do PESEL.

### Skutki uboczne

- **Blokada ofiary:** dopóki certyfikat oszusta jest aktywny, prawdziwy właściciel dostaje
  `409 ACTIVE_LEASE_CONFLICT`. Po wprowadzeniu limitu zmian telefonu oszust może też zużyć ofierze jej jedyną
  zmianę telefonu (`429 HANDOVER_LIMIT_EXCEEDED`) i zablokować ją na tydzień.
- **Zwrot cudzego certyfikatu:** `POST /api/certificates/revoke` też nie wymaga uwierzytelnienia
  (wystarczą `peselHash` i `walletId`).
- **Brak limitu zapytań:** nie ma rate limitu na IP, więc odpytywanie dowolnej liczby PESEL-i jest tanie.

### Jak naprawić

1. **Uwierzytelnienie przy wydaniu certyfikatu** (najważniejsze). Docelowo: logowanie mObywatela (profil
   zaufany, e-dowód), a w MVP choćby symulowany login z jednorazowym tokenem sesji. Certyfikat wydawany tylko
   dla PESEL-u zalogowanej osoby; klient nie podaje `peselHash` sam.
2. **`peselHash` jako HMAC z tajnym kluczem Centrali** zamiast gołego SHA-256, żeby nie dało się przeliczyć
   skrótów.
3. **Zwrot certyfikatu podpisany kluczem urządzenia** (albo w ramach zalogowanej sesji).
4. **Rate limit** (`@fastify/rate-limit`) na `/api/certificates/*` i jednakowa odpowiedź dla nieznanego PESEL.

---

## Problem 5: oszustwo po stronie sklepu

Wymaga zmodyfikowanego terminala (zmiana kodu PWA lub danych w IndexedDB), więc jest trudniejsze niż
problemy po stronie klienta, ale terminal jest w rękach sprzedawcy i nic go przed tym nie chroni.

### 5a. Wypłata za transakcje, które terminal odrzucił

**Na czym polega.** Gdy terminal offline wykryje podwójne wydanie (`FORK_DETECTED`) albo klon e-Recepty
(`RX_ALREADY_DISPENSED`), odmawia transakcji, ale paragon podpisany przez klienta zostaje w jego logu.
Przy synchronizacji terminal **sam** oznacza takie paragony w `SyncUpload.rejected_tx_hashes`, a Centrala
płaci za wszystko, czego tam nie ma (`apps/server/src/routes/sync.ts`, status `SETTLED` lub
`REJECTED_OFFLINE`).

**Scenariusz.** Nieuczciwy sklep usuwa paragon z listy odrzuconych. Towaru nie wydał, a fundusz gwarancyjny
płaci mu za paragon z forka, bo polityka zakłada, że sklep przyjął go w dobrej wierze.

**Jak naprawić.**
- Paragon odrzucony offline zawiera dowód odrzucenia, którego nie da się ukryć: np. terminal podpisuje decyzję
  odrzucenia, a klient przenosi ją w gossipie do innych sklepów i do Centrali.
- Centrala nie wypłaca automatycznie paragonów będących częścią forka, gdy ten sam terminal miał już wcześniej
  dostęp do dowodu podwójnego wydania (gossip z wcześniejszym `tx_seq`). Taka wypłata idzie do ręcznej
  weryfikacji sztabu.
- Alert w panelu sztabu: sklep, który często zgłasza do wypłaty paragony z forków, jest podejrzany.

### 5b. Paragony z wygasłych certyfikatów

**Na czym polega.** `/api/sync` wywołuje `openPaymentReceipt(env, ctx.trust)` **bez `nowSec`**, więc Centrala
nie sprawdza ważności certyfikatu portfela względem własnego zegara. Jedyna kontrola porównuje
`merchant_timestamp_sec` z `valid_until_sec`, a znacznik czasu ustawia terminal. Dla
`merchant_timestamp_sec = 0` warunek jest pomijany całkowicie.

**Scenariusz.** Sklep w zmowie z klientem, który ma stary, wygasły certyfikat i klucz urządzenia, tworzy
paragony ze znacznikiem 0 lub cofniętym zegarem długo po wygaśnięciu certyfikatu i dostaje za nie wypłatę.
Ten sam mechanizm pozwala rozliczać paragony z portfeli unieważnionych.

**Jak naprawić.**
- Odrzucać paragony z `merchant_timestamp_sec = 0`.
- Odrzucać paragony ze znacznikiem czasu wcześniejszym niż wydanie certyfikatu
  (`valid_until_sec - DEFAULT_LEASE_SECONDS`) albo późniejszym niż chwila synchronizacji.
- Odrzucać paragony z portfeli, których `wallet_id` nie ma w `active_leases` (chroni też przed portfelami
  podpisanymi wyciekłym kluczem CA).
- Alert, gdy znacznik czasu paragonu znacznie odbiega od czasu synchronizacji paczki.

---

## Priorytet

| Problem | Trudność ataku | Kto traci | Nakład naprawy |
|---|---|---|---|
| 4. Portfel na cudzy PESEL | niska (wystarczy PESEL) | ofiara (windykacja), fundusz | średni (logowanie) + mały (HMAC, rate limit) |
| 5a. Wypłata za odrzucone | średnia (zmodyfikowany terminal) | fundusz | średni |
| 5b. Wygasłe certyfikaty | średnia (zmowa sklep + klient) | fundusz | mały (kilka warunków w `/api/sync`) |

Najszybszy zysk: 5b (kilka warunków w `/api/sync`) oraz rate limit i HMAC z problemu 4.
