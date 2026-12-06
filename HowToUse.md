# mTarcza — jak używać i testować

Instrukcja krok po kroku: uruchomienie, obsługa trzech ról, ręczne przejście scenariuszy demo i testy
automatyczne. Szczegóły techniczne są w [README.md](./README.md), pokaz przez publiczny tunel w
[setup.md](./setup.md), a choreografia na scenę w [docs/DEMO_RUNBOOK.md](./docs/DEMO_RUNBOOK.md).

---

## 1. Wymagania

- **Node.js 24 lub nowszy** (`node -v`). Centrala używa wbudowanego `node:sqlite`.
- **Chrome, Edge albo Chromium** do testów E2E. Jeśli nie ma ich w systemie, testy użyją Chromium
  pobranego przez Playwright (`npx playwright-core install chromium`) albo ścieżki z `PLAYWRIGHT_EXECUTABLE_PATH`.
- Do skanowania QR kamerą na telefonie: **HTTPS** (tunel z `scripts/tunnel.sh`) albo `localhost` przez USB
  (`npm run test:device`). Bez kamery kody można kopiować i wklejać jako tekst.

```bash
npm ci          # instalacja zależności (za pierwszym razem)
npm run build   # core -> Centrala -> PWA (z Service Workerem)
```

---

## 2. Uruchomienie

### A. Na jednym komputerze (najprostsze, do nauki i testów)

```bash
npm run dev:server   # Centrala: http://localhost:3001
npm run dev:pwa      # aplikacja: http://localhost:5173 (proxy /api -> :3001)
```

Serwer deweloperski nie ma Service Workera, więc do testów offline użyj wariantu B.

### B. Wersja zbudowana, z działaniem offline

```bash
npm run build
npm run start -w @mtarcza/server    # Centrala: http://localhost:3001
npm run preview -w @mtarcza/pwa     # aplikacja: http://localhost:4173
```

### C. Na prawdziwych telefonach (pokaz)

```bash
scripts/tunnel.sh start      # wypisze adres https://<słowa>.trycloudflare.com i kod sztabu
scripts/tunnel.sh status     # stan procesów i bieżący adres
scripts/tunnel.sh stop
```

Nie restartuj tunelu w trakcie pokazu: nowy adres oznacza, że telefony tracą portfele i aktywacje terminali.

### Zmienne środowiskowe Centrali

| Zmienna | Domyślnie | Znaczenie |
|---|---|---|
| `MTARCZA_STAFF_TOKEN` | `sztab-demo` (tylko dev/demo) | kod dostępu do Panelu Sztabu; w `NODE_ENV=production` wymagany |
| `MTARCZA_DB` | `mtarcza.sqlite` | plik bazy |
| `PORT` | `3001` | port Centrali |

Jeśli serwer jest dostępny z internetu, ustaw własny `MTARCZA_STAFF_TOKEN`. `sztab-demo` jest jawny w repozytorium.

---

## 3. Role i adresy

Każda rola widzi tylko swój ekran. Kasjer i sztab wchodzą bezpośrednim adresem.

| Rola | Adres | Do czego |
|---|---|---|
| **Klient** | `/` | pobranie certyfikatu, płacenie, realizacja e-Recepty |
| **Terminal** (kasjer sklepu lub apteki) | `/terminal` | wystawienie kodu z kwotą, skanowanie klienta, synchronizacja |
| **Sztab** | `/dashboard` | aktywacja terminali, alerty o oszustwach, zużycie w dzielnicach |

**Przydatne dopiski do adresu:**
- `?demo=1` włącza **tryb prezentera**: wybór profilu obywatela, „Zapisz stan (snapshot)”, „Symuluj Rollback + usuń Gossip”, „Aktywuj wszystkie punkty demo”. `?demo=0` go wyłącza.
- `?lang=en` przełącza na angielski. To samo robi przycisk **EN** w nagłówku.

**Dane demo:**
- **Profile obywateli:**
  - *Senior 65+*, z darmową e-Receptą na insulinę;
  - *Uczciwy Klient*;
  - *Oszust*;
  - *Klient 1–5*; Klient 1 i 2 mają e-Receptę;
  - *Oszust 1–2*.
- **Punkty:**
  - Mokotów: *Apteka Centrum*, *Sklep Spożywczy Kłos*, *Piekarnia Róg*;
  - Wola: *Apteka Wola*, *Market Wola*, *Punkt Wody*.
- **Limity:**
  - zwykły portfel: 300 zł na 7 dni, najwyżej 80 zł na zakup;
  - bon socjalny: 80 zł.

---

## 4. Przygotowanie (zawsze online, w tej kolejności)

1. **Sztab:** otwórz `/dashboard`, wpisz kod sztabu (`sztab-demo` albo ten z `scripts/tunnel.sh`) i kliknij **Zaloguj**.
2. **Aktywacja terminali.** Wybierz jedną z dwóch dróg:
   - **Szybko (demo):** na urządzeniu kasjera otwórz `/terminal?demo=1` i kliknij **„Aktywuj wszystkie punkty demo”**.
   - **Jak w produkcji:** w Panelu Sztabu, w sekcji *Terminale*, kliknij **„Wygeneruj kod”** przy punkcie. Na telefonie kasjera otwórz `/terminal`, wybierz punkt, wpisz kod i kliknij **„Aktywuj terminal”**. Kod jest jednorazowy, ważny 24 h i blokuje się po 5 błędnych próbach.
