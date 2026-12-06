# Wnioski z symulacji klientów na działającej aplikacji

Symulacje z 6.12.2026, uruchomione skryptem [`scripts/simulate-clients.ts`](./scripts/simulate-clients.ts) na działającej
Centrali (instancja z `scripts/tunnel.sh`). W odróżnieniu od modelu Monte Carlo z [`simulation/wnioski.md`](./simulation/wnioski.md)
tu działa **prawdziwy kod aplikacji**:
- podpisy ECDSA i dwa kody QR z `@mtarcza/core`;
- gossip z limitem 160 B na paczkę;
- certyfikaty wydawane przez API Centrali;
- rozliczenie przez `POST /api/sync`;
- wynik w Panelu Sztabu.

Zapisane przebiegi (baza Centrali po symulacji + tabela `symulacja_przebieg` z parametrami i wynikami):
`simulation/bazy/bazowa.sqlite`, `simulation/bazy/pesymistyczna.sqlite`, `simulation/bazy/seryjna.sqlite`.

---

## 1. Najważniejsze wnioski

1. **Centrala wykrywa 100% nadużyć po powrocie sieci, we wszystkich scenariuszach.** Każde podwójne wydanie trafia do
   panelu z parą podpisanych paragonów i kontem do windykacji, każda sklonowana e-Recepta jako alert bez danych pacjenta.
   **Zero fałszywych alarmów:** liczba alertów zgadza się co do sztuki z liczbą ataków.
2. **Ochrona przy kasie nie łapie pierwszego ataku, tylko zatrzymuje oszusta seryjnego.** Seryjny złodziej wykonuje
   średnio **4,7 udanego ataku**, zanim pierwszy terminal go zablokuje (Monte Carlo: ok. 4,8). Po pierwszej blokadzie
   flaga FORK krąży z najwyższym priorytetem i zatrzymuje go w **73% kolejnych prób**, mimo że zmienia dzielnicę.
3. **Oszust jednorazowy (1–2 ataki) prawie zawsze przechodzi offline.** W scenariuszu bazowym 0 z 30 podwójnych wydań
   zablokowano przy kasie. Takiego oszusta łapie dopiero Centrala, a straty pokrywa fundusz i windykacja.
4. **e-Recepty są chronione lepiej niż pieniądze.** Wpisy o wydanych receptach mają w paczce QR pierwszeństwo przed
   zwykłymi portfelami: kloner jest blokowany średnio po **2,2** próbach, a po pierwszej blokadzie w **97%** przypadków.
5. **Najsłabszy punkt to mały ruch i wielu oszustów naraz.** W scenariuszu pesymistycznym przy kasie zatrzymano tylko
   14% podwójnych wydań, a **94 leki wydano drugi raz**. Pieniądze da się odzyskać windykacją, wydanego leku nie.

---

## 2. Scenariusze i wyniki

Wspólne dla wszystkich:
- **Teren:** 18 punktów w 6 dzielnicach Warszawy, w każdej apteka.
- **Klienci:** 1000 uczciwych klientów, część z darmową e-Receptą realizowaną raz w swojej dzielnicy.
- **Limity:** 300 zł na portfel, 80 zł na zakup.
- **Atak:** oszust po pierwszym zakupie cofa aplikację (Rollback) i płaci tymi samymi 80 zł gdzie indziej. Kloner robi to samo z e-Receptą.
- **Powtarzalność:** stałe ziarno losowania `2026`.

| Parametr | Bazowy (`base`) | Seryjny złodziej (`serial`) | Pesymistyczny (`pessimistic`) |
|---|---|---|---|
| Zakupy na uczciwego klienta | 4 | 4 | 2 (mały ruch) |
| Oszuści × ataki na oszusta | 15 × 2 | 10 × 24 | 80 × 5 |
| Klonerzy × klony na klonera | 10 × 2 | 5 × 10 | 40 × 4 |
| Oszust zmienia dzielnicę po ataku | nie | tak | tak |

### Wyniki

