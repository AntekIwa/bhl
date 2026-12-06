// Zamrożone stałe protokołu mTarcza (Etap 0).
// Źródło: docs/designs/mtarcza-offline-payments.md — moduł 4 (constants.ts) + Technical Plan §2–§4.

/** 7-dniowy certyfikat portfela (lease jednego głównego telefonu). */
export const DEFAULT_LEASE_SECONDS = 604_800;

/**
 * Ile różnych telefonów może jednocześnie mieć WAŻNY offline certyfikat jednego PESEL-u (także unieważniony —
 * terminale offline nie znają unieważnień): główny + jedna zmiana telefonu. Miejsce zwalnia się, gdy stary
 * certyfikat wygaśnie, czyli w praktyce: jedna zmiana telefonu na DEFAULT_LEASE_SECONDS (7 dni).
 * Ogranicza wyłudzenie przez zmianę telefonu do 2× limitu portfela.
 */
export const MAX_DEVICES_WITH_VALID_CERT = 2;

/** Tier 1 (Bankowy): limit całego portfela offline — 300 PLN. */
export const BANK_TIER_LIMIT_GROSZE = 30_000;
/** Tier 1 (Bankowy): limit pojedynczej transakcji — 80 PLN. */
export const BANK_TIER_MAX_TX_GROSZE = 8_000;
/** Tier 2 (Bon socjalny): limit całego portfela — 80 PLN. */
export const SOCIAL_TIER_LIMIT_GROSZE = 8_000;
/** Tier 2 (Bon socjalny): limit pojedynczej transakcji (= cały bon). */
export const SOCIAL_TIER_MAX_TX_GROSZE = 8_000;

export const TIER_BANK = 1 as const;
export const TIER_SOCIAL = 2 as const;

/** Budżet całej ramki QrFrame (raw, przed Base64url) — szybki skan w półmroku. */
export const QR_FRAME_MAX_RAW_BYTES = 650;
/**
 * Budżet podpisanej koperty GossipBatch w ramce QR.
 * Maks. koperta PaymentReceipt z e-Receptą ma ~484 B, więc 160 B na Gossip gwarantuje,
 * że nawet pełny QR #2 z e-Receptą i nasyconym Gossipem zawsze mieści się w 650 B.
 */
export const GOSSIP_BATCH_MAX_RAW_BYTES = 160;
/**
 * Narzut SignedEnvelope wokół GossipBatch: payload_type (2) + signer_id (2) + tag/len payload (3)
 * + podpis 64 B z tag/len (66) + tag/len pola `gossip` w QrFrame (3) = 76 B.
 */
export const GOSSIP_ENVELOPE_OVERHEAD_BYTES = 76;
/** Domyślny budżet samego zakodowanego GossipBatch (bez koperty) w buildOutboundBatch. */
export const GOSSIP_PAYLOAD_MAX_BYTES = GOSSIP_BATCH_MAX_RAW_BYTES - GOSSIP_ENVELOPE_OVERHEAD_BYTES;
/** Maksymalna liczba przeskoków rekordu Gossip (wariant LOCAL_4_HOPS). */
export const LOCAL_MAX_HOPS = 4;

/** WalletStateRecord.flags — bit 0. */
export const FLAG_FORK_DETECTED = 1;

/** Prefiks tekstu QR (wersja transportu). Tekst QR = QR_PREFIX + Base64url(QrFrame). */
export const QR_PREFIX = "MT1:";
/** Separacja domenowa podpisu: preimage = UTF8(DOMAIN_PREFIX) || byte(payload_type) || payload. */
export const DOMAIN_PREFIX = "MTARCZA_V1:";

/** SignedEnvelope.signer_id dla CA i klienta (klient podaje signer_pubkey). Terminale: signer_id = merchant_id > 0. */
export const CA_SIGNER_ID = 0;

// Rozmiary pól binarnych (bajty)
export const WALLET_ID_BYTES = 16;
export const SHORT_HASH_BYTES = 8; // wallet_id_short, tx_hash, rx_nullifier, prev_tx_hash
export const MERCHANT_NONCE_BYTES = 8;
export const RX_SALT_BYTES = 16;
export const RAW_PUBKEY_BYTES = 65; // 0x04 || x || y (P-256 nieskompresowany)
export const SIGNATURE_BYTES = 64; // IEEE P1363 r || s

/** prev_tx_hash dla tx_seq = 1 (genesis): 8 bajtów zerowych, zapisane jako hex. */
export const GENESIS_TX_HASH_HEX = "0000000000000000";

/** Ważność e-Recept demo wydawanych przez Centralę (30 dni). */
export const PRESCRIPTION_VALID_SECONDS = 30 * 24 * 3600;

/** Port HTTP Centrali (Vite proxy /api -> http://localhost:3001). */
export const SERVER_PORT = 3001;
