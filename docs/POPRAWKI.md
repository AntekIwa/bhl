# Poprawki: automatyczna synchronizacja terminala, blokada wygaszania ekranu, wibracja przy wyniku

Trzy poprawki z listy „przed oddaniem”, istotne dla kryteriów *odporność* (synchronizacja po odzyskaniu łącza)
oraz *design i łatwość interakcji* (obsługa w kolejce, bez dodatkowych kliknięć).

---

## 1. Automatyczna synchronizacja terminala z Centralą

### Problem

Terminal wysyłał paragony do Centrali (`POST /api/sync`) tylko po kliknięciu „Synchronizuj z Centralą”.
W kryzysie kasjer nie pamięta, kiedy wróciła sieć, a wtedy:

- sztab widzi nieaktualny obraz sytuacji;
- Centrala później wykrywa podwójne wydania i klony e-Recept;
- sklepy później dostają wypłaty.

### Rozwiązanie

Terminal sam wysyła niewysłane paragony i przepływy między dzielnicami, gdy spełnione są **wszystkie** warunki:

| Warunek | Po co |
|---|---|
| punkt jest aktywowany na tym telefonie | tylko aktywny terminal ma klucz do podpisania paczki |
| przeglądarka jest online | bez sieci próba nie ma sensu |
| widoczny jest formularz i nie trwa żadna akcja kasjera | nie ścigamy się z zapisem nowej transakcji (kod QR, skanowanie, ekran wyniku) |
| jest co wysłać: paragony albo przepływy | brak zbędnego ruchu i zużycia baterii |

Wysyłka uruchamia się:

- **około 2 s po powrocie sieci** (zdarzenie `online`);
- **po każdym kliencie**, czyli po „Następny klient”, z tym samym opóźnieniem; kasjer zdąży w tym czasie zacząć
  następną transakcję;
- **co 30 s ponawia**, dopóki zostały niewysłane dane. `navigator.onLine` bywa „online” bez faktycznego dostępu
  do Centrali, np. przy zapchanej sieci komórkowej.

Zachowanie w interfejsie:

- **Sukces:** pod przyciskiem pojawia się szara linia „Zsynchronizowano automatycznie o HH:MM” oraz dotychczasowe
  podsumowanie (przyjęte, duplikaty, forki, klony e-Recept).
- **Błąd automatu:** linia „Automatyczna synchronizacja: próba o HH:MM nieudana, ponowię”. Nie ma czerwonego
  paska błędu, a przyciski pozostają aktywne, więc kasjer obsługuje dalej.
- **Przycisk „Synchronizuj z Centralą” zostaje** jako ręczny zapas. Jego błędy są pokazywane jak dotychczas.
- Automat i przycisk nigdy nie wysyłają jednocześnie. Gdyby jednak doszło do powtórzenia, Centrala i tak
  ignoruje duplikaty (idempotentny `tx_hash` i `upload_hash`).

### Naprawiony przy okazji wyścig zapisu stanu

Po udanej wysyłce terminal zapisywał **cały** swój stan na nowo, z wyzerowanymi licznikami przepływów, w wersji
odczytanej przed wysyłką. Jeśli w czasie wysyłki kasjer wystawił kod (zapis `pendingRequest`) albo doszło nowe
przejście między dzielnicami, zapis po synchronizacji mógł:

- skasować wystawiony kod, przez co skan paragonu klienta kończył się błędem;
- zgubić przepływy, które nie zostały jeszcze wysłane.

Błąd istniał już przy ręcznej synchronizacji. Przy automatycznej byłby częstszy.

Poprawka:

- nowa funkcja `markSyncedDelta` w `storage/db.ts` działa w **jednej transakcji IndexedDB** na najświeższym
  stanie z bazy. Oznacza wysłane paragony, od liczników przepływów **odejmuje dokładnie to, co wysłano**, a resztę
  stanu (kod w toku, CRDT) zostawia bez zmian;
- funkcja wysyłająca czyta stan i rejestr z IndexedDB w chwili wysyłki, a nie ze stanu ekranu, więc nie wyśle
  nieaktualnych danych;
- na czas wysyłki przycisk „Wystaw kod” jest blokowany, typowo na ułamek sekundy;
- jeśli kasjer w trakcie wysyłki przełączy punkt sprzedaży, wynik nie trafia do widoku innego punktu.

---

## 2. Ekran nie gaśnie przy kodzie QR

### Problem

Klient czeka w kolejce z kodem QR na ekranie, a kasjer celuje kamerą. Telefon po 30–60 s wygasza ekran. Kod znika,
trzeba odblokować telefon i znów go pokazać, czyli dodatkowe kliknięcia w stresie i przy kasie.

### Rozwiązanie

Nowy hook `useWakeLock(active)` w `lib/hooks.ts` korzysta ze **Screen Wake Lock API**
(`navigator.wakeLock.request("screen")`):