| | Bazowy | Seryjny złodziej | Pesymistyczny |
|---|---|---|---|
| Transakcje przyjęte offline | 4 063 (99 556 zł) | 4 126 (105 028 zł) | 2 558 (80 234 zł) |
| Podwójne wydania: próby | 30 | 240 | 400 |
| — zablokowane przy kasie | **0 (0%)** | **141 (59%)** | **56 (14%)** |
| — przeszły offline (do windykacji) | 30 (2 400 zł) | 99 (7 920 zł) | 344 (27 520 zł) |
| Klony e-Recept: próby | 20 | 50 | 160 |
| — zablokowane przy kasie | 12 (60%) | 38 (76%) | 66 (41%) |
| — leki wydane drugi raz | 8 | 12 | **94** |
| Wykryte w Centrali | 30/30 forków, 10/10 recept | 240/240, 5/5 | 400/400, 40/40 |
| Oszuści z alertem w panelu | 15/15 | 10/10 | 80/80 |
| Fałszywe alarmy | 0 | 0 | 0 |
| Fundusz gwarantuje (paragony w forkach) | 3 600 zł (3,6% obrotu) | 8 720 zł (8,3%) | 33 920 zł (42%) |
| Przejścia między dzielnicami | 1 074 | 1 069 | 320 |

„Fundusz gwarantuje” to wszystkie paragony z grup podwójnego wydania, razem z pierwszym, uczciwym zakupem oszusta.
Do windykacji idą tylko ataki („przeszły offline”).

### Seryjność: ile ataków przechodzi przed pierwszą blokadą

Mierzone w scenariuszu `serial`:

| | Oszuści | Klonerzy recept |
|---|---|---|
| Zablokowani przy kasie co najmniej raz | 10/10 | 5/5 |
| Średnio udanych ataków przed pierwszą blokadą | 4,7 | 2,2 |
| Po pierwszej blokadzie: zablokowane / przeszły | 141 / 52 (73% blokad) | 38 / 1 (97% blokad) |
| Średnia strata na złodzieja | 792 zł (bez ochrony offline: 1 920 zł, **−59%**) | — |

### Eksperymenty kontrolne (instancja testowa, scenariusz bazowy)

| Wariant | Podwójne wydania | Zablokowane przy kasie |
|---|---|---|
| bazowy, z e-Receptami | 30 | 0 |
| bez e-Recept | 30 | 1 |
| bez e-Recept, 8 ataków na oszusta | 105 | 46 (44%) |

O skuteczności blokady przy kasie decyduje przede wszystkim **liczba ataków jednego oszusta**. Wpisy o receptach tylko
nieznacznie wypierają wpisy o portfelach.

---

## 3. Dlaczego pierwszy atak przechodzi

1. **Paczka gossip jest mała:** 160 B w kodzie QR, po odjęciu podpisu 84 B (`GOSSIP_BATCH_MAX_RAW_BYTES`), czyli 2–3 wpisy
   o portfelach.
2. **Kolejność wpisów** (`packages/core/src/crdt.ts`):
   - najpierw portfele z flagą FORK;
   - potem wydane recepty;
   - na końcu zwykłe portfele, od najnowszych.

   Informację o zakupie oszusta wynosi tylko kilku klientów tuż po nim, potem wypierają ją nowsze transakcje.
3. **Ostrzeżenie musi trafić do sklepu, do którego idzie oszust,** i to przed nim. Przy 18 punktach i 1000 aktywnych
   portfeli zdarza się to rzadko. Wyjątek: oszust wraca do sklepu, który już go obsłużył (terminal pamięta jego zakup).
4. **Kula śnieżna:** gdy którykolwiek terminal wykryje fork, portfel dostaje flagę FORK i jedzie w każdym kodzie QR
   z najwyższym priorytetem. Stąd 4,7 udanego ataku na początku i 73% blokad potem.

Przy mniejszej sieci blokada działa wcześniej. W pierwszym przebiegu na 6 punktach (200 klientów, 5 oszustów)
zablokowano przy kasie 3 z 10 podwójnych wydań.

---

## 4. Co to znaczy dla prezentacji i Q&A

- **Mówić:** „Każde nadużycie wykrywamy po powrocie sieci, z dowodem i kontem do windykacji. Oszusta seryjnego
  zatrzymujemy już offline: po kilku próbach blokują go kolejne sklepy, także w innych dzielnicach.”
