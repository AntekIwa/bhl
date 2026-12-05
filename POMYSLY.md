# Wstępne pomysły — B#L 2026 (Ścieżka Software)

Temat: **Cyfrowa Tarcza: Systemy Odporne na Kryzys**

Poniższe propozycje zostały zaprojektowane bezpośrednio pod kryteria oceniania B#L:
- **30%** Pomysłowość i innowacyjność
- **20%** Inżynieria odpornościowa (offline-first, minimalny transfer, oszczędzanie energii)
- **20%** Praktyczne zastosowanie (pełny flow od zgłoszenia do reakcji)
- **20%** Design i UX w stresie (wysoki kontrast, minimum kliknięć)
- **10%** Kompletność i obsługa konfliktów przy synchronizacji

---

## Pomysł 1: **TarczaMesh (AegisGrid)** — Offline-First Koordynacja Zasobów + Synchronizacja bez sieci (QR / P2P) + Weryfikacja Tłumu

> **Połączenie wyzwań:** Lokalna koordynacja zasobów + Weryfikacja zagrożeń

### Na czym polega?
Aplikacja PWA (działa w przeglądarce bez instalacji ze sklepu, w pełni offline po pierwszym otwarciu) z lokalną mapą kryzysową (punkty wody, agregaty, leki, schrony, zagrożenia).

### Co daje efekt „WOW” (30% Innowacyjność)?
1. **Zero-Network Sync („Sneakernet” przez QR / P2P):** Gdy całkowicie padnie internet i GSM, dwa telefony stojące obok siebie (np. mieszkaniec i wolontariusz przy punkcie wody) mogą zsynchronizować stan mapy, skanując skompresowany **kod QR** (lub sekwencję QR) ze zmianami (delta sync w formacie binarnym / skompresowanym — kilkaset bajtów). Człowiek przemieszczający się po dzielnicy staje się „kurierem danych” (*data mule*).
2. **Automatyczne rozwiązywanie konfliktów (CRDT / LWW):** Edycje zrobione offline na różnych urządzeniach (np. jeden użytkownik zmniejsza zapas wody, drugi oznacza agregat jako zepsuty) łączą się bez utraty danych po odzyskaniu sieci lub skanie QR.
3. **Anty-panika / Quorum wiarygodności:** Każde zgłoszenie zagrożenia ma wskaźnik zaufania (np. *Niepotwierdzone* → *Potwierdzone przez 3 osoby w promieniu 200 m* → *Zweryfikowane przez służby*). Duplikaty w tym samym miejscu i czasie są automatycznie scalane w jeden incydent.

### UX i odporność (40% razem)
- **Tryb Kryzysowy OLED Black:** Czarne tło (oszczędza baterię na ekranach OLED), jaskrawe akcenty wysokiego kontrastu (żółty/czerwony/zielony), ogromne przyciski.
- **Reguła 2 kliknięć:** Zgłoszenie zagrożenia lub znalezienie najbliższej wody zajmuje maksymalnie 2 tapnięcia.
- **Licznik bajtów w UI:** Mały wskaźnik pokazujący, ile KB przesłano przy synchronizacji (świetnie wygląda na demo przed jury!).

---

## Pomysł 2: **PulseRoute** — Dynamiczna Dyspozytornia Floty i Samonaprawiający się Routing Kryzysowy

> **Wyzwanie:** Dyspozytornia floty awaryjnej i mikro-logistyka kryzysowa

### Na czym polega?
System dla sztabu kryzysowego i ekip w terenie (karetki, energetycy, dostawy paliwa/wody) działający na lokalnym grafie drogowym (offline).

### Co daje efekt „WOW” (30% Innowacyjność)?
1. **Dynamiczne wypadanie węzłów w czasie rzeczywistym:** Jeśli ekipa w terenie (lub mieszkaniec) zgłosi zalaną ulicę, zerwany most lub zwalone drzewo, graf natychmiast odcina ten odcinek i **automatycznie przelicza trasy** wszystkich pojazdów w drodze.
2. **Priorytetyzacja oparta na „czasie do krytyczności”:** Zamiast zwykłego FIFO, algorytm dysponuje flotą na podstawie pilności (np. *Szpital — paliwo w agregacie kończy się za 2h* ma wyższy priorytet niż *Punkt dystrybucji — woda kończy się za 8h*).
3. **Ultralekki tryb dla kierowcy (Low-Bandwidth Ticket):** Aplikacja kierowcy nie pobiera ciężkich kafelków mapy — dostaje minimalną paczkę wektorową / listę manewrów (< 5 KB) i buforuje raporty z trasy offline, synchronizując je przy każdym chwilowym złapaniu sygnału.

### Dlaczego mocne na hackathon?
- Bardzo wizualne demo: na jednym ekranie mapa miasta z jadącymi ekipami, klikasz „Zalej Most Poniatowskiego” i na żywo widać przeliczenie tras i zmianę kolejki dostaw do szpitali.

---

## Pomysł 3: **BunkerOS (VitaPulse)** — Cyfrowy Bliźniak i Optymalizator Czasu Przetrwania Obiektu Autonomicznego

> **Wyzwanie:** Optymalizator zużycia zasobów w obiekcie autonomicznym (szpital polowy / kampus / schron)

### Na czym polega?
System zarządzania zasobami (energia z agregatów/baterii, paliwo, woda pitna, leki/tlen) dla obiektu odciętego od sieci, który liczy **Time-to-Zero** i pomaga podejmować decyzje ratujące ciągłość działania.

