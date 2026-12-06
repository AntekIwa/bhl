# Publiczny pokaz przez Cloudflare Tunnel

Skrypt `scripts/tunnel.sh` wystawia całą mTarczę (aplikację klienta, terminal i Panel Sztabu) pod publicznym
adresem HTTPS `https://<losowe-słowa>.trycloudflare.com`. Nie potrzeba konta Cloudflare, domeny, otwierania
portów ani kabla do telefonu. Każdy telefon z internetem otworzy aplikację, a dzięki HTTPS działa kamera
(skanowanie QR) i tryb offline (Service Worker).

```
telefon / rzutnik ──HTTPS──▶ Cloudflare ──tunel──▶ ten komputer
                                                   ├─ :4273  zbudowana PWA (vite preview), /api → :3201
                                                   └─ :3201  Centrala (Fastify + SQLite)
```

Skrypt nie dotyka serwera deweloperskiego na `:3001`. Publiczna Centrala ma własną bazę i własny,
losowy token sztabu, bo domyślny token deweloperski (`sztab-demo`) jest jawny.

## Wymagania

- Linux lub macOS, `bash`, `curl`
- Node.js 24 lub nowszy (`node -v`)
- zależności projektu: `npm ci` w katalogu repozytorium
- `cloudflared`: jeśli nie ma go w systemie, skrypt na Linuksie sam pobierze oficjalny plik z GitHuba
  Cloudflare do `.tunnel/bin/`. Na macOS zainstaluj go wcześniej: `brew install cloudflared`.

## Uruchomienie

```bash
npm ci                       # tylko za pierwszym razem
scripts/tunnel.sh start
```

Pierwsze uruchomienie buduje projekt, jeśli nie ma jeszcze plików `dist/`. Na końcu skrypt wypisuje:

```
  Klient (telefon):  https://przykladowe-slowa.trycloudflare.com/
  Terminal:          https://przykladowe-slowa.trycloudflare.com/terminal
  Panel Sztabu:      https://przykladowe-slowa.trycloudflare.com/dashboard
  Kod dostępu:       <token sztabu>
  Tryb prezentera:   dodaj ?demo=1 do adresu
```

Nowy adres zaczyna odpowiadać zwykle po 10–30 sekundach. Nie otwieraj go wcześniej na tym komputerze:
system może zapamiętać, że adres „nie istnieje”, i przez kilka minut pokazywać błąd. Na telefonie problem
zwykle nie występuje.

## Przygotowanie pokazu

1. Otwórz **Panel Sztabu** (`/dashboard`) i zaloguj się kodem dostępu ze skryptu.
2. W sekcji **Terminale** wygeneruj kod dla każdego punktu.
3. Na telefonach kasjerów otwórz `/terminal`, wybierz punkt i wpisz jego kod. Telefon musi mieć internet.
4. Dopiero teraz klienci otwierają `/` i pobierają certyfikat. Razem z nim dostają listę aktywnych terminali.
5. Na telefonach do scenariuszy ataku (snapshot i Rollback) otwórz raz adres z `?demo=1`.
   Wyłączasz tryb adresem z `?demo=0`.

## Polecenia

| Polecenie | Działanie |
|---|---|
| `scripts/tunnel.sh start` | uruchamia Centralę, PWA i tunel, wypisuje adresy |
| `scripts/tunnel.sh start --build` | to samo, ale najpierw przebudowuje projekt (po zmianach w kodzie) |
| `scripts/tunnel.sh status` | pokazuje, które procesy działają, i bieżący adres |
| `scripts/tunnel.sh stop` | zatrzymuje wszystkie trzy procesy |
| `scripts/tunnel.sh restart [--build]` | stop + start; **adres się zmienia** |
| `scripts/tunnel.sh snapshot` | zapisuje bieżącą bazę jako czysty stan pokazu (`.tunnel/public.sqlite.czysta-demo`) |
| `scripts/tunnel.sh reset` | przywraca czysty stan pokazu; restartuje samą Centralę, **adres się nie zmienia** |

