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
- [ ] **Uruchamiać `scripts/tunnel.sh reset` przed każdą próbą** (raz wcześniej `scripts/tunnel.sh snapshot` na czystym stanie). Bez resetu kilka zwrotów certyfikatu i zmian telefonu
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

