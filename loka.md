# Luka: użytkownik może utworzyć nowy portfel i podwoić limit offline

## Opis

`POST /api/certificates/issue` (`apps/server/src/routes/certificates.ts`) przy ponownym wydaniu certyfikatu
na tym samym telefonie unieważnia stary wpis w `active_leases` i tworzy portfel z **nowym, losowym
`wallet_id`**, czyli z pełnym limitem (Tier 1: 300 zł).

Unieważnienie działa jednak tylko w bazie Centrali. Terminale offline o nim nie wiedzą, a stary
certyfikat jest ważny jeszcze do 7 dni (`valid_until_sec`). Użytkownik ma więc dwa działające portfele,
i to na tym samym kluczu urządzenia. Wykrywanie podwójnych wydań działa w obrębie jednego `wallet_id`
(konflikt `tx_seq`), więc wydatki z dwóch różnych portfeli nie są ze sobą porównywane.

Ten sam efekt dają:
- zwrot certyfikatu i pobranie nowego na innym telefonie (`/revoke`, potem `/issue`);
- wyczyszczenie danych aplikacji, czyli nowy klucz urządzenia, a potem zwrot i ponowne wydanie certyfikatu.

Każde odnowienie to kolejne 300 zł do wydania offline, które zapłaci fundusz gwarancyjny.

> Uwaga: dopóki prywatny klucz CA jest jawny w repozytorium (`packages/core/src/seed.ts`,
> `DEMO_CA_KEY_JWK`), każdy może podpisać sobie dowolną liczbę portfeli z pominięciem Centrali.
> Poniższe poprawki mają sens dopiero po zabezpieczeniu tego klucza.

## Możliwe rozwiązania

### 1. Ten sam `wallet_id` przy odnowieniu na tym samym telefonie

Jeśli ten sam telefon ma aktywny certyfikat, Centrala podpisuje nowy z tym samym `wallet_id`
(albo zwraca istniejący certyfikat), zamiast losować nowy portfel.

> **Status: wdrożone.** Dopóki telefon ma ważny portfel (także unieważniony), każde wydanie na nim, czyli
> odnowienie albo zwrot i ponowne pobranie, zwraca ten sam `wallet_id` z przedłużoną ważnością, bez nowego
> limitu. Nowy portfel powstaje dopiero po wygaśnięciu. Klient przenosi `tx_seq`, sumę wydatków i wydane
> e-Recepty (`createClientWalletState(..., previous)`), a PWA przy zwrocie zachowuje stan jako
> `retiredWallet`. Odnowienie nie doładowuje limitu.

**Zalety**
- Mała zmiana, tylko w `certificates.ts`, bez zmian w protokole i w kodzie QR.
- Wydatki ze starego i nowego certyfikatu trafiają do jednego łańcucha `tx_seq`, więc istniejące
  wykrywanie forków działa bez dopisywania kodu.

**Wady**
- Chroni tylko przed odnowieniem na tym samym telefonie. Zmiana telefonu i wyczyszczenie danych
  aplikacji nadal dają nowy portfel.
- **Ryzyko fałszywych alarmów:** telefon musi zachować swój stan (`tx_seq`, sumę wydatków), gdy dostaje
  certyfikat z tym samym `wallet_id`. Jeśli PWA przy nowym certyfikacie zaczyna stan od zera, uczciwy
  klient po odnowieniu wygeneruje kolizje `tx_seq` i dostanie fork. Do sprawdzenia:
  `createClientWalletState` i ścieżka odnowienia w `ClientPage`.
- Trzeba zdecydować, czy limit się odnawia. Przy wspólnym `wallet_id` suma wydatków rośnie bez końca,
  więc 300 zł starczy na cały kryzys, a nie na tydzień. Odnawianie limitu co okres oznacza dodatkowe
  pole w certyfikacie albo regułę po stronie terminala.

### 2a. Karencja: nowy telefon dostaje mały limit, dopóki stary certyfikat jest ważny

**Zalety**
- Lukę przy zmianie telefonu ogranicza do kwoty awaryjnej, np. 0–50 zł zamiast 300 zł.
- Bez zmian w protokole.

**Wady**
- Najbardziej uderza w uczciwych użytkowników: telefon zgubiony lub rozbity w czasie blackoutu to
  scenariusz typowy, a dotyczy też seniorów. Taka osoba może zostać bez środków nawet na 7 dni.
- Centrala nie wie, ile stary telefon wydał offline, więc nie da się tego policzyć dokładnie.
  Limit trzeba ustawić z dużym zapasem.

### 2b. Limit zmian telefonu (np. jedna na 7 dni na PESEL)

> **Status: wdrożone.** Ważny offline certyfikat jednego PESEL może być naraz na co najwyżej
> `MAX_DEVICES_WITH_VALID_CERT = 2` telefonach. Liczą się też certyfikaty unieważnione, bo terminale
> offline nie znają unieważnień. Trzeci telefon dostaje `429 HANDOVER_LIMIT_EXCEEDED` z `Retry-After`
> i `retryAtSec`, czyli chwilą wygaśnięcia najstarszego certyfikatu. Odnowienie na tym samym telefonie
> nie jest liczone jako zmiana; to zakres opcji 1.

