# mTarcza — Prezentacja Finałowa (5 slajdów · 5 minut · Demo-First)

> **Format:** 5 slajdów dokładnie na **5:00 min**, z czego **2 min 40 s (ponad połowa czasu!) to klikanie na żywo w działającej aplikacji offline**.
> **Zasada uczciwości:** zero obietnic bez pokrycia w kodzie — jawnie rozróżniamy nasz 24h prototyp PWA (statyczny QR `<= 650 B`, portfele + e‑Recepty + przepływy 1-skokowe) od modelu docelowego (natywny mObywatel po BLE/NFC + `CompactForkProof`).

---

## Rozkład czasu (5:00)

| Slajd | Czas | Od–Do | Rola |
| --- | --- | --- | --- |
| **Slajd 1** | 40 s | `0:00 – 0:40` | Problem (Hiszpania 2025 + polska luka e‑Recept P1) |
| **Slajd 2** | 45 s | `0:40 – 1:25` | Ograniczenia (CAP) + Architektura Dwóch Portfeli & Piggyback Gossip |
| **Slajd 3** | **2 min 40 s** | `1:25 – 4:05` | **LIVE DEMO (główna część: klikanie w aplikacji 100% offline + powrót sieci)** |
| **Slajd 4** | 35 s | `4:05 – 4:40` | Twarde wyniki symulacji (`-94%` strat, 0% drenażu baterii w tle) |
| **Slajd 5** | 20 s | `4:40 – 5:00` | Droga do produkcji (COI/mObywatel, KIR, Program 2027–2031) & podsumowanie |

---

## Slajd 1 (`0:00 – 0:40`, 40 s): Gdy gaśnie sieć, w 1. minutę stają kasy i apteki

**Na slajdzie:**
- **Hiszpania i Portugalia, 28 kwietnia 2025:** >50 mln ludzi bez prądu przez 10–16 h. W minutę padły płatności kartą, Bizum i bankomaty; przed otwartymi punktami stanęły kolejki, a sieci straciły dziesiątki mln EUR na zepsutej żywności (*Asedas*).
- **Polska luka dziś (e‑Recepty P1):** Gdy apteka traci dostęp do systemu P1, pacjent podpisuje **papierowe oświadczenie pod rygorem karnym**. Apteka nie ma **żadnej** technicznej blokady przed wykupieniem tego samego darmowego leku 65+ (np. insuliny za 0 zł) w pięciu aptekach naraz.
- **Nasza teza:** Nie budujemy nowej aplikacji do pobrania *w trakcie* kryzysu — uzbrajamy **13,5 mln Polaków przez aktualizację mObywatela** przed kryzysem.

**Tekst mówcy (~90 słów):**
> „28 kwietnia 2025 roku w Hiszpanii i Portugalii ponad 50 milionów ludzi straciło prąd. W pierwszą minutę przestały działać karty, BLIK-owy Bizum i bankomaty — ludzie nie mieli gotówki, a sklepy wyrzuciły towar wart dziesiątki milionów euro. W Polsce dochodzi jeszcze jedna krytyczna luka: gdy podczas blackoutu apteka traci łączność z systemem e-zdrowia P1, pacjent podpisuje zwykłą kartkę papieru. Zero technicznej kontroli przed wykupieniem darmowej insuliny w pięciu aptekach. Zbudowaliśmy **mTarczę** — offline-first moduł kryzysowy dla mObywatela.”

---

## Slajd 2 (`0:40 – 1:25`, 45 s): Świadome trade-offy (CAP) i „Dwa Portfele” w Piggyback Gossip

**Na slajdzie:**
- **Czego fizycznie się nie da:** Przy 100% odcięciu od sieci nie ma 0,00% oszustw przy 100% dostępności — a losowe skanowanie BLE na ulicy zjada **11% baterii w 10 h** i jest blokowane przez **iOS**.
- **Nasz wybór — `VERTEX_ONLY` Gossip przy kasie:** 0% zużycia baterii w tle, zwykły smartfon jako terminal sklepu (bez kupowania POS-ów).
- **Dwa Portfele w kopercie Protobuf (`SignedEnvelope` + ECDSA P-256, ramka `<= 650 B`):**
  1. **Portfel Pieniędzy:** 7-dniowy certyfikat (1 główny telefon/PESEL, limit 80 zł/tx, 300 zł/portfel, powiązany z kontem bankowym).
  2. **Portfel e‑Recept:** synchronizuje wyłącznie **8-bajtowy ślepy hash (`rx_nullifier`)** — **zero nazw leków i PESEL-u**, a blokuje klonowanie recept 0 zł!