- **Nie mówić:** „Blokujemy podwójne wydanie przy kasie”. Pierwszy atak zwykle przechodzi.
- **Recepty:** „Sklonowaną receptę blokujemy szybciej niż pieniądze, średnio po 2 próbach, bo recepty mają pierwszeństwo
  w kodzie QR.”
- **Uczciwie o słabości:** przy małym ruchu i wielu oszustach naraz offline łapiemy mniejszość ataków. Dla leków to
  realne ryzyko, bo wydanego leku nie odzyskamy. To samo pokazał model Monte Carlo dla nocy (`simulation/wnioski.md`, S3).
- **Liczba z prezentacji (−94% straty)** dotyczy modelu Monte Carlo i porównania z brakiem jakiejkolwiek synchronizacji.
  Na prawdziwym kodzie, w scenariuszu seryjnym, strata na złodzieja spada o 59%. Obie liczby warto znać, gdy jury zapyta.

---

## 5. Możliwe usprawnienia (po hackathonie)

| Pomysł | Efekt | Koszt |
|---|---|---|
| Losowy wybór zwykłych wpisów w paczce zamiast samych najnowszych | dłużej żyjąca informacja o każdym portfelu | mała zmiana w `crdt.ts`, do sprawdzenia symulacją |
| Większa paczka przez BLE lub Wi-Fi Direct w aplikacji natywnej | więcej wpisów na kontakt, szybsza blokada | aplikacja natywna |
| Niższy limit offline w nocy i przy małym ruchu | mniejsza strata, gdy gossip nie działa | konfiguracja limitów |
| Leki deficytowe tylko w aptece „macierzystej” pacjenta lub z dodatkowym potwierdzeniem | klon recepty nie przejdzie w innej aptece | zmiana procesu, gorsza dostępność |
| Limit na osobę w Centrali (opcja 3a z `loka.md`) | wykrycie nadużyć przez wiele portfeli jednej osoby | jedno zapytanie SQL + alert |

---

## 6. Ograniczenia tych symulacji

- **Jeden przebieg na scenariusz** (stałe ziarno), bez przedziałów ufności. Monte Carlo z `simulation/` liczy 100 powtórzeń.
  Przy małej liczbie oszustów wynik offline się waha: inny przebieg bazowy dał 4 blokady zamiast 0.
- **Uproszczony ruch:**
  - kolejność klientów jest losowa;
  - klient przechodzi między sklepami natychmiast;
  - czas symulowany płynie po 3 s na transakcję;
  - nie ma modelu pory dnia ani odległości.
- **Gossip tylko przez kody QR przy kasie** (bez BLE), tak jak w aplikacji.
- **Oszust jest prosty:** zawsze wydaje 80 zł i nie omija celowo sklepów, które mogą o nim wiedzieć.
- **e-Recepty symulowanych pacjentów** podpisuje klucz CA tej samej Centrali, a nie system e-Recept.
- **Bez awarii:** nie ma zgubionych telefonów ani nieudanych skanów. Terminale synchronizują się bez błędów sieci.

---

## 7. Jak odtworzyć

```bash
npm run build
scripts/tunnel.sh start        # albo własna instancja Centrali: --base, --db, --token
npx tsx scripts/simulate-clients.ts --scenario base        --save simulation/bazy/bazowa.sqlite
npx tsx scripts/simulate-clients.ts --scenario serial      --save simulation/bazy/seryjna.sqlite
npx tsx scripts/simulate-clients.ts --scenario pessimistic --save simulation/bazy/pesymistyczna.sqlite
```

Każdy przebieg robi kopię bazy przed startem i aktywuje terminale wszystkich punktów kluczami symulacji. Telefony kasjerów
trzeba potem aktywować ponownie. Przed kolejnym przebiegiem przywróć czystą bazę, inaczej wyniki się zsumują.

Wyniki z zapisanej bazy:

```bash
node -e 'const {DatabaseSync}=require("node:sqlite"); const db=new DatabaseSync("simulation/bazy/seryjna.sqlite"); console.log(db.prepare("SELECT * FROM symulacja_przebieg").get())'
```
