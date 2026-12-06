# To-do przed prezentacją

Kolejność: najpierw sekcje 1 i 2. Jeśli zostanie ponad godzina, to sekcja 3. Na koniec sekcja 4.

## 1. Zabezpieczyć to, co już jest zrobione (obowiązkowe)

- [ ] **Uruchomić testy E2E:** `npm run build && npm run test:e2e`. Nie były uruchamiane po zmianach, a
  `tests/e2e/language-and-reminders.spec.ts` sprawdza w Chrome odnawianie certyfikatu, które zmieniła opcja 1
  (ten sam portfel przy odnowieniu).
- [ ] **Przejrzeć i zacommitować zmiany**, najlepiej trzema commitami:
  - obejście logowania sztabu (`apps/server/src/auth.ts`, test na zakodowane adresy `%xx`);
  - limit zmian telefonu, opcja 2b (`429 HANDOVER_LIMIT_EXCEEDED`);
  - ten sam portfel przy odnowieniu, opcja 1 (serwer, `createClientWalletState`, `retiredWallet` w PWA).

  Do tego `loka.md`, `PILNE.md` i ten plik, albo przenieść je do `docs/`.
- [ ] **Sprawdzić, czy CI na GitHubie przechodzi** po wypchnięciu zmian.

## 2. Przygotować demo (obowiązkowe)

- [ ] **Przejść cały scenariusz z `docs/DEMO_RUNBOOK.md` na fizycznych telefonach** po nowych zmianach:
  płatność, podwójne wydanie, klon e-Recepty, panel sztabu.
- [ ] **Klikać „Reset demo” przed każdą próbą.** Bez resetu kilka zwrotów certyfikatu i zmian telefonu
  w ciągu tygodnia na tym samym profilu skończy się odmową `429 HANDOVER_LIMIT_EXCEEDED`, bo działa nowy limit.
  Reset czyści dzierżawy, więc problem znika.
- [ ] **Własny token sztabu, jeśli serwer jest wystawiony przez publiczny tunel.** Domyślny `sztab-demo` jest
  zapisany w repozytorium i w runbooku. Wystarczy `MTARCZA_STAFF_TOKEN=<własny>` i zaktualizowany krok 4
  w runbooku.
- [ ] **Nie wyłączać `?demo=1` przed prezentacją.** Pokaz ataku z cofnięciem stanu portfela (Snapshot/Rollback)
  z niego korzysta. Na slajdzie wystarczy powiedzieć, że w produkcji tryb jest dostępny tylko dla sztabu.
- [ ] **Mieć gotowe nagranie zapasowe**, o którym wspomina runbook.

## 3. Szybkie poprawki z `PILNE.md` (opcjonalne, małe i niskie ryzyko)

Każda to kilka do kilkunastu linii plus test. Jeśli jest mało czasu, lepiej je pominąć i pokazać jako plan na
slajdzie.

- [ ] **5b:** w `/api/sync` przekazywać `nowSec` i odrzucać paragony ze znacznikiem czasu 0 lub spoza okresu
  ważności certyfikatu.
- [ ] **Wypłaty tylko dla znanych portfeli:** `/api/sync` nie wypłaca za paragony, których `wallet_id` nie ma
  w `active_leases`. Zamyka to najtańszy atak, czyli portfele podpisane jawnym kluczem CA.
- [ ] **Rate limit** na `/api/certificates/*`.

## 4. Prezentacja (warto)

- [ ] **Slajd lub fragment o bezpieczeństwie:**
  - co znaleźliśmy i naprawiliśmy: obejście logowania sztabu, nieograniczone portfele przez odnowienie
    i zmianę telefonu;
  - co świadomie zostaje na później: klucz CA w HSM, logowanie mObywatela, pseudonim osoby w certyfikacie
    (opcja 3b z `loka.md`).

  Jury zwykle docenia uczciwie pokazane kompromisy.
- [ ] **Przygotować odpowiedzi na pytania, które padną:**
  - Co, jeśli ktoś zna mój PESEL? → problem 4 z `PILNE.md` i logowanie mObywatela.
  - Ile może ukraść oszust? → 2× limit przy zmianie telefonu, a podwójne wydanie jest wykrywane po
    synchronizacji i windykowane.
  - Co z kluczem CA w repozytorium? → wersja demo, w produkcji HSM.
- [ ] **Zaktualizować `docs/SECURITY_AND_TRADEOFFS.md`:** dopisać naprawione luki do sekcji „Wdrożone”.