3. **Klienci:** otwórz `/?demo=1`, wybierz profil i kliknij **„Pobierz certyfikat”**. Razem z certyfikatem klient dostaje
   listę aktywnych terminali. Jeśli terminal aktywowano później, klient pokaże „Nieznany punkt” i musi pobrać listę ponownie (online).
4. **Profil, który ma oszukiwać** (Oszust, a w scenariuszu z receptą Senior): kliknij **„Zapisz stan (snapshot)”**.
5. **Odcięcie sieci:** włącz tryb samolotowy albo w Chrome DevTools ustaw *Network → Offline*. Przed tym ruchem na
   każdym urządzeniu jest potrzebne co najmniej jedno wejście na stronę online, żeby Service Worker zapisał aplikację.

**Reset przed kolejną próbą:** na komputerze z tunelem uruchom `scripts/tunnel.sh reset`. Przywraca czysty stan zapisany wcześniej przez `scripts/tunnel.sh snapshot`: bez transakcji, alertów i certyfikatów, z aktywowanymi terminalami. Adres się nie zmienia. Na telefonach wyczyść dane strony. Panel Sztabu nie ma przycisku resetu (lokalnie, w trybie dev, reset to `POST /api/admin/demo/reset` z tokenem sztabu).
Bez resetu kolejne zwroty certyfikatu i zmiany telefonu w ciągu tygodnia skończą się odmową
`429 HANDOVER_LIMIT_EXCEEDED`.

---

## 5. Obsługa: jedna płatność

| Krok | Kto | Co robi |
|---|---|---|
| 1 | Kasjer | Wybiera punkt i kwotę (np. przycisk `45 zł`), potem **„Wystaw kod: 45,00 PLN”**. Pojawia się **QR 1**. |
| 2 | Klient | **„Zapłać / Realizuj e-Receptę”**, skanuje QR 1. Widzi nazwę sklepu, kwotę i potwierdzenie podpisu sklepu. |
| 3 | Klient | **„Zapłać 45,00 PLN”**. Pojawia się **QR 2**. |
| 4 | Kasjer | **„Skanuj kod klienta”**, skanuje QR 2. **Zielony ekran** i wibracja: transakcja przyjęta. **Czerwony ekran:** odrzucona, z powodem. |

Bez kamery: pod kodem jest **„Skopiuj kod jako tekst”**, a w skanerze **„Wklej kod jako tekst”** (tekst zaczyna się od `MT1:`).

**e-Recepta:** w aptece kasjer klika **„e-Recepta (0 PLN)”**, potem **„Wystaw kod e-Recepty”**. Klient klika
**„Zatwierdź realizację”**. Na zielonym ekranie terminal pokazuje nazwę leku do wydania. W sklepie, który nie jest
apteką, przycisk e-Recepty jest nieaktywny.

**Po powrocie sieci** terminal sam wysyła paragony do Centrali. Można to wymusić przyciskiem **„Synchronizuj z Centralą”**.

---

## 6. Testy ręczne: scenariusze do przejścia

Wszystkie poniższe na urządzeniach offline (krok 5 przygotowania), chyba że napisano inaczej.

### CUJ 1: zwykły zakup
- Terminal *Sklep Spożywczy Kłos*, kwota 45 zł, klient *Uczciwy Klient*.
- **Oczekiwane:** zielony ekran `ZAAKCEPTOWANO 45,00 PLN`, a saldo klienta spada o 45 zł.
- **Dodatkowo:**
  - kwota powyżej 80 zł powinna zostać odrzucona;
  - odświeżenie strony offline powinno działać, bo aplikacja ładuje się z Service Workera.

### CUJ 2: klon darmowej e-Recepty
1. Klient *Senior 65+*: **„Zapisz stan (snapshot)”**.
2. Terminal *Apteka Centrum*: e-Recepta. Senior realizuje ją, wynik: zielony ekran „Wydaj: Insulina 100 j.m.”.
3. **Kurier:** *Uczciwy Klient* robi mały zakup w *Aptece Centrum*, potem w *Aptece Wola*. W kodach QR przenosi informację o wydanej recepcie.
4. Senior: **„Symuluj Rollback + usuń Gossip”**, potem próba realizacji tej samej e-Recepty w *Aptece Wola*.
- **Oczekiwane:** czerwony ekran `RX_ALREADY_DISPENSED`.

### CUJ 3: podwójne wydanie złapane offline
1. Klient *Oszust* (snapshot zapisany przed zakupem) płaci 80 zł w *Kłosie*. Wynik: zielony ekran.
2. **Kurier:** *Uczciwy Klient* robi zakup w *Kłosie*, potem w *Piekarni Róg*.
3. Oszust: **„Symuluj Rollback + usuń Gossip”**, potem płaci 80 zł w *Piekarni Róg*.
- **Oczekiwane:** czerwony ekran `FORK_DETECTED`.