**Zalety**
- Proste i przewidywalne: najgorszy przypadek to limit × liczba dozwolonych zmian.
- Uczciwy użytkownik dostaje pełny limit przy pierwszej zmianie.

**Wady**
- Nie zamyka luki: jedno dodatkowe 300 zł tygodniowo nadal jest możliwe.
- Kolejne zmiany wymagają ścieżki wyjątku (urząd, sztab), a ta w kryzysie może nie działać.
- Dopóki wydawanie certyfikatu nie wymaga logowania (wystarczy `peselHash`), napastnik znający
  `peselHash` może zużyć ofierze jej jedyną zmianę telefonu i ją zablokować.

### 3a. Wspólny limit na osobę w Centrali (wykrywanie po powrocie sieci)

Przy `POST /api/sync` Centrala sumuje wydatki ze wszystkich portfeli danego PESEL w okresie,
w którym ich certyfikaty się nakładają. Przekroczenie limitu staje się nowym alertem „przekroczenie
limitu na osobę”, z kontem do windykacji, tak jak dzisiejsze forki.

**Zalety**
- Łapie wszystkie warianty: odnowienie, zmianę telefonu i czyszczenie danych.
- Zero wpływu na uczciwych użytkowników i brak zmian w protokole.
- Pasuje do obecnego modelu: fundusz wypłaca, a Centrala windykuje.
- To jedno zapytanie SQL plus nowy typ alertu w panelu sztabu.

**Wady**
- Działa wyłącznie po fakcie: pieniądze już wyszły, a terminal nie może odmówić transakcji.
- Odzyskanie pieniędzy przez windykację nie jest pewne. W bonie socjalnym (Tier 2) często nie ma
  konta, z którego da się ściągnąć dług.
- Działa tylko dla portfeli wydanych przez Centralę. Portfele podpisane wyciekłym kluczem CA nie mają
  przypisanego PESEL.
- Trzeba precyzyjnie zdefiniować okno, w którym sumujemy wydatki z kilku portfeli jednej osoby.

### 3b. Pseudonim osoby w certyfikacie, wykrywanie offline przez gossip

Do `WalletCertificate` dochodzi pseudonim osoby, np. 8 bajtów skrótu HMAC z PESEL liczonego kluczem
Centrali. Terminale prowadzą w gossipie sumy wydatków per osoba, a nie per portfel.

**Zalety**
- Jedyna opcja, która wykrywa nadużycie w trakcie blackoutu. Terminal może wtedy odmówić transakcji,
  zanim fundusz zapłaci.
- Łapie wszystkie warianty, tak jak 3a.

**Wady**
- **Budżet QR:** dochodzi ok. 8 B w certyfikacie i w każdym rekordzie gossipu. Ramka ma limit 650 B,
  a gossip 160 B, więc jedna paczka przeniesie mniej rekordów i plotka będzie się rozchodzić wolniej.
- **Zakres zmian:** trzeba zmienić `proto/mtarcza.proto`, wygenerować kod na nowo, przerobić CRDT
  (suma per osoba zamiast per portfel) i zaktualizować wszystkie klienty i terminale. Na etapie
  hackathonu to dużo pracy i ryzyko regresji.
- **Prywatność:** stały pseudonim pozwala sklepom śledzić tę samą osobę między portfelami i tygodniami.
  Złagodzić to może pseudonim zmieniany co okres (HMAC z PESEL i numeru epoki), ale to dodatkowa
  złożoność.
- **Skuteczność zależy od zasięgu gossipu:** jeśli rekordy dwóch portfeli nie spotkają się w tym samym
  terminalu, nadużycie przejdzie niezauważone, a złapie je dopiero 3a.

## Podsumowanie

| Opcja | Zamyka lukę | Koszt dla uczciwych | Nakład | Kiedy wykrywa |
|---|---|---|---|---|
| 1. Ten sam `wallet_id` | tylko odnowienie | ryzyko fałszywych forków, jeśli PWA zeruje stan | mały | offline (fork) |
| 2a. Karencja | prawie całkowicie | wysoki | mały | z góry blokuje |
| 2b. Limit zmian telefonu | częściowo | niski | mały | z góry ogranicza |
| 3a. Limit na osobę w Centrali | całkowicie, po fakcie | żaden | mały–średni | po synchronizacji |
| 3b. Pseudonim w certyfikacie | całkowicie, gdy gossip dotrze | niski (prywatność) | duży | offline |

## Rekomendacja

1. **Teraz:** opcja 1 i opcja 3a, do tego 2b jako miękki limit z jedną zmianą telefonu na tydzień.
   Przy opcji 1 najpierw trzeba sprawdzić, czy PWA przy odnowieniu nie zeruje stanu portfela, bo inaczej
   uczciwi klienci dostaną fałszywe alarmy.
2. **Następny krok (do prezentacji):** opcja 3b z pseudonimem zmienianym co okres.
3. **Warunek konieczny:** zabezpieczenie klucza CA (HSM lub zmienna środowiskowa, odmowa startu
   z kluczem demo w produkcji) i uwierzytelnienie przy wydawaniu certyfikatu.
