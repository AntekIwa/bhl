// Sygnał wyniku transakcji na terminalu: wibracja + krótki ton. Kasjer w hałasie i stresie
// nie zawsze patrzy w ekran — akceptację i odrzucenie ma rozpoznać po samym dotyku lub dźwięku.
// Wszystko „best effort”: brak wsparcia (iOS nie wibruje) lub zablokowany dźwięk nie zgłasza błędu.

/** Akceptacja: jeden krótki impuls. */
export const VIBRATE_SUCCESS: readonly number[] = [80];
/** Odrzucenie: trzy długie impulsy — nie do pomylenia z akceptacją. */
export const VIBRATE_ERROR: readonly number[] = [300, 120, 300, 120, 300];

/** Tony: [częstotliwość Hz, czas ms]. Akceptacja wysoko i krótko, odrzucenie nisko, dwa razy. */
export const TONES_SUCCESS: ReadonlyArray<readonly [number, number]> = [[1320, 140]];
export const TONES_ERROR: ReadonlyArray<readonly [number, number]> = [
  [220, 260],
  [180, 360],
];
const TONE_GAP_MS = 90;

let audioCtx: AudioContext | null = null;

function playTones(tones: ReadonlyArray<readonly [number, number]>): void {
  const Ctor =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return;
  audioCtx ??= new Ctor();
  const ctx = audioCtx;
  if (ctx.state === "suspended") void ctx.resume().catch(() => {});
  let t = ctx.currentTime + 0.01;
  for (const [freq, ms] of tones) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.value = freq;
    // Krótkie narastanie i wygaszanie — bez trzasków na początku i końcu tonu.
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.18, t + 0.01);
    gain.gain.setValueAtTime(0.18, t + ms / 1000 - 0.02);
    gain.gain.linearRampToValueAtTime(0, t + ms / 1000);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + ms / 1000);
    t += (ms + TONE_GAP_MS) / 1000;
  }
}

/** Wibracja i ton dla wyniku transakcji. Nigdy nie rzuca wyjątku. */
export function signalResult(ok: boolean): void {
  try {
    if (typeof navigator.vibrate === "function") navigator.vibrate([...(ok ? VIBRATE_SUCCESS : VIBRATE_ERROR)]);
  } catch {
    /* brak wsparcia lub brak gestu użytkownika */
  }
  try {
    playTones(ok ? TONES_SUCCESS : TONES_ERROR);
  } catch {
    /* brak Web Audio lub dźwięk zablokowany przez przeglądarkę */
  }
}
