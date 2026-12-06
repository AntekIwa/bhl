# B#L 2026 — Software Track: Cyfrowa Tarcza

Repozytorium projektowe na hackathon **BEST Hacking League 2026** (ścieżka Software).

**mTarcza** — offline-first moduł kryzysowy mObywatela: płatności i realizacja darmowych e-Recept na zwykłych
smartfonach podczas blackoutu (bez prądu i internetu), z ochroną przed podwójnym wydaniem przez
*Piggyback Gossip* przenoszony przez telefony klientów między sklepami, oraz rozliczeniem i obrazem
sytuacji dla sztabu kryzysowego po powrocie sieci. Pełny opis: **[dokumentacja projektu](./docs/DOKUMENTACJA.md)**.

## Architektura (monorepo TypeScript, npm workspaces)

| Pakiet | Rola | Technologie |
| --- | --- | --- |
| [`packages/core`](./packages/core) (`@mtarcza/core`) | Izomorficzny rdzeń protokołu: koperty `SignedEnvelope`, handshake 2 kodów QR, silnik CRDT Gossip | Protobuf (`protobufjs`, statycznie generowany), Web Crypto ECDSA P-256, Vitest |
| [`apps/pwa`](./apps/pwa) (`@mtarcza/pwa`) | PWA: **Klient** (`/`), **Terminal** sklepu/apteki (`/terminal`), **Sztab** (`/dashboard`) | React 19, Vite, `vite-plugin-pwa` (Service Worker), IndexedDB (`idb`), `qrcode`, `html5-qrcode` |
| [`apps/server`](./apps/server) (`@mtarcza/server`) | Centrala: certyfikaty 7-dniowe, katalog kluczy, rozliczenie `POST /api/sync`, telemetria | Node.js 24+, Fastify 5, wbudowany `node:sqlite` (zero zależności natywnych) |

Schemat wiadomości: [`proto/mtarcza.proto`](./proto/mtarcza.proto) (po zmianie: `npm run proto:gen`).

```text
  Telefon klienta (PWA)  <== QR #1 / QR #2 ==>  Telefon terminala (PWA)      [offline]
          |   gossip z poprzedniego sklepu  ---->  scalanie CRDT, wykrycie forków
                                                         |
                                                         v  po powrocie sieci
                                             Centrala (Fastify + node:sqlite)
                                             rozliczenie, forki, klony e-Recept
                                                         |
                                                         v
                                             Panel Sztabu (/dashboard)
```

### API Centrali

| Endpoint | Opis |
| --- | --- |
| `POST /api/certificates/issue` | 7-dniowy certyfikat portfela (jeden telefon na PESEL; `409 ACTIVE_LEASE_CONFLICT` na drugim; najwyżej jedna zmiana telefonu, dopóki poprzedni certyfikat jest ważny offline, inaczej `429 HANDOVER_LIMIT_EXCEEDED`) + podpisane e-Recepty |
| `POST /api/certificates/revoke` | Zwrot certyfikatu (handover na nowy telefon); mapowanie `wallet_id → PESEL` zostaje do rozliczeń |
| `GET /api/merchants/directory` | Katalog kluczy publicznych **aktywowanych** terminali (klienci i terminale trzymają go offline w IndexedDB) |
| `POST /api/merchants/enroll` | Aktywacja terminala: jednorazowy kod ze sztabu + klucz publiczny wygenerowany na telefonie (klucz prywatny nie opuszcza urządzenia) |
| `POST /api/admin/merchants/:id/activation-code`, `GET /api/admin/merchants` | **Tylko sztab.** Kod aktywacyjny `XXXX-XXXX` (24 h, jednorazowy, blokada po 5 błędach) i stan aktywacji punktów |
| `POST /api/sync` | Binarny `SignedEnvelope(PAYLOAD_SYNC_UPLOAD)` terminala → idempotentne rozliczenie, wykrycie forków `tx_seq` i klonów `rx_nullifier`, przepływy dzielnic |
| `GET /api/dashboard/telemetry` | **Tylko sztab** (`Authorization: Bearer <MTARCZA_STAFF_TOKEN>`, inaczej `401`). Rozliczenia, alerty z kontem do windykacji, zużycie per dzielnica i kategoria, przepływy ludności |

**Polityka rozliczenia:** fundusz gwarancyjny wypłaca każdy ważny paragon, który sklep przyjął offline — także
przy podwójnym wydaniu (kwota trafia do windykacji z konta bankowego przypisanego do portfela w Centrali). Paragony
odrzucone offline przez terminal (`FORK_DETECTED`, `RX_ALREADY_DISPENSED`) terminal oznacza w
`SyncUpload.rejected_tx_hashes`: służą wyłącznie do audytu i wykrywania konfliktów, bez wypłaty.

## Uruchomienie

Wymagany **Node.js >= 24** (wbudowany `node:sqlite` i Web Crypto).

