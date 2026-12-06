# Stan Projektu (Single Source of Truth)

> **Zespół:** 3 osoby (podział ról do ustalenia po wynikach symulacji / przed kodowaniem MVP).
> **Ostatnia aktualizacja:** 2026-12-06, 01:40 — MVP działa end-to-end; stan implementacji w sekcji 3.

---

## 1. Co dokładnie budujemy

**System:** Offline-first protokół kryzysowy (**Dwa Portfele: Pieniądze + e-Recepty/Uprawnienia**) jako moduł **mObywatela** z rozproszoną synchronizacją **wyłącznie w wierzchołkach (sklepy i apteki)** przenoszoną przez telefony klientów (**Piggyback Gossip — model Throwbox**).

**Główne jawne zalety:**
1. **Natychmiastowe wdrożenie (Push Update, zero sprzętu):** mObywatel ma **13–13,5 mln użytkowników w Polsce**. Jedna aktualizacja aplikacji uzbraja obywateli i sklepy bez kupowania terminali POS.
2. **Prostota użycia (UX dla 80-latka):** 1 przycisk na ekranie klienta, wysoki kontrast OLED. Bezpieczeństwo siedzi w protokole, nie w UI.
3. **Zero drenażu baterii w tle:** Rezygnujemy z losowych mijanek Bluetooth na ulicy (zjadają 10–15% baterii w 10h i są blokowane przez iOS) na rzecz wymiany **tylko przy kasie**.
4. **Dwa portfele bez wycieku danych medycznych:** Portfel pieniędzy (powiązany z bankiem przeciw „słupom”) + Portfel e-Recept (synchronizowany przez **8-bajtowy ślepy hash — nullifier**, zero nazw leków i PESEL-u!).
5. **Telemetria kryzysowa dla sztabu:** Zanonimizowane dane pokazują sztabowi braki produktów (woda, leki) oraz kierunki przemieszczania się ludzi, a dzięki Gossipowi wystarczy **1 punkt z łącznością (Starlink/2G)**, żeby wyprowadzić obraz z całej dzielnicy!

---

## 2. Podjęte decyzje architektoniczne (Locked)

| Obszar | Decyzja | Uzasadnienie |
| --- | --- | --- |
| **Serializacja** | **Protobuf** (wzorzec koperty `SignedEnvelope` na surowych bajtach) | 3–4x mniejsze paczki, ochrona przed niedeterministycznym enkodowaniem. |
| **Klucze terminali** | **Pre-loaded katalog kluczy publicznych** punktów sprzedaży | ~3,6 MB za całą Polskę (~100 tys. punktów); w paczce leci tylko 4 B `signer_id`. |
| **Topologia synchronizacji** | **Wierzchołki (`VERTEX_ONLY`)** — porównane w symulacji z `NO_SYNC` i `STREET_BLE` | 0% zużycia baterii w tle, gwarantowany czas kontaktu przy kasie, zgodność z iOS/Android. |
| **Model danych** | **CRDT Compaction + Dwa Portfele** (`WalletStateRecord` + `RxNullifierRecord`) | Stały rozmiar per osoba/recepta; ochrona przed klonowaniem darmowych leków 65+ przy 0% wycieku danych wrażliwych. |
| **Ochrona przed „słupami”** | **Powiązanie portfela pieniężnego z bankiem (mojeID)** + osobny niski bon socjalny | Czysty mObywatel bez banku jest podatny na słupów (osoby niewypłacalne). |
| **Wiele telefonów (Multi-device)** | **Jeden główny telefon z 7-dniową blokadą zmiany (Lease)** | Zmiana dopiero po zwrocie certyfikatu online lub wygaśnięciu; blokuje atak z trybem samolotowym. |
| **Zasięg propagacji Gossip** | **Dwa badane warianty: Lokalny (≤ 4 przeskoki) i Hybryda (≤ 4 zwykłe, globalne FORK/recepty)** | Model w pełni globalny odrzucony; wybór finałowy po wynikach symulacji. |
| **Platforma MVP i transport** | **PWA (React + TypeScript)** stylizowana na mObywatela + QR z oddzieloną warstwą transportu | Najniższe ryzyko czasowe, pełnoekranowy UX, gotowe pod ewentualny Capacitor/BLE. |
| **Backend Centrali** | **Node.js + TypeScript + SQLite** | Wspólny kod Protobuf i kryptografii z PWA; prawdziwa synchronizacja między fizycznymi telefonami. |
| **Papierowe QR (0% baterii)** | **Odrzucone z MVP** (w wizji produkcyjnej: pasywny chip NFC e-Dowodu) | Luka nieuczciwego sprzedawcy przy PIN-ie na cudzym terminalu. |

---

## 3. Stan implementacji (6.12.2026)

Prototyp działa end-to-end na prawdziwych telefonach: PWA (Klient, Terminal, Panel Sztabu) + Centrala
(Fastify + SQLite) + wspólna biblioteka protokołu `@mtarcza/core`. Wynik symulacji przesądził o wariancie
`VERTEX_ONLY` z Dwoma Portfelami (tabela w sekcji 2).

