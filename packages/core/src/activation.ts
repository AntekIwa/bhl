// Kody aktywacyjne terminali: 8 znaków bez mylących (0/O, 1/I/L), wyświetlane jako XXXX-XXXX.
// 31^8 ≈ 8,5·10^11 kombinacji; Centrala dodatkowo unieważnia kod po kilku błędnych próbach i po czasie.

export const ACTIVATION_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const ACTIVATION_CODE_LENGTH = 8;

/** Wielkie litery, bez spacji i myślników: "k7qx-m2pa " -> "K7QXM2PA". */
export function normalizeActivationCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** "K7QXM2PA" -> "K7QX-M2PA". */
export function formatActivationCode(code: string): string {
  const c = normalizeActivationCode(code);
  return c.length === ACTIVATION_CODE_LENGTH ? `${c.slice(0, 4)}-${c.slice(4)}` : c;
}