**Tekst mówcy (~100 słów):**
> „W sieci całkowicie odciętej od internetu nie da się mieć jednocześnie 0% oszustw i 100% dostępności. Odrzuciliśmy też losowe mijanki Bluetooth na ulicy, bo zjadają baterię i nie działają w tle na iOS. Zamiast tego wybraliśmy **Piggyback Gossip wyłącznie przy kasie**. W 650-bajtowej ramce Protobuf mieszczą się Dwa Portfele: **Portfel Pieniędzy** z limitem 80 zł na transakcję i **Portfel e‑Recept**, gdzie między sklepami lata wyłącznie 8-bajtowy ślepy hash recepty — zero danych medycznych. Zobaczmy to na żywo w 100% offline.”

---

## Slajd 3 (`1:25 – 4:05`, 2 min 40 s): LIVE DEMO — Klikanie w aplikacji (100% Offline!)

> **Układ na ekranie:** po lewej **Klient** (`/?demo=1`), w środku **Terminal** (`/terminal?demo=1`) — oba w trybie **OFFLINE** (czerwony badge `OFFLINE`, Service Worker), po prawej/na końcu **Sztab** (`/dashboard`).

**Choreografia klikania krok po kroku:**
1. **[0:25] CUJ 1 — Zakup w trybie samolotowym (`Uczciwy Klient` + `Sklep Spożywczy Kłos`):**
   - Terminal: wybierz *Sklep Spożywczy Kłos* → kliknij chip `45 zł` → **„Wystaw kod: 45,00 PLN”**.
   - Klient (czysty OLED `#000000`): kliknij **„Zapłać / Realizuj e‑Receptę”** → skan/wklejenie QR #1 → pokaż *„podpis sklepu zweryfikowany ✓”* → **„Zapłać 45,00 PLN”**.
   - Terminal: **„Skanuj kod klienta”** → QR #2 → **ZIELONY EKRAN `ZAAKCEPTOWANO 45,00 PLN`**.