```bash
npm install
npm run build        # core -> server -> pwa (w tym Service Worker apps/pwa/dist/sw.js)
npm test             # Vitest: @mtarcza/core + testy integracyjne Centrali
npm run test:spec    # zgodność ze specyfikacją, budżety QR, prywatność, symulacje ataków
npm run test:e2e     # E2E wielotelefonowe w Chrome (po npm run build); to samo uruchamia CI (.github/workflows/ci.yml)
npm run typecheck

# Tryb deweloperski (2 terminale):
npm run dev:server   # Centrala na http://localhost:3001 (baza: ./apps/server/mtarcza.sqlite, zmienna MTARCZA_DB)
                     # Kod dostępu do /dashboard: MTARCZA_STAFF_TOKEN (dev/demo bez zmiennej: "sztab-demo";
                     # z NODE_ENV=production serwer bez tej zmiennej nie wystartuje)
npm run dev:pwa      # PWA na http://localhost:5173 (proxy /api -> :3001)
```

Test offline jak w demo: `npm run build && npm run preview -w @mtarcza/pwa`, pobierz certyfikat w widoku Klienta,
włącz tryb samolotowy (lub DevTools → Network → Offline) i odśwież stronę — aplikacja działa z Service Workera.
Kamera na telefonie wymaga HTTPS: najprościej `scripts/tunnel.sh start` (publiczny adres Cloudflare Tunnel, instrukcja w [setup.md](./setup.md)); bez kamery kody QR można kopiować i wklejać jako tekst.

**Przygotowanie demo (online, przed blackoutem):** `/dashboard` → kod sztabu → sekcja *Terminale* → „Wygeneruj kod”
dla każdego punktu → na telefonie terminala `/terminal` → wybierz punkt → wpisz kod → „Aktywuj terminal”. Dopiero potem
klienci pobierają certyfikaty: razem z nimi zabierają katalog aktywnych terminali. W kodzie i bundlu PWA nie ma kluczy
prywatnych terminali (`npm run build` sprawdza to skryptem `apps/pwa/scripts/check-no-private-keys.mjs`).

**Role w interfejsie:** każda rola widzi tylko swój ekran — bez paska zakładek i bez linków do pozostałych ról
(klient nie widzi terminala ani sztabu, terminal nie widzi klienta, sztab nie przejdzie do terminala ani klienta).
Kasjer i sztab wchodzą wyłącznie adresem `/terminal` i `/dashboard`; zwykły obywatel nie widzi też narzędzi demo. **Tryb prezentera:** otwórz raz `…/?demo=1` (wyłączenie: `…/?demo=0`) — wszystkie zakładki,
przełączanie profili, Snapshot/Rollback i reset punktu. Na telefonach do pokazu CUJ 2–3 tryb demo jest potrzebny.

**Język:** interfejs jest po polsku; przycisk **EN** w nagłówku (albo adres `…/?lang=en`) przełącza wszystkie role na angielski, wybór zostaje zapamiętany na urządzeniu. Nazwy punktów, dzielnic, profili i leków to dane demo i zostają po polsku.

**Scenariusze demo:** CUJ 1 (zakup 45 PLN), CUJ 2 (klon darmowej e-Recepty → `RX_ALREADY_DISPENSED`),
CUJ 3 (Rollback oszusta → `FORK_DETECTED`), CUJ 4 (powrót sieci → terminal sam synchronizuje się z Centralą → `/dashboard`) —
opis krok po kroku w [dokumencie projektowym](./docs/designs/mtarcza-offline-payments.md#verification-plan).

## Dokumentacja projektu

- **[Dokumentacja projektu: rozwiązanie, technologie, architektura, testy, uruchomienie](./docs/DOKUMENTACJA.md)** (zacznij tutaj)
- [Treść zadania, zasady i kryteria oceniania](./ZADANIE.md)
- [Finalny dokument projektowy (Architecture & Implementation Plan)](./docs/designs/mtarcza-offline-payments.md)
- [Aktualny stan projektu (Single Source of Truth)](./docs/PROJECT_STATE.md)
- [Pokaz na telefonach przez Cloudflare Tunnel](./setup.md)
- [Poprawki: automatyczna synchronizacja, niegasnący ekran, wibracja](./docs/POPRAWKI.md)
- [Framework testowy (spec, E2E, fizyczny telefon)](./tests/README.md)
- [Architektura i protokół (Protobuf, CRDT, Gossip)](./docs/ARCHITECTURE_AND_PROTOCOL.md)
- [Bezpieczeństwo, model zagrożeń i trade-offy](./docs/SECURITY_AND_TRADEOFFS.md)
- [Specyfikacja symulacji (Handoff)](./docs/SIMULATION_SPEC.md)
- [Analiza rynku, USP i TCO](./docs/MARKET_AND_USE_CASES.md)
- [Zweryfikowane dane i źródła (Evidence Sheet)](./docs/EVIDENCE_AND_DATA.md)
- [Struktura prezentacji finałowej](./docs/PRESENTATION_STRUCTURE.md)

## Ważne terminy

- **Sobota 5.12.2026, 14:00** — wysłanie linku do repozytorium na `katarzyna.kowalska@best.pw.edu.pl` (temat: `[BHL][SW][Nazwa drużyny]`)
- **Niedziela 6.12.2026, 11:45** — wysłanie prezentacji multimedialnej
- **Niedziela 6.12.2026, 12:00** — koniec kodowania (deadline)
