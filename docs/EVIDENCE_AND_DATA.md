# Ściągawka Twardych Danych i Źródeł (Evidence Sheet)

> Zbiór wyłącznie zweryfikowanych danych i raportów do cytowania na prezentacji i Q&A (zero wymyślonych statystyk).

---

## 0. Przykłady na slajdzie 2 (Polska i awaria płatności bez blackoutu)

- **Szczecin, 7–8 kwietnia 2008:** mokry śnieg i silny wiatr zerwały linie, cała aglomeracja bez prądu. Ok. **500 tys. osób**, w mieście 2–3 dni, w okolicznych miejscowościach dłużej. Źródła podają różne liczby i czasy (2–5 dni), dlatego na slajdzie: „0,5 mln, kilka dni”.
  - [money.pl: Dekadę temu zgasł cały Szczecin](https://www.money.pl/gospodarka/blackout-w-polsce-zdarzyl-sie-naprawde-dekade-temu-zgasl-caly-szczecin-nie-bylo-niczego-6396070270957185a.html)
  - [TVN24: Prąd już w 90 proc. szczecińskich domów](https://tvn24.pl/polska/prad-juz-w-90-proc-szczecinskich-domow-ra54519-ls3706127)
  - [enerad.pl: Co to jest blackout](https://enerad.pl/co-to-jest-blackout/)
- **Powódź, wrzesień 2024 (Kłodzko, Nysa, Jelenia Góra):** banki zamykały oddziały i wyłączały bankomaty; wyłączonych było ok. 30 bankomatów Euronet i 150 PlanetCash. Kłodzko przez kilka dni bez prądu i wody pitnej. **Nie** mamy źródła na to, że sklepy przyjmowały tylko gotówkę — nie mówić tego na scenie.
  - [money.pl: Ułatwienia banków dla powodzian](https://direct.money.pl/artykuly/porady/ulatwienia-bankow-dla-powodzian)
  - [Erste Bank: Powódź — niedostępność placówek](https://www.erste.pl/aktualnosci/aktualnosci-lista/powodz-niedostepnosc-placowek)
  - [Polsat News: sytuacja w Kłodzku, 23.09.2024](https://www.polsatnews.pl/wiadomosc/2024-09-23/tony-smieci-w-klodzku-ale-mieszkancy-maja-kolejny-problem-polewamy-woda/)
- **Kanada, 8 lipca 2022 (awaria Rogers):** awaria jednego operatora wyłączyła płatności kartą debetową Interac i przelewy Interac e-Transfer w całym kraju na cały dzień, niezależnie od dostawcy internetu sklepu. Część sklepów zamknięto.
  - [Interac: oświadczenie po awarii Rogers](https://interac.ca/en/content/news/interac-statement-on-rogers-outage)
  - [CBC: Rogers outages stop B.C. residents from making payments](https://www.cbc.ca/1.6514932)
  - [Wikipedia: 2022 Rogers Communications outage](https://en.wikipedia.org/wiki/2022_Rogers_Communications_outage)
- **Na Q&A — Ukraina, grudzień 2022 (POWER BANKING):** Narodowy Bank Ukrainy z 14 bankami systemowymi zbudował sieć ponad 1 000 oddziałów działających w blackoucie (w 2026 r. ponad 2 400). Przykład, że regulator traktuje blackout poważnie; to nie przykład awarii płatności.
  - [NBU: POWER BANKING](https://bank.gov.ua/en/news/all/za-initsiativi-natsionalnogo-banku-stvorena-spilna-bankivska-mereja-power-banking-yaka-pratsyuvatime-navit-v-umovah-blekautu)
  - [Kyiv Post](https://www.kyivpost.com/uk/amp/post/6118)

## 1. Skala problemu: Blackout na Półwyspie Iberyjskim (28 kwietnia 2025)

> Nie używamy na prezentacji (przykład zbyt często cytowany przez inne drużyny). Zostaje jako tło na Q&A.
- **Czas trwania i zasięg:** ~10–16 godzin bez prądu, **ponad 50 mln ludzi** w Hiszpanii i Portugalii (*ENTSO-E*, *Wikipedia*).
- **Paraliż sieci i 112:** Po 2–4 godzinach (wyczerpanie baterii BTS) stabilny zasięg spadł do **~40% użytkowników**, prędkość sieci spadła o **>70%** (*Ookla* / *Capacity*). Hiszpania wprowadziła po awarii wymóg min. 4h autonomii BTS.
- **Sklepy, gotówka i kolejki:**
  - Terminale kartowe, Apple/Google Pay, Bizum (odpowiednik BLIKa) i bankomaty padły niemal od razu (*Banco de España*, *The Guardian*).
  - Otwarte sklepy przeszły na **tylko gotówkę**, a ludzie rzucili się na zapasy (*panic buying*), tworząc długie kolejki w sklepach oświetlanych latarkami telefonów (*The Guardian*, *Euroconsumers*, *EU reports*).
  - Małe sklepy bez agregatów zamknęły się. Według hiszpańskiego stowarzyszenia sieci spożywczych **Asedas**, sieci straciły **dziesiątki milionów euro** m.in. przez zepsute, niesprzedane zapasy z chłodni.
  - Apteki straciły dostęp do e-recept i musiały ratować lodówki z insuliną/szczepionkami.

## 2. Gotowość wdrożeniowa w Polsce (Natychmiastowy zasięg)
- **mObywatel:** **13 – 13,5 mln aktywnych użytkowników** (stan na wrzesień–październik 2026) i **1,5 – 2 mln logowań dziennie** (*Ministerstwo Cyfryzacji / COI — mobywatel.gov.pl*).
- **mObywatel a banki:** Ustawa o aplikacji mObywatel zobowiązuje banki w Polsce do akceptowania mDowodu; zdalne potwierdzanie tożsamości przez banki działa już produkcyjnie przez **mojeID (KIR)** i **Profil Zaufany**.
- **Finansowanie państwowe w Polsce:** **Program Ochrony Ludności i Obrony Cywilnej (2027–2031)** ma budżet **102,4 mld PLN** (w tym ok. **30 mld PLN** dla samorządów m.in. na odporność na blackout i ciągłość dostaw) + dyrektywy unijne **CER (2022/2557)** i **NIS2**.

## 3. Bezpieczeństwo, oszustwa i zachowanie ludzi w kryzysie
- **Poziom oszustw płatniczych w Europie:** Według wspólnego raportu **EBC i EBA (European Banking Authority)** ogólny fraud w EOG wynosi **0,002% wartości transakcji** (4,2 mld EUR rocznie).
- **Precedens rynkowy (akceptowalność ryzyka offline):** Od **1 lipca 2026 w Szwecji** (*Sveriges Riksbank* + banki + Visa/Mastercard) działają **płatności kartowe offline do 7 dni** na żywność, paliwo i leki — bez komunikacji między terminalami! W branży typowe limity pojedynczej transakcji offline wynoszą ok. **do 200 EUR** (EBC / standardy offline).
- **Ostrzeżenia regulatorów (BIS / EBC / Europol):**
  - **BIS i EBC** wskazują, że płatności offline wymagają twardych limitów kwotowych, zabezpieczeń sprzętowych i audytu po powrocie sieci (ex-post).
  - **Europol / EBF / FCA** (akcje *European Money Mule Action*) potwierdzają, że grupy przestępcze używają tzw. **słupów (money mules / straw men)** — dlatego limit płatniczy **musi być powiązany ze środkami/kontem bankowym**, a nie samym mObywatelem bez weryfikacji!
- **Socjologia katastrof (czy w blackoucie wszyscy kradną?):**
  - Badania **Disaster Research Center (Enrico Quarantelli)** oraz dane z **Nowego Jorku 2003 (55 mln ludzi)** i **Hiszpanii 2025 (50+ mln ludzi)** pokazują brak fali grabieży i dominację współpracy (mit grabieży pochodzi głównie z jednego wyjątku: bankrutującego Nowego Jorku w 1977 r.).

## 4. Kolejki, badania naukowe DTN / BLE i koszty IT (TCO)
- **Kolejki w sklepach (badania Box Technologies / Intel):** W zwykły dzień próg zniechęcenia to **7 osób w kolejce** lub **6–9 minut czekania** (~86% klientów omija długą kolejkę). Podczas *panic buying* (badania z pandemii COVID-19) rośnie wielkość koszyka i spada szybkość obsługi przy kasie, więc kolejki wydłużają się wielokrotnie.
- **Konkretne cytowane badania naukowe DTN (Delay-Tolerant Networks):**
  1. **Vahdat & Becker (2000)**, *"Epidemic Routing for Partially-Connected Ad Hoc Networks"* (Duke University) — fundament routingu *store-carry-and-forward*; udowadnia najwyższą dostarczalność bez infrastruktury przy koszcie rozmiaru bufora.
  2. **Zhao, Chen, Ammar, Corner, Levine & Zegura (2006)**, *"Capacity Enhancement Using Throwboxes in DTNs"* — udowadnia, że stacjonarne punkty przekaźnikowe (**Throwboxes** — w naszym systemie sklepy i apteki!) radykalnie zwiększają przepustowość i niezawodność sieci bez potrzeby losowych mijanek w terenie.
  3. **Eagle & Pentland (2006)**, *"Reality Mining: Sensing Complex Social Systems"* (MIT) — rok pomiarów realnego ruchu 100 osób; potwierdza wysoką powtarzalność ludzkich tras wokół stałych punktów (dom, praca, lokalne punkty usługowe).
  4. **Keränen, Ott & Kärkkäinen (2009)**, *"The ONE Simulator for DTN Protocol Evaluation"* — standardowy symulator sieci DTN w miastach (modele ruchu *Working Day Movement*, ograniczenia bufora i czasu kontaktu).
- **Zużycie baterii i blokady OS dla skanowania Bluetooth (BLE) w tle:**
  - Ciągłe skanowanie BLE (`SCAN_MODE_LOW_LATENCY`) pobiera **30–80 mA** (~**1%–1,5% baterii na godzinę** przy baterii 3500–4000 mAh → **10%–15% baterii w 10h blackoutu** samego pustego skanowania; do 2–3%/h na słabszych telefonach).
  - **iOS (Apple CoreBluetooth)** blokuje ciągłe skanowanie BLE w tle przez zewnętrzne aplikacje; **Android 8+** agresywnie dławi skanowanie w tle (max 5 skanów / 30 s bez widocznej usługi Foreground Service).
  - To twardy dowód inżynierski, dlaczego **wymiana wyłącznie w wierzchołkach (`VERTEX_ONLY`)** bije losowe mijanki na ulicy!
- **Koszty utrzymania IT (GAO / IEEE):** W systemach publicznych **60%–80% całkowitego kosztu życia systemu (TCO)** to utrzymanie po wdrożeniu; przy infrastrukturze PKI/HSM to typowo **25%–40% kosztu budowy rocznie**. Doklejenie do istniejącego mObywatela zbija ten koszt przez współdzielenie PKI i zespołu.