### CUJ 4: podwójne wydanie bez kuriera i rozliczenie
1. Oszust robi Rollback i płaci w *Punkcie Wody*, do którego nikt nie doniósł informacji. Transakcja przechodzi offline, tak ma być.
2. Włącz sieć na terminalach. Synchronizują się same, albo użyj **„Synchronizuj z Centralą”**.
3. `/dashboard`. **Oczekiwane:**
   - alert **Podwójne wydanie** z kontem do windykacji `PL-DEMO-0003-FRAUD` i parą podpisanych paragonów;
   - alert **Sklonowana e-Recepta** z samym skrótem, bez nazwy leku;
   - zużycie w dzielnicach i przepływ Mokotów → Wola.

### Sprawdzenia dodatkowe
- **Uczciwy klient nie dostaje alarmów:** kilka zakupów w różnych sklepach, potem synchronizacja. W panelu zero alertów.
- **Drugi telefon na ten sam profil:**
  - „Pobierz certyfikat” na innym urządzeniu kończy się `409 ACTIVE_LEASE_CONFLICT`;
  - po „Zwróć certyfikat” na pierwszym urządzeniu drugi telefon dostaje certyfikat;
  - trzeci telefon w tym samym tygodniu dostaje `429 HANDOVER_LIMIT_EXCEEDED`.
- **Odnowienie na tym samym telefonie:** zachowuje portfel i sumę wydatków, więc nie doładowuje limitu.
- **Panel Sztabu bez kodu:** wywołanie `GET /api/dashboard/telemetry` bez nagłówka `Authorization: Bearer <kod>` zwraca `401`.

---

## 7. Testy automatyczne

| Polecenie | Co sprawdza | Czas |
|---|---|---|
| `npm run typecheck` | typy TypeScript we wszystkich pakietach | < 1 min |
| `npm test` | testy jednostkowe i integracyjne: core, Centrala (Fastify na bazie w pamięci), PWA | ~1 min |
| `npm run test:spec` | zgodność z protokołem, limity rozmiaru QR (≤ 650 B), prywatność bajtów QR, symulacje ataków | ~1 min |
| `npm run test:e2e` | kilka „telefonów” w Chrome naraz: role, offline z Service Workerem, CUJ 1–4, odnowienie certyfikatu, PL/EN | kilka min |
| `npm run test:framework` | wszystko powyżej plus build; raport w `test-results/report.md` | kilka min |
| `node scripts/verify-all.mjs --fast` | szybka pętla bez E2E | ~1 min |
| `npm run test:device` | fizyczny telefon przez USB (`adb reverse`) z konsolą `/__device-test` | ręcznie |

**Przed E2E zawsze zbuduj projekt:** `npm run build`, bo testy serwują `apps/pwa/dist`.

Ten sam zestaw co CI na GitHubie (`.github/workflows/ci.yml`):

```bash
npm ci && npm run build && npm run typecheck && npm test && npm run test:spec && npm run test:e2e
```

Stan na 6.12.2026: przechodzi 140 testów (90 jednostkowych, 35 zgodności ze specyfikacją, 15 E2E).

Pojedynczy plik testów:

```bash
npx vitest run --config tests/vitest.e2e.config.ts tests/e2e/multi-phone-cuj.spec.ts
npm run test -w @mtarcza/server
```

---

## 8. Najczęstsze problemy

| Objaw | Przyczyna i rozwiązanie |
|---|---|
| Klient: „Nieznany punkt” | Terminal aktywowano po pobraniu certyfikatu. Klient online ponownie pobiera certyfikat albo katalog terminali. |
| Kamera nie działa na telefonie | Brak HTTPS. Użyj `scripts/tunnel.sh start` albo kopiuj i wklejaj kody `MT1:`. |
| Aplikacja nie ładuje się offline | Urządzenie nie otworzyło strony online po buildzie albo używasz `dev:pwa` (bez Service Workera). Użyj wariantu B lub C. |
| `409 ACTIVE_LEASE_CONFLICT` | Profil ma certyfikat na innym urządzeniu. „Zwróć certyfikat” tam albo `scripts/tunnel.sh reset`. |
| `429 HANDOVER_LIMIT_EXCEEDED` | Wyczerpany limit zmian telefonu. `scripts/tunnel.sh reset` na komputerze z tunelem. |
| Brak przycisków snapshot i Rollback | Brak trybu prezentera. Otwórz adres z `?demo=1`. |
| Sztab: „Nieprawidłowy kod dostępu” | Kod to `sztab-demo`, wartość `MTARCZA_STAFF_TOKEN` albo zawartość `.tunnel/token` (tunel). |
| E2E: „Nie znaleziono przeglądarki” | Zainstaluj Chrome albo ustaw `PLAYWRIGHT_EXECUTABLE_PATH`. |
| Testy E2E używają starej wersji aplikacji | Brak `npm run build` po zmianach. |
