# Architektura, Kanały Transmisji (QR vs BLE) i Zarządzanie Pamięcią

---

## 1. Dlaczego mówiliśmy o QR i „ograniczonym pakiecie” — proste wyjaśnienie

### Skąd wziął się QR?
- Na 24-godzinnym hackathonie najłatwiej zbudować aplikację webową (PWA), która działa od razu na dowolnym telefonie (Android i iPhone).
- Przeglądarka na iPhonie **nie pozwala** na swobodne użycie Bluetooth (BLE) ani Wi-Fi Direct między dwoma telefonami.
- Dlatego na hackathonie naturalnym kanałem jest **kod QR** (kamera + ekran działają wszędzie).

### Skąd wziął się „ograniczony pakiet danych”?
Z **dwóch niezależnych powodów**:
1. **Limit samego kodu QR (wąskie gardło fizyczne):**
   - Jeden zwykły kod QR, który telefon szybko zeskanuje w ciemnym sklepie podczas blackoutu, mieści bezpiecznie tylko **~600–1000 bajtów** (~30–50 krótkich wpisów).
   - Gdybyśmy chcieli wrzucić tam 10 000 transakcji z całego miasta, kod QR zamieniłby się w nieczytelną, czarną kratkę.
2. **Limit czasu przy kasie (nawet bez QR!):**
   - Nawet przy szybszym połączeniu (np. Bluetooth) klient stoi przy kasie **2–5 sekund**, a w sklepie jest kolejka. Nie możesz przez 2 minuty pobierać 50 MB danych z całego kraju na każdy telefon.

---

## 2. Czy „reszta danych się gubi”? (Kluczowe wyjaśnienie!)

**NIE! Żadna transakcja nie ginie z systemu.**

Trzeba rozdzielić **dwie różne rzeczy**:
1. **Rejestr rozliczeniowy terminala (100% kompletny):**
   - Sklep A zapisuje u siebie **wszystkie 100%** swoich transakcji. Nic z nich nie wyrzuca. Gdy wróci internet, 100% trafia do banku/centrali i sklep dostaje pieniądze za wszystko.
2. **Paczka ostrzegawcza (Gossip) przekazywana telefonowi klienta:**
   - Ta paczka służy **tylko** do ostrzegania sąsiednich sklepów przed oszustem, zanim wróci internet.
   - Jeśli paczka QR ma limit np. 40 wpisów, to reszta wpisów **nie znika ze sklepu** — po prostu **nie leci w tym jednym skanie** (leci w kolejnych skanach z innymi klientami albo w ogóle nie musi lecieć na drugi koniec miasta).

**Co jest tym trade-offem przy małym QR?**
- Jeśli limit paczki to 40 wpisów, a w sklepie przez godzinę było 100 osób, to pojedynczy klient przeniesie tylko **40 najważniejszych wpisów** (najpierw wykrytych oszustów, potem największe i najświeższe wydatki, na końcu losową próbkę).
- **Koszt trade-offu:** Starsze i drobne transakcje (np. zakup wody za 5 zł sprzed 2 godzin) docierają do sąsiednich sklepów wolniej albo wcale — co dla bezpieczeństwa prawie nic nie kosztuje, bo oszust nie okradnie miasta na 5 zł.

---

## 3. Czy da się lepiej niż zwykły QR? (Porównanie kanałów)

**TAK.** Kod QR jest dobry do **prototypu w przeglądarce**, ale w prawdziwym systemie (moduł w natywnym **mObywatelu**) są dużo lepsze kanały:

| Kanał transmisji | Pojemność w 2 sekundy | Ile stanów portfeli prześle | Zużycie baterii | Czy działa w przeglądarce (hackathon)? |
| --- | --- | --- | --- | --- |
| **Statyczny QR** | ~0,8–1 KB | ~30–50 osób | Średnie (ekran + kamera) | **Tak (100% urządzeń)** |
| **Animowany QR** (seria klatek, np. 3 kl./s) | ~5–15 KB | ~250–700 osób | Wyższe (dłużej świeci kamera) | **Tak (100% urządzeń)** |
| **NFC / Bluetooth Low Energy (BLE)** | ~50–300 KB | ~3 000 – 15 000 osób | **Bardzo niskie!** | Nie na iOS w PWA (tylko natywna apka) |
| **Wi-Fi Direct / Lokalny Hotspot** | ~2–10 MB | **Całe miasto (100 000+ osób)** | Średnie | Tylko natywna apka |

### Jak ominąć wąskie gardło bez ucinania danych (w produkcji z BLE / Wi-Fi Direct)?
Zamiast wysyłać „tylko 40 najnowszych” albo „wszystko od zera”, stosuje się **synchronizację różnicową (Set Reconciliation)**:
1. Telefon i Terminal wymieniają najpierw malutkie podsumowanie tego, co już mają (np. **filtr Blooma** albo **drzewo hashy / prefiksy** — kilkadziesiąt bajtów).
2. Terminal widzi: *„Aha, ten telefon ma już 95% moich danych z ostatniej godziny, brakuje mu tylko 12 nowych wpisów”*.
3. Wysyła **wyłącznie te 12 brakujących wpisów**!
Efekt: **nic się nie ucina, nic nie dubluje, a transfer jest minimalny.**

---

## 4. Pamięć na urządzeniach — czy alokować pamięć na zapas?

