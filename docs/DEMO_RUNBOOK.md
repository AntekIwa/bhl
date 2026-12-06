# mTarcza — Runbook Demo Live (2 min 40 s)

> Zoptymalizowany pod 5-minutową prezentację finałową: **minimalna liczba kliknięć, 2 kliknięcia przygotowania przed wejściem na scenę, zero wpisywania 6 kodów ręcznie**.

---

## 1. Przygotowanie (T-10 min przed wejściem na scenę — ONLINE)

1. Uruchom backend i frontend produkcyjny (lub tunel HTTPS dla kamer na telefonach):
   ```bash
   npm run build
   npm run start -w @mtarcza/server   # port 3001 (token sztabu: "sztab-demo" lub MTARCZA_STAFF_TOKEN)
   npm run preview -w @mtarcza/pwa    # port 4173 (lub tunel HTTPS np. cloudflared/ngrok)
   ```
2. **Krok 1 (Terminal / laptop lub telefon kasjera):**
   - Otwórz `https://<host>/terminal?demo=1`.
   - Kliknij **„Aktywuj wszystkie punkty demo (1 klik)”** — w 1 sekundę wygeneruje prawdziwe nieeksportowalne klucze P-256 na urządzeniu i aktywuje wszystkie 6 punktów przez Centralę (`POST /api/admin/merchants/activation-codes/batch` + `/api/merchants/enroll`).
   - *(Alternatywnie dla oddzielnego telefonu apteki/sklepu: kliknij na rzutniku w `/dashboard` przycisk **„Wygeneruj kody dla wszystkich nieaktywnych”**.)*
3. **Krok 2 (Klient — telefon obywatela lub drugie okno Chrome 390×844):**
   - Otwórz `https://<host>/?demo=1`.
   - Rozwiń *Panel demo* → wybierz **Senior 65+** → kliknij **„Pobierz certyfikat”** (pobiera certyfikat + e-Receptę *Insulina 100 j.m.* + aktualny katalog terminali).
   - Przełącz profil na **Uczciwy Klient** → kliknij **„Pobierz certyfikat”**.
   - Przełącz profil na **Oszust** → kliknij **„Pobierz certyfikat”** → od razu kliknij **„Zapisz stan (snapshot)”**.
4. **Krok 3 (Sztab — rzutnik / główne okno):**
   - Otwórz `https://<host>/dashboard` → wpisz kod `sztab-demo` → potwierdź stan „Brak wykrytych nadużyć” i zielone kropki aktywnych terminali.
5. **Przełącz w tryb samolotowy** (na telefonach fizycznych lub DevTools → Network → Offline na telefonach Klienta i Terminala). *Widać czerwony badge `OFFLINE` — aplikacja ładuje się z Service Workera.*

> **Szybki powrót do czystego stanu przed kolejną próbą:** na laptopie uruchom `scripts/tunnel.sh reset` (przywraca czysty stan zapisany przez `scripts/tunnel.sh snapshot`: bez transakcji, alertów i certyfikatów obywateli, ale **z aktywowanymi kluczami terminali**, więc nie musisz aktywować punktów ponownie). Adres tunelu się nie zmienia. Na telefonach wyczyść dane strony. Panel Sztabu nie ma przycisku resetu.

---

## 2. Choreografia na scenie (2 min 40 s, główna część prezentacji)

### Scena A — Zakup w 1 klik (CUJ 1, 35 s)
1. **Terminal** (`/terminal`): wybierz *Sklep Spożywczy Kłos (Mokotów)* → kliknij chip `45 zł` → **„Wystaw kod: 45,00 PLN”**.
2. **Klient** (`/?demo=1`, profil *Uczciwy Klient*): pokaż ekran OLED `#000000` (1 główny przycisk) → **„Zapłać / Realizuj e‑Receptę”** → zeskanuj (lub wklej w fallbacku) QR #1 → pokaż *„Sklep Spożywczy Kłos · 45,00 PLN · podpis sklepu zweryfikowany ✓”* → kliknij **„Zapłać 45,00 PLN”** → pokaż QR #2 (`QrFrame` poniżej 650 B).
3. **Terminal**: **„Skanuj kod klienta”** → zeskanuj QR #2 → **ZIELONY EKRAN `ZAAKCEPTOWANO 45,00 PLN`**.