**Reset przed próbą.** Panel Sztabu nie ma przycisku resetu, a Centrala z tunelu działa w trybie produkcyjnym,
więc `POST /api/admin/demo/reset` zwraca 403. Raz przygotuj czysty stan (aktywowane terminale, zero transakcji)
i zapisz go: `scripts/tunnel.sh snapshot`. Przed każdą próbą uruchom `scripts/tunnel.sh reset` i wyczyść dane
strony na telefonach, żeby terminale nie wysłały starych paragonów. Poprzednia baza zostaje w
`.tunnel/public.sqlite.przed-resetem`.

## Ustawienia (zmienne środowiskowe)

| Zmienna | Domyślnie | Znaczenie |
|---|---|---|
| `API_PORT` | `3201` | port publicznej Centrali (tylko lokalnie, nie jest wystawiany) |
| `WEB_PORT` | `4273` | port PWA, na który wskazuje tunel |
| `MTARCZA_STAFF_TOKEN` | losowy, zapisany w `.tunnel/token` | kod dostępu do Panelu Sztabu |
| `MTARCZA_DB` | `.tunnel/public.sqlite` | plik bazy publicznej Centrali |

Przykład: `MTARCZA_STAFF_TOKEN='moj-dlugi-kod' WEB_PORT=4300 scripts/tunnel.sh start`

## Pliki w `.tunnel/` (ignorowane przez git)

| Plik | Zawartość |
|---|---|
| `token` | kod dostępu sztabu (stały między uruchomieniami) |
| `public.sqlite` | baza publicznej Centrali: certyfikaty, aktywacje terminali, rozliczenia |
| `url` | bieżący adres tunelu |
| `server.log`, `preview.log`, `cloudflared.log`, `build.log` | logi do diagnozy |
| `bin/cloudflared` | pobrany `cloudflared`, jeśli nie było go w systemie |

**Reset danych pokazu:** `scripts/tunnel.sh stop`, potem `rm .tunnel/public.sqlite*`, potem `scripts/tunnel.sh start`.
Telefony mają swoje dane w przeglądarce. Po resecie bazy wyczyść dane strony na telefonach (albo użyj nowego
adresu tunelu, bo nowy adres oznacza czysty stan w przeglądarce).

## Ograniczenia

- **Adres jest tymczasowy.** Zmienia się przy każdym starcie, a tunel działa tylko wtedy, gdy ten komputer
  jest włączony i ma internet. Na stały adres potrzebny jest nazwany tunel na koncie Cloudflare z własną
  domeną albo serwer (np. Oracle Cloud Always Free z Caddy).
- **Nowy adres to dla przeglądarki nowa strona.** Telefony tracą portfele i aktywacje terminali z poprzedniego
  adresu. Dlatego nie restartuj tunelu w trakcie pokazu.
- **To publiczny adres.** Każdy, kto go zna, może pobrać certyfikat testowy i włączyć `?demo=1`. Panel
  Sztabu i wydawanie kodów aktywacyjnych chroni token.
- **Klucz CA jest demonstracyjny** i leży w repozytorium. Nie używaj tego ustawienia do prawdziwych danych.
- **Quick Tunnel nie daje gwarancji dostępności.** Cloudflare przeznacza go do testów i pokazów.

## Rozwiązywanie problemów

| Objaw | Co zrobić |
|---|---|
| `Port 3201/4273 jest zajęty` | coś już działa na porcie: `scripts/tunnel.sh status` / `stop` albo ustaw `API_PORT` / `WEB_PORT` |
| `Tunel już działa` | `scripts/tunnel.sh status`; nowy start dopiero po `stop` |
| Adres nie odpowiada na tym komputerze | odczekaj kilka minut (zapamiętany wynik DNS) albo sprawdź z telefonu |
| `Blocked request. This host is not allowed` | adres spoza `*.trycloudflare.com`: zmień `allowedHosts` w skrypcie |
| `Build nie powiódł się` | zobacz `.tunnel/build.log`; najczęściej brak `npm ci` |
| Logowanie do sztabu: „Nieprawidłowy kod dostępu” | kod jest w `.tunnel/token` (albo w `MTARCZA_STAFF_TOKEN`, jeśli go ustawiono) |
| Klient: „Nieznany punkt” | terminal aktywowano po pobraniu certyfikatu: klient musi być online, żeby odświeżyć katalog |
