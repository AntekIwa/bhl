// Maszyna stanów wymiany 2 kodów QR (3 kroki) + paragony dla Centrali.
// Strumień 1 (stage1), moduł 10.
//
//   Krok 1 (Terminal): merchantCreateRequest       -> QR #1 = QrFrame(PaymentRequest, gossip terminala)
//   Krok 2 (Klient):   clientParseRequest           -> ekran potwierdzenia (sklep + kwota)
//                      clientProcessRequestAndSign  -> QR #2 = QrFrame(PaymentReceipt, carried_gossip)
//   Krok 3 (Terminal): merchantVerifyAndCommit      -> ZIELONY / CZERWONY ekran
//
// Funkcje są czyste względem stanu: przyjmują stan, zwracają nowy stan do zapisania w IndexedDB.
// Czas jest zawsze przekazywany jawnie (nowSec / nowMs) — testowalność i zegar terminala.
//
// Implementacja jest podzielona na moduły w handshake/: state, request (krok 1), client (krok 2),
// commit (krok 3) i receipts (Centrala).

export * from "./handshake/state.js";
export * from "./handshake/request.js";
export * from "./handshake/client.js";
export * from "./handshake/commit.js";
export * from "./handshake/receipts.js";