2. **[0:50] CUJ 2 — Klon darmowej e‑Recepty (`Senior 65+`, Insulina 0 zł):**
   - Klient: przełącz profil na **Senior 65+** → *Panel demo* → **„Zapisz stan (snapshot)”**.
   - Terminal: zmień na *Apteka Centrum* → **„e-Recepta (0 PLN)”** → **„Wystaw kod e-Recepty”**.
   - Klient (*Senior*): skan QR #1 → **„Zatwierdź realizację”** → Terminal skanuje QR #2 → **ZIELONY EKRAN: „Wydaj: Insulina 100 j.m.”**.
   - *Kurier (`Uczciwy Klient`)*: szybka transakcja `10 zł` w *Aptece Centrum* (zabiera ślepy hash) → Terminal zmiana na *Apteka Wola* → szybka transakcja `10 zł` (QR #2 przekazuje hash i przepływ `Mokotów → Wola`).
   - *Atak klonu*: **Senior** → **„Symuluj Rollback + usuń Gossip”** → próba realizacji tej samej e‑Recepty w *Aptece Wola* → **CZERWONY EKRAN `RX_ALREADY_DISPENSED`!**
3. **[0:45] CUJ 3 + CUJ 4 — Double-spend, powrót sieci i Sztab:**
   - Klient (*Oszust*, snapshot zapisany): płaci `80 zł` w *Sklepie Kłos* → **ZIELONY EKRAN**.
   - Kurier (*Uczciwy Klient*): zakup w *Kłosie* → zakup w *Piekarni Róg*.
   - **Oszust** robi Rollback i próbuje zapłacić `80 zł` w *Piekarni Róg* → **CZERWONY EKRAN `FORK_DETECTED`!**
   - Wyłącz tryb offline → w Terminalach kliknij **„Synchronizuj z Centralą”** → otwórz **`/dashboard`** → pokaż:
     - alert **⛔ Podwójne wydanie — Oszust + konto `PL-DEMO-0003-FRAUD` + dowód 2 podpisanych paragonów**,
     - alert **Sklonowana e‑Recepta** (tylko ślepy hash — **zero słowa „Insulina”** na ekranie Sztabu!),
     - zużycie per dzielnica + przepływ **Mokotów → Wola**.

---

## Slajd 4 (`4:05 – 4:40`, 35 s): Twarde wyniki symulacji (Monte Carlo, n=100, limit 300 zł)

**Na slajdzie (prawdziwe wykresy z `simulation/results_limit_300/analysis/`):**
- **`-94,2%` strat z oszustw** już w najmniejszym wariancie przy kasie (`2 893 zł → 167 zł` na oszusta w S1; `0` fałszywych blokad uczciwych klientów).
- **Dlaczego odrzuciliśmy uliczne BLE:** BLE 40 mA zjada **+11,1 p.p. baterii** każdemu z ~2 000 uczciwych ludzi i urywa **35,8%** paczek.
- **Model docelowy vs 24h MVP:** Symulator bada docelowy transport BLE natywnego mObywatela (800 B–4 KB + 12 B rekord braków, który przy 1 punkcie Starlink daje widoczność 93–100% sklepów po 5 h); prototyp PWA dowodzi całego kryptograficznego rdzenia na najtrudniejszym nośniku — statycznym QR `<= 650 B`.

**Tekst mówcy (~80 słów):**
> „Sprawdziliśmy ten model w symulacji Monte Carlo na mieście 2 000 klientów i 40 punktów. Już paczka 800 bajtów przy kasie ścina straty z oszustw o **94,2%**, przy **zerze** fałszywych blokad. Widać też, dlaczego odrzuciliśmy losowe mijanki Bluetooth na ulicy: oszczędzają trochę strat, ale kosztują ponad 11% baterii u każdego uczciwego użytkownika. Uczciwie zaznaczamy: symulator modeluje docelowe BLE z polem braków towarów, a nasz prototyp PWA pokazuje pełną kryptografię i CRDT na najtrudniejszym nośniku — kodzie QR.”

---

## Slajd 5 (`4:40 – 5:00`, 20 s): Realna droga do produkcji (bez mitu „zero kosztów”)

**Na slajdzie:**
- **Integracja z istniejącą infrastrukturą:** moduł w **mObywatelu (COI)** + weryfikacja kont bankowych (**mojeID / KIR**) + apteki przez rejestr **P1/CeZ**.
- **Ewolucja z MVP do produkcji:**
  - Katalog kluczy (~7 MB binarnie) → **130-bajtowy certyfikat terminala w QR/BLE** (zero problemu „kury i jajka”, wiele kas w sklepie).
  - Statyczny QR `650 B` → **BLE/NFC (1 tap)** + kryptograficzny **`CompactForkProof`** + **brak wypłaty przy self-forku** + **`StoreShortageRecord`** w Gossipie.
- **Finansowanie już istnieje:** *Program Ochrony Ludności i Obrony Cywilnej 2027–2031* (**102,4 mld PLN**) + wymogi **CER / NIS2**.

**Tekst mówcy (~50 słów):**
> „Nie obiecujemy zerowych kosztów utrzymania — właśnie dlatego podpinamy się pod istniejące PKI mObywatela, system mojeID oraz rejestr aptek P1. W wersji produkcyjnej zamieniamy QR na jeden dotyk BLE/NFC i dorzucamy kryptograficzny dowód forka. Finansowanie już istnieje w Programie Ochrony Ludności na lata 2027–2031. Jesteśmy gotowi na pytania.”

---

## Ściąga na 3-minutowe Q&A (Top 5 zabójczych pytań)

1. **„Na slajdzie jest Starlink i braki ze 100% sklepów, a co robi Gossip w kodzie?”**
   → *Uczciwie:* w 24h MVP Gossip przenosi portfele + `rx_nullifier` + 1-skokowe przepływy dzielnic; pole `StoreShortageRecord` z symulatora to 1 dodatkowy rekord w `mtarcza.proto`, który w produkcji leci po BLE 800 B–4 KB.
2. **„Co powstrzyma sklep przed zmową i nabiciem 500 paragonów po 80 zł?”**
   → W produkcji: (1) zero wypłaty za *self-fork* (ten sam `merchant_id` z kolidującym `tx_seq` / >300 zł), (2) limit wolumenu offline per NIP, (3) odpowiedzialność prawna firmy i konta bankowego klienta.
3. **„Skradziony terminal może wysłać fałszywy FORK i zablokować klientów!”**
   → Świadomy kompromis 650 B QR: w MVP `GossipBatch` jest podpisany kluczem terminala (audyt w Centrali po syncu); w produkcji po BLE przesyłamy `CompactForkProof` (2 podpisane nagłówki klienta — terminal nie może nikogo pomówić).
4. **„Dlaczego nie szwedzkie karty EMV offline albo gotówka?”**
   → Uzupełniamy 3 luki, których EMV i gotówka nie rozwiązują: darmowe e‑Recepty 65+ bez P1, bony gminne w punktach bez POS-ów, oraz wymiana ostrzeżeń między punktami zamiast 7 dni „ślepych wysp”.
5. **„Jak zmusić 100 tys. sklepów do aktywacji przed blackoutem i 13,5 mln ludzi do katalogu kluczy?”**
   → Rejestracja automatyczna przez P1/CeZ i KAS/agentów rozliczeniowych (nie ręcznie przez sztab), a w QR #1/BLE terminal przedstawia swój 130-bajtowy certyfikat CA zamiast 7–20 MB katalogu.