### Co daje efekt „WOW” (30% Innowacyjność)?
1. **Symulator „Co jeśli?” (What-If Crisis Engine):** Suwaki i szybkie zdarzenia: *„Awaria agregatu #2”*, *„Spadek temperatury do -10°C”*, *„Napływ +50 poszkodowanych”*. Wykres przetrwania przelicza się lokalnie w milisekundach.
2. **Automatyczny Plan Oszczędzania (Smart Load Shedding):** System nie tylko pokazuje, że prąd skończy się za 11 godzin, ale generuje konkretny plan w 1 kliknięciu: *„Wyłącz ogrzewanie w strefie C i przełącz oświetlenie korytarzy na tryb 20% → zyskujesz +19 godzin pracy dla OIOM”*.
3. **Federacja obiektów (Offline Sync):** Gdy kilka schronów/szpitali złapie chwilowe łącze (lub wymieni raport), system wykrywa asymetrię (*Kampus A ma paliwo na 72h, Szpital B na 6h*) i proponuje konkretny transfer zasobów.

### Dlaczego mocne na hackathon?
- Łatwo zbudować niezwykle dopracowany, szybki, w 100% deterministyczny i działający offline produkt bez zależności od zewnętrznych API.
- Świetna narracja biznesowa/wdrożeniowa dla szpitali i uczelni (PW!).

---

## Pomysł 4: **Sito (SignalZero)** — Silnik Weryfikacji Zagrożeń i Obrazu Sytuacyjnego dla Sztabu

> **Wyzwanie:** Weryfikacja zagrożeń

### Na czym polega?
Dwuczęściowa platforma: ultralekki zgłaszacz dla obywateli (działa offline, kolejkuje zgłoszenia, kompresuje dane) + centrum dowodzenia dla sztabu, które zamienia chaos informacyjny w czytelną mapę zweryfikowanych incydentów.

### Co daje efekt „WOW” (30% Innowacyjność)?
1. **Silnik odsiewania duplikatów i fake alertów:**
   - **Clustering czasowo-przestrzenny:** 40 zgłoszeń o pożarze w promieniu 150 m z ostatnich 10 min skleja się w 1 incydent z licznikiem potwierdzeń.
   - **Scoring wiarygodności (Trust Score):** Ocenia spójność zgłoszeń (liczba niezależnych urządzeń, zgodność kategorii, wykrywanie spamu/botów/anomalii np. 20 zgłoszeń z jednego punktu w 2 sekundy).
2. **Pełny cykl „Od zgłoszenia do reakcji”:** Zgłoszenie obywatela → automatyczna deduplikacja i priorytetyzacja → zatwierdzenie przez dyspozytora → wysłanie ekipy → zmiana statusu widoczna dla mieszkańców (*„Służby w drodze”*).

---

## Porównanie pomysłów pod kątem 24h hackathonu

| Pomysł | Efekt „WOW” na demo | Trudność techniczna (24h) | Dopasowanie do Offline-First | Ryzyko |
| --- | --- | --- | --- | --- |
| **1. TarczaMesh (Offline + QR Sync + Quorum)** | Bardzo wysoki (skan QR między telefonami na żywo!) | Średnia | **10/10** | Niskie (PWA + IndexedDB + biblioteka QR) |
| **2. PulseRoute (Dynamiczny Routing Floty)** | Bardzo wysoki (mapa z zalewanymi ulicami) | Średnia/Wysoka (graf drogowy) | 8/10 | Średnie (przygotowanie grafu OSM) |
| **3. BunkerOS (Symulator Przetrwania Obiektu)** | Wysoki (wykresy Time-to-Zero + Load Shedding) | Niska/Średnia | 9/10 | Bardzo niskie |
| **4. Sito (Weryfikacja Zagrożeń + Sztab)** | Wysoki (symulacja 100 zgłoszeń + fake newsów) | Średnia | 8/10 | Niskie |

---

## Wskazówki strategiczne na zwycięstwo (Checklista pod Jury)

1. **Pokaż tryb Offline na żywo:** Podczas 5-minutowego pitchu włącz w przeglądarce tryb *Offline* (lub wyłącz Wi-Fi), dodaj dane na 2 urządzeniach / 2 oknach, a potem przywróć sieć (lub zeskanuj QR) i pokaż bezkonfliktową synchronizację. To bezpośrednio trafia w **20% (Inżynieria odpornościowa) + 10% (Kompletność i konflikty)**.
2. **Zbuduj tryb „Symulator Kryzysu / Demo Mode”:** Przycisk w rogu dla jury (lub ukryty panel), który potrafi wstrzyknąć gotowy scenariusz (np. blackout w Warszawie, 50 napływających zgłoszeń, odcięcie sieci), żeby w 5 minut pokazać cały proces od zgłoszenia do reakcji.
3. **Minimalizacja transferu i energii:** Dodaj w interfejsie realny tryb **Oszczędzania Baterii (OLED High-Contrast)** oraz metryki rozmiaru przesyłanych paczek (np. `Sync payload: 412 B`).
4. **Prosty, spójny stack na 24h:**
   - Frontend: **React + TypeScript + Vite + PWA (Service Worker)** + **IndexedDB (Dexie.js)** + opcjonalnie **Leaflet / MapLibre** (z cache'owaniem kafelków lub lekkim SVG/Canvas).
   - Backend (do synchronizacji po odzyskaniu sieci): **Node.js (Fastify/Express)** lub **Python (FastAPI)** + SQLite (lekki, zero konfiguracji).
   - Synchronizacja: Prosty **CRDT / Vector Clock / LWW-Map** (łatwe do zaimplementowania, wytłumaczenia jury i udokumentowania w README).