**Nie trzeba rezerwować dużych ilości pamięci przy instalacji.**
- 1 skompresowany wpis stanu portfela = **~16–20 bajtów**.
- Cała Warszawa (2 mln ludzi) = **~32–40 MB**.
- Cała Polska (~100 tys. pre-loaded kluczy publicznych terminali × 36 B) = **~3,6 MB**.
- **Wystarczy prosty bezpiecznik:** twardy limit lokalnej bazy na np. **30 MB** (gdy zapełni się w ekstremalnym ataku, usuwa najstarsze niekrytyczne wpisy — mechanizm LRU/Ring Buffer).

---

## 5. Protobuf i wzorzec koperty (Envelope Pattern)

Protobuf nie gwarantuje takich samych bajtów po ponownym zakodowaniu obiektu. Dlatego podpisujemy **surowe bajty `payload`** przed parsowaniem:

```protobuf
syntax = "proto3";

message SignedEnvelope {
  uint32 signer_id = 1;    // 4 B — ID terminala (lookup w pre-loaded bazie kluczy)
  bytes payload = 2;       // Dokładne surowe bajty, które podpisano
  bytes signature = 3;     // 64 B (Ed25519 / ECDSA P-256)
}

message WalletStateRecord {
  bytes wallet_id_short = 1; // 8 B — anonimowy skrót portfela (RODO-safe)
  uint32 max_tx_seq = 2;     // Najwyższy widziany numer transakcji
  uint32 total_spent = 3;    // Suma wydatków w groszach
  uint32 flags = 4;          // Bit 0: FORK (oszustwo), Bit 1: LIMIT_REACHED
  uint32 hop_count = 5;      // Liczba przeskoków (TTL)
  bytes last_tx_hash = 6;    // 4-8 B skrótu ostatniej tx (do wykrycia forka)
}

message RxNullifierRecord {
  bytes rx_hash_short = 1;   // 8 B — ślepy hash SHA256(prescription_id + salt)[0..8] (ZERO danych medycznych!)
  uint32 hop_count = 2;      // Liczba przeskoków (TTL)
}

message GossipBatch {
  uint32 epoch_minute = 1;
  repeated WalletStateRecord wallet_records = 2; // Portfel 1: Pieniądze
  repeated RxNullifierRecord rx_records = 3;     // Portfel 2: Zużyte e-Recepty (9 B/wpis, RODO-safe)
}
```

---

## 6. Architektura wdrożona w MVP

```
Telefon klienta (/)  ── QR #1: żądanie zapłaty + Gossip ──▶  Telefon kasjera (/terminal)
portfel, e-Recepty    ◀── QR #2: podpisany paragon ────────  rejestr paragonów, CRDT
        │                                                          │
        │ online: certyfikat 7 dni                                 │ online: aktywacja, /api/sync
        │ + katalog aktywnych terminali                            │ (sam, po powrocie sieci)
        ▼                                                          ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│ Centrala (Fastify + node:sqlite): CA, katalog terminali, rozliczenia,        │
│ wykrywanie forków i klonów e-Recept, telemetria                              │
└──────────────────────────────────────────────────────────────────────────────┘
                                      ▲
                                      │ token sztabu
                          Laptop sztabu (/dashboard)
```

Wszystkie trzy role korzystają z `@mtarcza/core` (Protobuf, kryptografia, CRDT), więc klient, terminal
i Centrala weryfikują dokładnie ten sam format.

### Endpointy Centrali

| Endpoint | Kto | Po co |
| --- | --- | --- |
| `POST /api/certificates/issue`, `/revoke` | klient | 7-dniowy certyfikat portfela (dzierżawa jednego telefonu) + certyfikaty e-Recept |
| `GET /api/merchants/directory` | klient, terminal | katalog kluczy publicznych **aktywnych** terminali (kotwice zaufania offline) |
| `POST /api/merchants/enroll` | terminal | aktywacja: jednorazowy kod + klucz publiczny wygenerowany na telefonie |
| `POST /api/sync` | terminal | paragony i przepływy między dzielnicami; idempotentne (`tx_hash`, `upload_hash`) |
| `GET /api/dashboard/telemetry` | sztab (token) | obraz sytuacji |
| `GET /api/admin/merchants`, `POST /api/admin/merchants/:id/activation-code` | sztab (token) | stan i kody aktywacji terminali |

### Cykl życia terminala

1. **Online, przed kryzysem:** sztab generuje kod `XXXX-XXXX` (24 h, jednorazowy). Kasjer wpisuje go na telefonie,
   telefon tworzy parę kluczy (prywatny nie do wyeksportowania) i wysyła klucz publiczny do Centrali.
2. Klienci pobierający certyfikat zabierają aktualny katalog aktywnych terminali, więc offline rozpoznają ich podpisy.
3. **Offline:** sprzedaż i wydawanie leków; paragony i Gossip zapisane w IndexedDB terminala.
4. **Powrót sieci:** terminal sam wysyła niewysłane paragony ~2 s po zdarzeniu `online` i po każdym kliencie,
   z ponowieniem co 30 s; zapis po wysyłce działa w jednej transakcji IndexedDB i nie nadpisuje nowszego stanu
   (szczegóły: [POPRAWKI.md](./POPRAWKI.md)).

### Wdrożenie na pokaz

`scripts/tunnel.sh start` uruchamia osobną Centralę (własna baza, losowy token sztabu), zbudowaną PWA i Cloudflare
Quick Tunnel: telefony dostają adres HTTPS (wymagany dla kamery i Service Workera) bez konta i domeny.
Instrukcja: [setup.md](../setup.md).