### Scena B — Klonowanie darmowej e-Recepty + prywatność RODO (CUJ 2, 45 s)
1. **Klient**: przełącz na **Senior 65+** → kliknij **„Zapisz stan (snapshot)”** (symulacja zamrożenia aplikacji przed wizytą w aptece).
2. **Terminal**: zmień punkt na *Apteka Centrum (Mokotów)* → kliknij **„e-Recepta (0 PLN)”** → **„Wystaw kod e-Recepty”**.
3. **Klient** (*Senior 65+*): zeskanuj QR #1 → **„Zatwierdź realizację”** → pokaż QR #2.
4. **Terminal** (*Apteka Centrum*): zeskanuj QR #2 → **ZIELONY EKRAN: „Wydaj: Insulina 100 j.m.”**.
5. **Kurier (tło)**: przełącz Klienta na *Uczciwy Klient* → szybki zakup `10 zł` w *Aptece Centrum* (zabiera Gossip w QR #1) → zmień Terminal na *Apteka Wola (Wola)* → zakup `10 zł` w *Aptece Wola* (QR #2 dostarcza `rx_nullifier` + zlicza przepływ `Mokotów → Wola`).
6. **Atak klonu**: przełącz Klienta na *Senior 65+* → *Panel demo* → **„Symuluj Rollback + usuń Gossip”** → próba realizacji tej samej e-Recepty w *Aptece Wola* → **CZERWONY EKRAN `RX_ALREADY_DISPENSED`!**

### Scena C — Podwójne wydanie: złapane offline + rozliczone online (CUJ 3 + CUJ 4, 50 s)
1. **Terminal**: *Sklep Spożywczy Kłos* → `80 zł`. **Klient** (*Oszust*, snapshot już zapisany): płaci `80,00 PLN` → **ZIELONY EKRAN**.
2. **Kurier** (*Uczciwy Klient*): szybki zakup w *Kłosie* → przejście do *Piekarni Róg* → szybki zakup (przenosi Gossip).
3. **Atak Rollback w Piekarni Róg**: **Oszust** robi **„Symuluj Rollback + usuń Gossip”** → próbuje zapłacić `80,00 PLN` w *Piekarni Róg* → **CZERWONY EKRAN `FORK_DETECTED`!**
4. *(Opcjonalnie szybki CUJ 4 jeśli starczy czasu — 15 s)*: Oszust robi Rollback i płaci `80 zł` w *Punkcie Wody (Wola)*, gdzie nikt nie doniósł Gossipu → przechodzi offline.
5. **Powrót sieci**: wyłącz tryb samolotowy → na każdym sklepie kliknij **„Synchronizuj z Centralą”** → przełącz rzutnik na **`/dashboard`** → pokaż:
   - KPI funduszu gwarancyjnego,
   - alert **⛔ KRYTYCZNE: Podwójne wydanie — Oszust + konto `PL-DEMO-0003-FRAUD` + dowód 2 podpisanych paragonów**,
   - alert **Sklonowana e-Recepta** (ślepy hash, **zero** słowa „Insulina” na ekranie Sztabu!),
   - zużycie per dzielnica i przepływ **Mokotów → Wola**.

---

## 3. Plan awaryjny (gdy brak Wi-Fi na sali lub nie działa kamera)

- **Brak Wi-Fi na sali:** uruchom serwer lokalnie na laptopie (`127.0.0.1:3001` + `4173`) — całe demo (2 okna przeglądarki lub 2 profile Chrome obok siebie) działa lokalnie bez internetu, a tryb samolotowy symulujesz przez Chrome DevTools → Network → Offline.
- **Brak HTTPS / ciemno na sali dla kamery:** w `QrDisplay` i `QrScanner` zawsze działa rozwijany fallback **„Skopiuj / Wklej kod tekstowy `MT1:...`”** (1 klik kopiuj, 1 klik wklej).
- **W razie pomyłki w kolejności na scenie:** uruchom `scripts/tunnel.sh reset` w terminalu laptopa (kilka sekund) lub miej otwartą w tle gotową kartę z nagranym 60-sekundowym backupem wideo.
