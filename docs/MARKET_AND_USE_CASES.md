# Analiza Rynku, USP, Wady i Model Finansowania / Kosztów (TCO)

---

## 1. Co już istnieje na rynku (2025/2026)

- **Szwecja (Sveriges Riksbank, od 1 lipca 2026):** porozumienie banków i Visa/Mastercard na offline płatności **kartami EMV** do 7 dni (żywność, paliwo, leki). Podobne prace prowadzi Finlandia.
- **Digital Euro Offline (EBC):** projekt offline CBDC wymagający sprzętowego Secure Element (nie wdrożony; Polska poza strefą euro).
- **Crunchfish (Szwecja/Indie) i UPI Lite X (Indie):** rozwiązania offline oparte o rezerwację środków i bezpieczne moduły sprzętowe.
- **Polska e-Recepta offline (system P1 / CeZ):** obecnie tylko **papierowe oświadczenie pacjenta pod rygorem odpowiedzialności karnej** + ręczne wklepywanie przez aptekę do 3 dni po awarii.

---

## 2. Nasze prawdziwe USP (Zalety) oraz uczciwe Wady

### A. Nasz system vs Gotówka
**Czy naprawdę jesteśmy „bezpieczniejsi” od gotówki? Uczciwa ocena:**
- **Gdzie wygrywamy z gotówką (Zalety):**
  1. **Dostępność z zaskoczenia:** W Hiszpanii (2025) ludzie po prostu nie mieli gotówki w portfelu, a bankomaty padły w 1. minutę. Nasz certyfikat odświeża się w tle w mObywatelu — masz go zawsze.
  2. **Bezpieczeństwo fizyczne:** Kradzież telefonu z blokadą (PIN/biometria) ≠ kradzież banknotów z kieszeni. Nie ma też problemu fałszywych banknotów ani braku reszty w sklepie.
  3. **Racjonowanie i e-Recepty:** Gotówka nie powstrzyma wykupywania całej wody przez jedną bogatą osobę ani nie obsłuży refundowanej e-Recepty. Nasz system umie narzucić limit sztuk/recept.
  4. **Dane dla sztabu po powrocie sieci:** System pokazuje, w której dzielnicy kończą się leki i woda.
- **Gdzie gotówka wygrywa z nami (Uczciwe wady!):**
  1. **0% baterii:** Gotówka działa po 3 dniach bez prądu, gdy padną telefony klientów i sprzedawców.
  2. **Pełna prywatność:** Gotówka nie zostawia cyfrowego śladu nawet po powrocie sieci.
  3. **Uniwersalność:** Gotówkę przyjmie nawet sąsiad na wsi bez żadnej aplikacji.

### B. Nasz system vs Szwedzkie karty EMV offline / Digital Euro / Crunchfish
- **Nasze unikalne USP:**
  1. **Natychmiastowe wdrożenie (Push Update) i prostota użycia:** mObywatel ma już **13–13,5 mln użytkowników w Polsce**. Wystarczy jedna aktualizacja aplikacji w sklepie Play/App Store — bez wymiany sprzętu, bez drukowania kart, bez certyfikowanych terminali POS na 230V. Mały sklepik, apteka lub punkt humanitarny używa **zwykłego smartfona z powerbankiem**.
  2. **Koniec „ślepych wysp” (Piggyback Gossip):** Szwedzkie terminale EMV offline przez 7 dni **nie wiedzą o sobie nawzajem**. U nas sami klienci roznoszą ostrzeżenia o oszustach i wydanych limitach między sklepami.
  3. **Telemetria kryzysowa dla sztabu (Mapa braków i ruchów ludności):** Gdy dowolny punkt lub telefon odzyska nawet chwilowy zasięg, zanonimizowane i zagregowane dane pokazują sztabowi:
     - **Jakie produkty i w jakich dzielnicach kończą się najszybciej** (woda, żywność, leki → priorytet dla konwojów i cystern).
     - **Dokąd przemieszczają się ludzie podczas zagrożenia** (anonimowy graf przejść paczek między strefami pokazuje, gdzie tłum ucieka lub gdzie sklepy są pozamykane — bez śledzenia konkretnych osób).
  4. **Odciążenie banków i ochrona towaru przed zmarnowaniem:** Zmniejsza paniczny run na bankomaty i pozwala sklepom sprzedać towary z chłodni zanim się zepsują (w Hiszpanii 2025 sieci straciły na zepsutym towarze dziesiątki milionów euro wg *Asedas*).
  5. **Wielozadaniowość jednego protokołu:** Ten sam mechanizm obsługuje płatności, **polskie e-Recepty offline** (bez wielokrotnego wykupu leków!) i **bony/racjonowanie gminne**.