### Zrobione

| Obszar | Co działa |
| --- | --- |
| **Protokół** | Handshake QR #1 → QR #2 (Protobuf, ECDSA P-256, ramka ≤ 650 B), łańcuch `prev_tx_hash`, limity Tier 1/2, CRDT Gossip (≤ 4 przeskoki), nullifiery e-Recept, wykrywanie forków i klonów e-Recept offline i w Centrali |
| **Klient** | 7-dniowy certyfikat z dzierżawą jednego telefonu (`409` na drugim), płatność i e-Recepta offline, anulowanie niezeskanowanej transakcji |
| **Terminal** | Aktywacja jednorazowym kodem ze sztabu (klucz prywatny powstaje na telefonie, `extractable: false`), sprzedaż i wydanie leku offline, **automatyczna synchronizacja po powrocie sieci z ponawianiem**, wibracja i ton przy wyniku |
| **Panel Sztabu** | Logowanie tokenem sztabu, kody aktywacyjne terminali, rozliczenia sklepów, zużycie per dzielnica, alerty forków z kontem do windykacji, klony e-Recept, przepływy między dzielnicami |
| **Role** | Każda rola widzi tylko swój ekran (`/`, `/terminal`, `/dashboard`); tryb prezentera `?demo=1` z narzędziami ataku (Snapshot/Rollback) |
| **Offline i UX** | Service Worker (aplikacja startuje bez sieci), czarny OLED + jeden kolor sygnałowy, czcionka Atkinson Hyperlegible, ekran nie gaśnie przy kodzie QR i skanerze |
| **Pokaz** | Publiczny adres HTTPS przez Cloudflare Tunnel jednym poleceniem (`scripts/tunnel.sh`, instrukcja w `setup.md`) |
| **Testy** | Jednostkowe (core, Centrala, PWA), zgodność ze specyfikacją i 8 symulacji ataków (`tests/spec`), E2E wielotelefonowe w Chrome (`tests/e2e`), CI na GitHub Actions |

### Świadomie poza zakresem MVP

- Logowanie mObywatelem i bankiem (mojeID): w prototypie wybór profilu testowego.
- Transport BLE / NFC / Wi-Fi Direct: w PWA tylko QR (uzasadnienie w [ARCHITECTURE_AND_PROTOCOL.md](./ARCHITECTURE_AND_PROTOCOL.md)).
- Produkcyjne klucze CA (HSM) i SSO sztabu: demonstracyjny klucz CA w repozytorium, token sztabu.
- Znane luki do domknięcia po hackathonie: [SECURITY_AND_TRADEOFFS.md, sekcja 4](./SECURITY_AND_TRADEOFFS.md#4-zabezpieczenia-wdrożone-w-mvp-i-znane-ograniczenia).

---

## 4. Mapa dokumentacji (gotowa do przekazania innym agentom)

- **[designs/mtarcza-offline-payments.md](./designs/mtarcza-offline-payments.md)** — **Zatwierdzony Design Document po pełnym przeglądzie EGM (Etapy 5–9)** — zweryfikowany protokół Protobuf (`QrFrame`), natywne 65 B klucze P-256, Node 24 `node:sqlite`, 3-pakietowy plan (19 modułów) gotowy do implementacji.
- **[SIMULATION_SPEC.md](./SIMULATION_SPEC.md)** — **Główny plik handoffowy dla agenta symulacyjnego** (parametry, algorytmy, scenariusze, metryki, 4 wykresy PNG).
- **[PRESENTATION_STRUCTURE.md](./PRESENTATION_STRUCTURE.md)** — Szkielet 5-minutowego pitchu (Problem → Ograniczenie → Trade-off → Wyniki).
- **[EVIDENCE_AND_DATA.md](./EVIDENCE_AND_DATA.md)** — Wszystkie zweryfikowane badania (DTN, Throwboxes, BLE bateria, EBC/EBA, Szwecja VII 2026, Hiszpania 2025, mObywatel).
- **[ARCHITECTURE_AND_PROTOCOL.md](./ARCHITECTURE_AND_PROTOCOL.md)** — Format Protobuf, pre-loaded klucze, QR vs BLE/Wi-Fi Direct, pamięć.
- **[SECURITY_AND_TRADEOFFS.md](./SECURITY_AND_TRADEOFFS.md)** — Model zagrożeń, analiza „czy sync w ogóle ma sens?”, case e-Recept (Dwa Portfele + ślepy hash), tabela trade-offów.
- **[MARKET_AND_USE_CASES.md](./MARKET_AND_USE_CASES.md)** — Konkurencja, USP, wady, TCO i finansowanie.
- **[POPRAWKI.md](./POPRAWKI.md)** — Automatyczna synchronizacja terminala, blokada wygaszania ekranu, wibracja przy wyniku.
- **[../setup.md](../setup.md)** — Publiczny pokaz przez Cloudflare Tunnel (telefony bez kabla, HTTPS dla kamery).
- **[../tests/README.md](../tests/README.md)** — Framework testowy: spec, E2E wielotelefonowe, most do fizycznego telefonu.
