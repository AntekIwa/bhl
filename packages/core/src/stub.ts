// Etap 0: wspólny helper zaślepek. Usunąć, gdy wszystkie moduły `@mtarcza/core` są zaimplementowane.

export class NotImplementedError extends Error {
  constructor(what: string) {
    super(`[@mtarcza/core] ${what} — jeszcze niezaimplementowane (Etap 0: zaślepka kontraktu)`);
    this.name = "NotImplementedError";
  }
}

export function notImplemented(what: string): never {
  throw new NotImplementedError(what);
}
