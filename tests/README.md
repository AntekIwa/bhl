# Framework testowy mTarcza (Spec + Multi-Phone E2E + Fizyczny Telefon + `/goal`)

Kompletny, wielowarstwowy framework weryfikujący zgodność implementacji ze specyfikacją [`docs/designs/mtarcza-offline-payments.md`](../docs/designs/mtarcza-offline-payments.md).

## Szybki start

| Komenda | Zakres |
| --- | --- |
| `npm run test:framework` | **Pełny audyt** (typecheck -> build -> unit core/server/pwa -> spec -> E2E multi-phone -> self-test mostu telefonu). Zapisuje `test-results/report.md` i `test-results/summary.json`, kod wyjścia `0` wyłącznie przy 100% zaliczeniu. |
| `node scripts/verify-all.mjs --fast` | Szybka pętla iteracyjna (pomija E2E Playwrighta i most telefonu). |
| `npm run test:spec` | Testy zgodności z protokołem, budżetów QR (`<= 650 B`), prywatności RODO/medycznej, maszyn stanów oraz symulacji aktorów (`tests/spec/`). |
| `npm run test:e2e` | Wielotelefonowe testy w prawdziwej przeglądarce Chrome/Edge (`playwright-core`): izolacja ról/UI, izolacja IndexedDB per sklep, tryb samolotowy z Service Workerem, CUJ 1–4 (`tests/e2e/`). |
| `npm run test:device` | Most pod **fizyczny telefon** (USB `adb reverse` lub Wi-Fi LAN + konsola `/__device-test` z żywym audytem bajtów QR #2 z realnego telefonu). |

## Architektura warstw

1. **`tests/spec/` (Protokół, Stany, Symulacje wieloagentowe)**
   - `helpers/world.ts` — wirtualny świat wielu telefonów (`VirtualPhone`) i terminali (`VirtualTerminal`) podpięty do prawdziwego serwera Fastify (`:memory:` SQLite) z deterministycznym zegarem.
   - `protocol-conformance.test.ts` — domena `MTARCZA_V1:`, tamper 1 bajtu, CA pinning, limity Tier 1/2, kontrola uprawnień Apteka vs Sklep, twarde budżety `<= 650 B` / `<= 400 B` pod obciążeniem Gossipem, audyt bajtów na wyciek `peselHash`, `bankAccountId`, `drugLabel`.
   - `state-transitions.test.ts` — `pendingTx` retry i `clientCancelPending` (płatności i e-Recepty), łańcuch `prev_tx_hash`, przekazanie `carriedGossip`, CRDT `hop_count` (`0..4` vs `5`), `toJSON/fromJSON`, delty `flowCounts`, cykl życia 7-dniowej dzierżawy i idempotencja `POST /api/sync`.
   - `adversarial-scenarios.test.ts` — 8 pełnych symulacji:
     - **Oszust NIE oszukuje** (zero fałszywych alarmów),
     - Rollback w tym samym sklepie,
     - CUJ 3 (Rollback między sklepami z kurierem),
     - CUJ 4 (Rollback między sklepami bez kuriera + weryfikacja dowodu kryptograficznego),
     - Sprytny oszust podbijający `tx_seq` przy zamrożonym `cumulative_spent_grosze` (z Gossipem i w Centrali),
     - CUJ 2 (klon darmowej e-Recepty 0 PLN z kurierem i bez),
     - Łańcuch 6 sklepów (granica `hop=4` vs odcięcie `hop=5`),
     - Powódź Gossipu (obrona priorytetów `FORK` i `Rx` w limicie 400 B).

2. **`tests/e2e/` (Symulowane telefony w Chrome/Edge — Playwright)**
   - `helpers/phone.ts` — `SimulatedPhone`: osobny izolowany `BrowserContext` (390×844, własny IndexedDB/localStorage/SW, prawdziwe `setOffline(true/false)`).
   - `role-isolation-and-visibility.spec.ts` — kontrola braku przeciekania elementów między widokami (`Klient`, `Terminal`, `Sztab`), blokada przycisku `e-Recepta (0 PLN)` poza aptekami, izolacja profili obywateli, izolacja IndexedDB per `merchantId`, OLED `#000000`, przyciski `>= 48 px`, brak wycieków PII/leków w DOM, prawdziwy offline reload z Service Workera.
   - `multi-phone-cuj.spec.ts` — 7 równoczesnych kontekstów przeglądarki: `409 Conflict` na 2. telefonie, tryb samolotowy, CUJ 1–4, anulowanie płatności i e-Recepty, uczciwy profil oszusta (zero alarmów).
   - `terminal-resilience-and-feedback.spec.ts` — automatyczna synchronizacja terminala przy Centrali nieosiągalnej mimo „online” (ciche ponowienie, zero duplikatów), blokada wygaszania ekranu tylko na ekranach QR/skanera, wibracja przy akceptacji i odrzuceniu (Wake Lock i Vibration API podmienione licznikami).
   - `language-and-reminders.spec.ts` — wersja angielska (przełącznik PL/EN i `?lang=en`, wybór zapamiętany dla wszystkich ról), przypomnienie o ważności certyfikatu (≤ 48 h, wygaśnięcie, odnowienie na tym samym telefonie; czas przeglądarki przesuwany zegarem Playwrighta) i spokojne komunikaty offline dla klienta i kasjera.

3. **`tests/device/phone-bridge.mjs` (Testy z fizycznym telefonem)**
   - Automatycznie wykrywa telefon po USB (`adb devices`) i konfiguruje `adb reverse tcp:4173 tcp:4173` + `tcp:3001`, dzięki czemu `http://localhost:4173` na telefonie ma pełny dostęp do kamery QR bez certyfikatu TLS.
   - Udostępnia konsolę `/__device-test`, która generuje prawdziwe kody QR #1 i weryfikuje w czasie rzeczywistym QR #2 zeskanowane z fizycznego telefonu (rozmiar `<= 650 B`, podpisy ECDSA, brak wycieków prywatności, commit CRDT i sync do Centrali).

## Uruchamianie w pętli `/goal`

Uruchom w czacie polecenie `/goal` z celem:

> Uruchamiaj `npm run test:framework`, czytaj niespełnione asercje w `test-results/report.md`, poprawiaj błędy w implementacji (`packages/core`, `apps/server`, `apps/pwa`) zgodnie ze specyfikacją `docs/designs/mtarcza-offline-payments.md` i powtarzaj iterację, dopóki `npm run test:framework` nie zwróci kodu wyjścia `0` (100% PASS) bez osłabiania testów.