- blokada działa **tylko** na ekranach, które jej potrzebują:
  - `QrDisplay`: kod klienta (QR #2) i kod sklepu (QR #1);
  - `QrScanner`: podgląd kamery przy skanowaniu;
- po wyjściu z tych ekranów blokada jest zwalniana, więc ekran główny, formularze i ekrany wyniku gasną normalnie
  (oszczędzanie baterii na OLED);
- przeglądarka sama zdejmuje blokadę, gdy karta schodzi w tło, więc po powrocie do aplikacji hook prosi o nią
  ponownie;
- jeśli przeglądarka nie obsługuje API albo odmówi (np. tryb oszczędzania baterii), hook nic nie robi i nie zgłasza
  błędu. Ekran wtedy po prostu gaśnie jak wcześniej.

Wymagania: bezpieczny kontekst (HTTPS lub `localhost`). Spełnia go zarówno tunel Cloudflare, jak i `adb reverse`.

## 3. Wibracja i dźwięk przy wyniku na terminalu

### Problem

Kasjer w hałasie i stresie nie zawsze patrzy w ekran, a zielony i czerwony ekran wyniku to jedyny sygnał.

### Rozwiązanie

`signalResult(ok)` w `lib/feedback.ts` jest wywoływane raz, w chwili pokazania wyniku transakcji:

| Wynik | Wibracja | Dźwięk |
|---|---|---|
| zaakceptowano | jeden krótki impuls (80 ms) | jeden wysoki, krótki ton |
| odrzucono | trzy długie impulsy (3 × 300 ms) | dwa niskie tony |

Wzory są celowo nie do pomylenia. Brak Vibration API (iOS), brak Web Audio albo zablokowany dźwięk
nie zgłaszają błędu: zostaje sam ekran wyniku.

---

## Testy

| Test | Co sprawdza |
|---|---|
| `apps/pwa/test/terminalSync.test.ts` (3) | decyzja automatu: wysyła tylko, gdy terminal jest aktywny, online i bezczynny oraz ma niewysłane dane |
| `apps/pwa/test/db.test.ts`, „markSyncedDelta…” | odejmowane są tylko wysłane przepływy; kod w toku i przejścia dodane w trakcie wysyłki zostają |
| `apps/pwa/test/feedback.test.ts` (3) | różne wzory wibracji; brak API lub błąd audio nie przerywa obsługi |
| `tests/e2e/terminal-resilience-and-feedback.spec.ts` (2) | ponowienie przy niedostępnej Centrali bez duplikatów; Wake Lock tylko przy QR i skanerze; wibracja przy akceptacji i odrzuceniu |
| `tests/e2e/multi-phone-cuj.spec.ts`, test 4 | synchronizacja bez klikania po powrocie sieci |
| E2E w przeglądarce, 19 sprawdzeń | scenariusze poniżej |

Scenariusze E2E (headless Chromium, prawdziwe UI i Centrala):

1. Transakcja z terminalem i klientem offline. Paragon czeka („1 do synchronizacji”) i nic nie jest wysyłane.
2. Terminal wraca online. Synchronizacja następuje **bez klikania, po ~2,3 s**, a Centrala ma paragon w telemetrii
   sztabu.
3. Sieć jest, ale Centrala nie odpowiada. Pojawia się cichy komunikat „ponowię”, bez czerwonego paska, a kasjer
   obsługuje dalej. Po przywróceniu Centrali ponowienie wysyła paragon. Centrala ma oba paragony, bez duplikatów.
4. Blokada wygaszania:
   - jest aktywna przy QR #1 na terminalu, w skanerze klienta i przy QR #2 klienta;
   - jest zwalniana po „Wróć” lub „Gotowe” i na ekranie wyniku;
   - na ekranie głównym nie ma blokady.

Regresja: pełne demo CUJ 1–4 przechodzi 26/26, typecheck jest czysty, testy jednostkowe PWA 32/32, brak błędów
w konsoli.

Ograniczenie testu: przeglądarka bez ekranu nie ma czego wygaszać. Sprawdzane jest więc, **kiedy** aplikacja prosi
o blokadę i kiedy ją zwalnia. Faktyczne niegaśnięcie ekranu warto potwierdzić na telefonie: pokaż kod QR
i odczekaj dłużej niż ustawiony czas wygaszania.

---

## Zmienione pliki

| Plik | Zmiana |
|---|---|
| `apps/pwa/src/lib/terminalSync.ts` (nowy) | `shouldAutoSync` (decyzja), `syncTerminal` (wysyłka ze świeżego stanu), stałe opóźnień |
| `apps/pwa/src/pages/TerminalPage.tsx` | automat (opóźnienie, ponawianie, blokada podwójnej wysyłki), linia statusu, blokada „Wystaw kod” w trakcie wysyłki |
| `apps/pwa/src/storage/db.ts` | `markSyncedDelta`: zapis po synchronizacji w jednej transakcji, bez nadpisywania stanu |
| `apps/pwa/src/lib/hooks.ts` | `useWakeLock(active)` |
| `apps/pwa/src/components/QrDisplay.tsx`, `QrScanner.tsx` | włączenie blokady wygaszania |
| `apps/pwa/src/lib/feedback.ts` (nowy) | wibracja i ton wyniku |
| `apps/pwa/test/terminalSync.test.ts`, `feedback.test.ts` (nowe), `apps/pwa/test/db.test.ts` | testy jednostkowe |
| `tests/e2e/terminal-resilience-and-feedback.spec.ts` (nowy) | testy E2E |

## Jak sprawdzić ręcznie

1. Uruchom `scripts/tunnel.sh start --build` (patrz `setup.md`) i aktywuj terminal kodem ze sztabu.
2. Na telefonie terminala włącz tryb samolotowy i obsłuż klienta. W „Stanie lokalnym terminala” widać
   „1 do synchronizacji”.
3. Wyłącz tryb samolotowy i nic nie klikaj. Po kilku sekundach pojawia się „Zsynchronizowano automatycznie o …”,
   a paragon jest widoczny w Panelu Sztabu.
4. Na telefonie klienta pokaż kod QR i odczekaj dłużej niż czas wygaszania ekranu. Ekran pozostaje włączony.