- **Nasze uczciwe wady vs EMV/Secure Element:**
  1. Bez dedykowanego chipu (Secure Element) zrootowany telefon ma większe ryzyko lokalnego zamrożenia stanu niż fizyczna karta z chipem EMV.
  2. Wymaga wcześniejszego wdrożenia w popularnej aplikacji (np. mObywatel / aplikacje bankowe).

---

## 3. Krytyka założenia: „Raz wdrożone nie wymaga kosztów utrzymania” + Kto zapłaci?

### OSTRA KRYTYKA tezy o „zerowych kosztach utrzymania”
Jeśli powiecie to jury na prezentacji, każdy doświadczony inżynier lub menedżer IT od razu Was punktuje. **W systemach krytycznych i kryptograficznych NIE istnieją zerowe koszty utrzymania!**

**Co mówią twarde dane (raporty GAO i IEEE):**
- W projektach IT sektora publicznego **60%–80% całkowitego kosztu życia systemu (TCO)** powstaje **po wdrożeniu** (utrzymanie i operacje).
- W systemach opartych o **PKI i HSM** (klucze kryptograficzne, certyfikaty, zgodność z prawem) roczne koszty utrzymania wynoszą typowo **25%–40% początkowego kosztu budowy**!

**Za co trzeba płacić co roku (nawet bez dodawania nowych funkcji):**
1. **PKI i HSM (sprzętowe moduły bezpieczeństwa):** rotacja certyfikatów, odświeżanie sprzętu HSM co 3–5 lat, obsługa kluczy głównych.
2. **Żywy katalog punktów sprzedaży:** codziennie otwierają się i zamykają sklepy oraz apteki, sprzedawcy gubią telefony — trzeba unieważniać i wydawać klucze terminali.
3. **Aktualizacje Androida i iOS:** Google i Apple co roku zmieniają API (kamera, BLE, Keystore, uprawnienia) — „zamrożona” aplikacja przestanie działać po 2 latach!
4. **Bezpieczeństwo i audyty:** coroczne pentesty, łatanie podatności bibliotek (np. Protobuf, OpenSSL), zgodność z **NIS2 / KSC / KNF / RODO**.
5. **Gotowość 24/7 i wsparcie:** serwery rozliczeniowe (gotowe przyjąć skok ruchu, gdy wróci prąd po blackoucie!) oraz infolinia dla sklepów i aptek.

### Jak przekuć to w MOCNY argument biznesowy? (Kto zapłaci i dlaczego się opłaca!)
Zamiast mówić *„to nic nie kosztuje w utrzymaniu”*, mówicie jak profesjonaliści:
1. **Niski koszt krańcowy dzięki doklejeniu do istniejącej infrastruktury:**
   - Jako **moduł w mObywatelu (COI)** albo **KIR / BLIK** nie budujecie nowej instytucji, nowej bazy obywateli ani nowego PKI od zera — **korzystacie z już istniejącego i opłacanego PKI mObywatela oraz istniejących systemów rozliczeniowych!** To zbija koszty utrzymania o rząd wielkości.
2. **Konkretne, istniejące źródła finansowania w Polsce i UE:**
   - **Program Ochrony Ludności i Obrony Cywilnej (2027–2031): 102,4 mld PLN** (w tym ok. 30 mld PLN dla samorządów — wprost na odporność na blackout, ciągłość zaopatrzenia i łączność!).
   - **Unijna dyrektywa CER (2022/2557)** i **NIS2** — wymuszają na państwach i sektorze bankowym/zdrowia inwestycje w ciągłość działania infrastruktury krytycznej.
   - **Współfinansowanie sektora bankowego / sieci handlowych** (model szwedzkiego Riksbanku z lipca 2026): dla banków i sklepów koszt utrzymania modułu to ułamek strat z jednego dnia zamkniętych sklepów w całym kraju.
