"""Analiza wyników symulacji (simulation/results/) -> raport + wykresy PNG na slajdy.

Użycie:
    python analyze.py                       # czyta results/, zapisuje do results/analysis/
    python analyze.py --results ścieżka/do/results --out ścieżka/wyjściowa

Wymaga: numpy, matplotlib.

Wyjście:
    report.md                          - odpowiedzi liczbowe na pytania badawcze Q1-Q5 (+ S4)
    variant_stats.csv                  - średnia, 95% CI, mediana, p95 dla każdej metryki
    chart_1_fraud_loss_comparison.png
    chart_2_ble_vs_vertex_tradeoff.png
    chart_3_packet_size_scaling.png
    chart_4_dual_wallet_rx_and_telemetry.png
    chart_5_buffer_flood_fifo_vs_priority.png
"""
from __future__ import annotations

import argparse
import csv
import json
import math
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402

HERE = Path(__file__).parent
KEY_COLS = {"scenario", "variant", "topology", "packing", "wallet_mode", "seed"}
RNG = np.random.default_rng(0)

# --- nazwy wariantów (muszą zgadzać się z run_experiments.py) ----------------
NO_SYNC = "NO_SYNC"
V_800 = "VERTEX_ONLY / CHUNKED_800B"
V_4K = "VERTEX_ONLY / CHUNKED_4KB"
V_FULL = "VERTEX_ONLY / FULL_STATE"
V_DELTA = "VERTEX_ONLY / DELTA_SET_RECON"
BLE_HI_4K = "STREET_BLE_40mA / CHUNKED_4KB"
BLE_LO_4K = "STREET_BLE_5mA / CHUNKED_4KB"
BLE_HI_FULL = "STREET_BLE_40mA / FULL_STATE"
FIFO_800 = "VERTEX_ONLY / FIFO_800B"
FIFO_4K = "VERTEX_ONLY / FIFO_4KB"
MAIN = [NO_SYNC, V_800, V_4K, V_FULL, V_DELTA, BLE_LO_4K, BLE_HI_4K, BLE_HI_FULL]

SHORT = {
    NO_SYNC: "Brak synchronizacji",
    V_800: "Kasa · QR 800 B",
    V_4K: "Kasa · QR 4 KB",
    V_FULL: "Kasa · pełny stan",
    V_DELTA: "Kasa · delta",
    BLE_LO_4K: "Kasa + BLE 5 mA · 4 KB",
    BLE_HI_4K: "Kasa + BLE 40 mA · 4 KB",
    BLE_HI_FULL: "Kasa + BLE 40 mA · pełny",
    FIFO_800: "FIFO 800 B",
    FIFO_4K: "FIFO 4 KB",
    "MONEY_ONLY / CHUNKED_800B": "Tylko pieniądze · 800 B",
    "MONEY_ONLY / CHUNKED_4KB": "Tylko pieniądze · 4 KB",
    "DUAL_WALLET / CHUNKED_800B": "Dwa portfele · 800 B",
    "DUAL_WALLET / CHUNKED_4KB": "Dwa portfele · 4 KB",
}

# --- kolory: stała kolejność slotów kategorycznych (paleta referencyjna, tryb jasny)
# kolor należy do wariantu, nie do pozycji na wykresie
GRAY = "#8c8c8c"
SLOTS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"]
COLOR = {NO_SYNC: GRAY, V_800: SLOTS[0], V_4K: SLOTS[1], V_FULL: SLOTS[2], V_DELTA: SLOTS[3],
         BLE_LO_4K: SLOTS[4], BLE_HI_4K: SLOTS[5], BLE_HI_FULL: SLOTS[6]}
BAR = SLOTS[0]          # słupki: kategoria niesiona przez etykietę osi, kolor tylko wyróżnia
BAR_ALT = SLOTS[1]
TEXT, TEXT2, GRID = "#191919", "#666666", "#e6e6e6"

plt.rcParams.update({
    "figure.dpi": 150, "savefig.dpi": 200, "font.size": 11,
    "axes.edgecolor": "#bdbdbd", "axes.labelcolor": TEXT2, "axes.titlecolor": TEXT,
    "axes.titlesize": 12, "axes.titleweight": "bold", "axes.spines.top": False,
    "axes.spines.right": False, "axes.grid": True, "grid.color": GRID, "grid.linewidth": 0.8,
    "xtick.color": TEXT2, "ytick.color": TEXT2, "legend.frameon": False,
    "figure.facecolor": "white", "axes.facecolor": "white",
})


# ============================================================================
# wczytywanie i statystyka
# ============================================================================
def _num(s: str):
    if s in ("", "None", "nan", "NaN"):
        return math.nan
    try:
        return float(s)
    except ValueError:
        return s


def load_runs(path: Path) -> dict:
    """{(scenario, variant): {metric: np.array po powtórzeniach (posortowane po rep)}}"""
    rows: dict = {}
    with open(path, newline="") as f:
        for r in csv.DictReader(f):
            rows.setdefault((r["scenario"], r["variant"]), []).append(r)
    out = {}
    for key, rs in rows.items():
        rs.sort(key=lambda r: int(r["rep"]))
        metrics = [k for k in rs[0] if k not in KEY_COLS and k not in ("rep", "budget")]
        out[key] = {m: np.array([_num(r[m]) for r in rs], float) for m in metrics}
        out[key]["rep"] = np.array([int(r["rep"]) for r in rs])
    return out


def ci95(a: np.ndarray):
    a = a[~np.isnan(a)]
    if len(a) == 0:
        return math.nan, math.nan, math.nan, 0
    m = float(a.mean())
    h = 1.96 * float(a.std(ddof=1)) / math.sqrt(len(a)) if len(a) > 1 else 0.0
    return m, m - h, m + h, len(a)


def paired_reduction(base: np.ndarray, var: np.ndarray, n_boot: int = 4000):
    """Redukcja straty względem NO_SYNC: 1 - mean(var)/mean(base), z bootstrapowym 95% CI.

    Powtórzenia są sparowane (wspólne liczby losowe: ten sam świat dla każdego wariantu),
    więc losujemy indeksy powtórzeń wspólnie dla obu wariantów.
    """
    ok = ~(np.isnan(base) | np.isnan(var))
    b, v = base[ok], var[ok]
    if len(b) == 0 or b.mean() == 0:
        return math.nan, math.nan, math.nan
    point = 1 - v.mean() / b.mean()
    idx = RNG.integers(0, len(b), size=(n_boot, len(b)))
    bm = b[idx].mean(1)
    boots = 1 - v[idx].mean(1) / np.where(bm == 0, np.nan, bm)
    lo, hi = np.nanpercentile(boots, [2.5, 97.5])
    return point, lo, hi


def get(runs, sc, var, metric):
    return runs.get((sc, var), {}).get(metric, np.array([math.nan]))


def mean(runs, sc, var, metric):
    return ci95(get(runs, sc, var, metric))[0]


def variants_of(runs, sc):
    order = {v: i for i, v in enumerate(MAIN + [FIFO_800, FIFO_4K] + list(SHORT))}
    return sorted({v for s, v in runs if s == sc}, key=lambda v: order.get(v, 999))


def label(v):
    return SHORT.get(v, v)


# ============================================================================
# formatowanie
# ============================================================================
def fmt(x, nd=0):
    if x is None or (isinstance(x, float) and math.isnan(x)):
        return "–"
    return f"{x:,.{nd}f}".replace(",", " ")


def fmt_ci(a, nd=0):
    m, lo, hi, n = ci95(a)
    if n == 0:
        return "–"
    return f"{fmt(m, nd)} ({fmt(lo, nd)}–{fmt(hi, nd)})"


def pct(x):
    return "–" if math.isnan(x) else f"{100 * x:.1f}%"


def md_table(header, rows):
    out = ["| " + " | ".join(header) + " |", "|" + "|".join("---" for _ in header) + "|"]
    out += ["| " + " | ".join(str(c) for c in r) + " |" for r in rows]
    return "\n".join(out)


# ============================================================================
# raport
# ============================================================================
def report(runs, meta) -> str:
    L = []
    scen = sorted({s for s, _ in runs})
    reps = {k: len(v["rep"]) for k, v in runs.items()}
    L.append("# Analiza wyników symulacji\n")
    L.append(f"Powtórzeń Monte Carlo na wariant: **{min(reps.values())}–{max(reps.values())}**"
             f" · seed {meta.get('seed')} · nadpisane N: {meta.get('clients_override')}"
             f" · czas symulacji: {meta.get('elapsed_s')} s\n")
    L.append("Wartości: średnia (95% przedział ufności średniej). Redukcja straty liczona względem "
             "NO_SYNC na sparowanych powtórzeniach (wspólne liczby losowe), CI z bootstrapu.\n")
    if min(reps.values()) < 20:
        L.append(f"> ⚠️ Tylko {min(reps.values())} powtórzeń — przedziały ufności są szerokie; "
                 "do wniosków na prezentację użyj ≥ 50.\n")

    # --- Q1 -----------------------------------------------------------------
    L.append("## Q1. Czy synchronizacja się opłaca? (strata na oszusta, PLN)\n")
    rows = []
    for sc in [s for s in ("S1", "S2", "S3") if s in scen]:
        base = get(runs, sc, NO_SYNC, "fraud_loss_per_attacker_pln")
        for v in variants_of(runs, sc):
            a = get(runs, sc, v, "fraud_loss_per_attacker_pln")
            red = (math.nan,) * 3 if v == NO_SYNC else paired_reduction(base, a)
            rows.append([sc, label(v), fmt_ci(a), fmt(mean(runs, sc, v, "fraud_pct_of_volume"), 3) + "%",
                         fmt(mean(runs, sc, v, "successful_double_spends_before_catch"), 1),
                         fmt(mean(runs, sc, v, "fraud_caught_pct"), 1) + "%",
                         "–" if v == NO_SYNC else f"{pct(red[0])} ({pct(red[1])}–{pct(red[2])})"])
    L.append(md_table(["scen.", "wariant", "strata/oszusta", "% obrotu", "udane double-spendy",
                       "złapani", "redukcja vs NO_SYNC"], rows))
    for sc in [s for s in ("S1", "S2", "S3") if s in scen]:
        r = paired_reduction(get(runs, sc, NO_SYNC, "fraud_loss_per_attacker_pln"),
                             get(runs, sc, V_800, "fraud_loss_per_attacker_pln"))
        L.append(f"\n- **{sc}:** już najtańszy wariant (QR 800 B przy kasie) obcina stratę o "
                 f"**{pct(r[0])}** (95% CI {pct(r[1])}–{pct(r[2])}).")
    fp = sum(np.nansum(v["false_positive_blocks"]) for v in runs.values())
    L.append(f"- Fałszywe blokady uczciwych klientów we wszystkich przebiegach: **{fmt(fp)}**.\n")

    # --- Q2 -----------------------------------------------------------------
    L.append("## Q2. Mijanki BLE na ulicy vs tylko przy kasie\n")
    rows = []
    for sc in [s for s in ("S1", "S2", "S3") if s in scen]:
        for v in (V_4K, BLE_LO_4K, BLE_HI_4K, V_FULL, BLE_HI_FULL):
            if (sc, v) not in runs:
                continue
            rows.append([sc, label(v), fmt_ci(get(runs, sc, v, "fraud_loss_per_attacker_pln")),
                         fmt(mean(runs, sc, v, "propagation_t50_min"), 1),
                         fmt(mean(runs, sc, v, "propagation_t90_min"), 1),
                         fmt(mean(runs, sc, v, "battery_drain_pct_10h"), 2) + "%",
                         fmt(mean(runs, sc, v, "ble_dropped_pct"), 1) + "%"])
    L.append(md_table(["scen.", "wariant", "strata/oszusta", "t50 [min]", "t90 [min]",
                       "bateria / 10 h", "urwane paczki BLE"], rows))
    if ("S1", BLE_HI_4K) in runs and ("S1", V_4K) in runs:
        dl = mean(runs, "S1", V_4K, "fraud_loss_per_attacker_pln") - mean(runs, "S1", BLE_HI_4K, "fraud_loss_per_attacker_pln")
        db = mean(runs, "S1", BLE_HI_4K, "battery_drain_pct_10h") - mean(runs, "S1", V_4K, "battery_drain_pct_10h")
        L.append(f"\n- **S1:** BLE 40 mA oszczędza {fmt(dl)} zł na oszuście kosztem **+{fmt(db, 1)} p.p. baterii** "
                 f"u *każdego* z ~{fmt(meta.get('n_clients_S1', 2000))} uczciwych klientów.\n")

    # --- Q3 -----------------------------------------------------------------
    L.append("## Q3. Pełny stan vs paczki o stałym budżecie (S1)\n")
    rows = []
    for v in (V_800, V_4K, V_DELTA, V_FULL):
        if ("S1", v) not in runs:
            continue
        rows.append([label(v), fmt_ci(get(runs, "S1", v, "fraud_loss_per_attacker_pln")),
                     fmt(mean(runs, "S1", v, "propagation_t50_min"), 1),
                     fmt(mean(runs, "S1", v, "propagation_reach90_pct"), 1) + "%",
                     fmt(mean(runs, "S1", v, "avg_packet_bytes")),
                     fmt(mean(runs, "S1", v, "max_packet_bytes"))])
    L.append(md_table(["wariant", "strata/oszusta", "t50 [min]", "zasięg 90%", "śr. paczka [B]",
                       "maks. paczka [B]"], rows))
    full, delta = mean(runs, "S1", V_FULL, "avg_packet_bytes"), mean(runs, "S1", V_DELTA, "avg_packet_bytes")
    if not math.isnan(full) and full > 0:
        L.append(f"\n- DELTA_SET_RECON zmniejsza średnią paczkę tylko o **{pct(1 - delta / full)}** względem "
                 "FULL_STATE — sprawdź w `sim.py`, względem czego liczona jest delta.\n")

    # --- S4 -----------------------------------------------------------------
    if "S4" in scen:
        L.append("## S4. Atak zalewu bufora: FIFO vs kolejka priorytetowa\n")
        rows = [[label(v), fmt_ci(get(runs, "S4", v, "fraud_loss_per_attacker_pln")),
                 fmt(mean(runs, "S4", v, "fraud_caught_pct"), 1) + "%",
                 fmt(mean(runs, "S4", v, "propagation_t50_min"), 1)] for v in variants_of(runs, "S4")]
        L.append(md_table(["wariant", "strata/oszusta", "złapani", "t50 [min]"], rows) + "\n")

    # --- Q4 -----------------------------------------------------------------
    if "S5" in scen:
        L.append("## Q4. Dwa portfele — sklonowana darmowa e-Recepta (S5)\n")
        rows = [[label(v), fmt_ci(get(runs, "S5", v, "fraud_loss_per_attacker_pln")),
                 fmt(mean(runs, "S5", v, "successful_double_spends_before_catch"), 1),
                 fmt(mean(runs, "S5", v, "fraud_caught_pct"), 1) + "%"] for v in variants_of(runs, "S5")]
        L.append(md_table(["wariant", "strata/oszusta (wart. rynkowa)", "udane wykupy klonów", "złapani"], rows))
        for b in ("800B", "4KB"):
            mo, dw = f"MONEY_ONLY / CHUNKED_{b}", f"DUAL_WALLET / CHUNKED_{b}"
            if ("S5", mo) in runs and ("S5", dw) in runs:
                r = paired_reduction(get(runs, "S5", mo, "fraud_loss_per_attacker_pln"),
                                     get(runs, "S5", dw, "fraud_loss_per_attacker_pln"))
                L.append(f"\n- **{b}:** nullifier e-Recept obcina stratę o **{pct(r[0])}** "
                         f"(95% CI {pct(r[1])}–{pct(r[2])}) względem synchronizacji samych pieniędzy.")
        L.append("")

    # --- Q5 -----------------------------------------------------------------
    L.append("## Q5. Telemetria braków dla sztabu (% punktów w mieście, S1)\n")
    rows = []
    for v in (NO_SYNC, V_800, V_4K, V_FULL, BLE_HI_4K):
        if ("S1", v) not in runs:
            continue
        rows.append([label(v)] + [fmt(mean(runs, "S1", v, f"telemetry_coverage_{k}_starlink_pct_{h}h"), 1) + "%"
                                  for k in (1, 2) for h in (2, 5, 10)])
    L.append(md_table(["wariant", "1 Starlink 2 h", "5 h", "10 h", "2 Starlinki 2 h", "5 h", "10 h"], rows) + "\n")
    return "\n".join(L)


def write_stats_csv(runs, path: Path):
    metrics = [m for m in next(iter(runs.values())) if m != "rep"]
    with open(path, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["scenario", "variant", "metric", "n", "mean", "ci95_lo", "ci95_hi", "median", "p95"])
        for (sc, v) in sorted(runs):
            for m in metrics:
                a = runs[(sc, v)][m]
                mu, lo, hi, n = ci95(a)
                a = a[~np.isnan(a)]
                w.writerow([sc, v, m, n] + [None if math.isnan(x) else round(x, 4) for x in
                                            (mu, lo, hi, float(np.median(a)) if n else math.nan,
                                             float(np.percentile(a, 95)) if n else math.nan)])


# ============================================================================
# wykresy
# ============================================================================
def hbars(ax, runs, sc, variants, metric, title, unit="", nd=0, colors=None):
    vs = [v for v in variants if (sc, v) in runs]
    stats = [ci95(get(runs, sc, v, metric)) for v in vs]
    y = np.arange(len(vs))[::-1]
    m = np.array([s[0] for s in stats])
    err = np.array([[s[0] - s[1] for s in stats], [s[2] - s[0] for s in stats]])
    cols = colors or [GRAY if v == NO_SYNC else BAR for v in vs]
    ax.barh(y, m, height=0.62, color=cols, edgecolor="white", linewidth=2)
    ax.errorbar(m, y, xerr=np.nan_to_num(err), fmt="none", ecolor=TEXT, elinewidth=1, capsize=3)
    ax.set_yticks(y, [label(v) for v in vs])
    ax.set_title(title, loc="left")
    ax.grid(axis="y", visible=False)
    top = np.nanmax(m + np.nan_to_num(err[1])) if len(m) else 1
    ax.set_xlim(0, top * 1.22 if top > 0 else 1)
    for yi, mi, e in zip(y, m, np.nan_to_num(err[1])):
        if not math.isnan(mi):
            ax.text(mi + e + top * 0.015, yi, f"{fmt(mi, nd)}{unit}", va="center", color=TEXT, fontsize=10)
    ax.tick_params(axis="y", length=0)


def save(fig, out: Path, name: str, note: str = ""):
    if note:
        fig.text(0.01, 0.005, note, fontsize=8, color=TEXT2, ha="left", va="bottom")
    fig.savefig(out / name, bbox_inches="tight")
    plt.close(fig)
    print(f"  {name}")


def chart_1(runs, out, n_note):
    scs = [s for s in ("S1", "S2", "S3") if s in {k[0] for k in runs}]
    titles = {"S1": "S1 · dzień, oszuści lokalni", "S2": "S2 · oszust mobilny", "S3": "S3 · noc, mały ruch"}
    fig, axes = plt.subplots(len(scs), 1, figsize=(9, 3.6 * len(scs)), squeeze=False)
    for ax, sc in zip(axes[:, 0], scs):
        hbars(ax, runs, sc, MAIN, "fraud_loss_per_attacker_pln", titles[sc], " zł")
        ax.set_xlabel("strata na jednego oszusta [PLN]")
    fig.suptitle("Synchronizacja przez kasy obcina straty z oszustw", x=0.01, ha="left",
                 fontsize=14, fontweight="bold", color=TEXT)
    fig.tight_layout()
    save(fig, out, "chart_1_fraud_loss_comparison.png", n_note)


def chart_2(runs, out, n_note):
    vs = [V_4K, BLE_LO_4K, BLE_HI_4K, V_FULL, BLE_HI_FULL]
    cols = [COLOR[v] for v in vs if ("S1", v) in runs]
    panels = [("fraud_loss_per_attacker_pln", "Strata na oszusta", " zł", 0),
              ("propagation_t50_min", "Czas dotarcia do 50% sklepów", " min", 0),
              ("battery_drain_pct_10h", "Zużycie baterii klienta / 10 h", "%", 1),
              ("ble_dropped_pct", "Urwane paczki BLE", "%", 0)]
    fig, axes = plt.subplots(2, 2, figsize=(12, 6.5))
    for ax, (m, t, u, nd) in zip(axes.flat, panels):
        hbars(ax, runs, "S1", vs, m, t, u, nd, colors=cols)
    for ax in axes[:, 1]:
        ax.set_yticklabels([])
    fig.suptitle("S1 · mijanki BLE na ulicy: niższe straty kosztem baterii wszystkich klientów", x=0.01, ha="left",
                 fontsize=14, fontweight="bold", color=TEXT)
    fig.tight_layout()
    save(fig, out, "chart_2_ble_vs_vertex_tradeoff.png", n_note)


def chart_3(ts, out, n_note):
    series = ts["series"].get("S1", {})
    binm = ts.get("bin_minutes", 10)
    fig, ax = plt.subplots(figsize=(10, 5.2))
    for v in (V_FULL, V_DELTA, BLE_HI_FULL, V_4K, V_800):
        if v not in series:
            continue
        y = np.array(series[v], float)
        x = (np.arange(len(y)) + 0.5) * binm / 60
        y = np.where(y > 0, y, np.nan)
        ax.plot(x, y, color=COLOR[v], linewidth=2, label=label(v))
    ax.set_yscale("log")
    ax.set_yticks([200, 500, 1000, 4000, 10000, 30000], ["200 B", "500 B", "1 KB", "4 KB", "10 KB", "30 KB"])
    ax.set_xlabel("godzina blackoutu")
    ax.set_ylabel("średni rozmiar paczki (skala log.)")
    ax.set_xlim(0, 10)
    ax.legend(loc="upper left", fontsize=9)
    ax.set_title("S1 · pełny stan rośnie z czasem, paczki z budżetem mają stały rozmiar", loc="left")
    fig.tight_layout()
    save(fig, out, "chart_3_packet_size_scaling.png",
         n_note.split(" · ")[0] + " · średnia z powtórzeń w 10-minutowych przedziałach")


def chart_4(runs, out, n_note):
    fig, (a, b) = plt.subplots(1, 2, figsize=(13, 5), gridspec_kw=dict(width_ratios=[1, 1.05]))
    vs = variants_of(runs, "S5")
    cols = [GRAY if v == NO_SYNC else (BAR_ALT if v.startswith("MONEY") else BAR) for v in vs]
    hbars(a, runs, "S5", vs, "fraud_loss_per_attacker_pln", "(A) S5 · klon darmowej e-Recepty", " zł", colors=cols)
    a.set_xlabel("strata na oszusta, wartość rynkowa leków [PLN]")
    hours = [2, 5, 10]   # symulacja mierzy zasięg tylko w tych punktach
    for v in (NO_SYNC, V_800, V_4K, BLE_HI_4K):
        if ("S1", v) not in runs:
            continue
        y = [mean(runs, "S1", v, f"telemetry_coverage_1_starlink_pct_{h}h") for h in hours]
        b.plot(hours, y, color=COLOR[v], linewidth=2, marker="o", markersize=6, label=label(v),
               markeredgecolor="white", markeredgewidth=1.5)
    b.set_xticks(hours, [f"{h} h" for h in hours])
    b.set_ylim(0, 105)
    b.set_ylabel("% punktów w mieście widocznych dla sztabu")
    b.set_title("(B) S1 · telemetria braków przez 1 punkt ze Starlinkiem", loc="left")
    b.legend(loc="lower right", fontsize=9)
    fig.tight_layout()
    save(fig, out, "chart_4_dual_wallet_rx_and_telemetry.png", n_note)


def chart_5(runs, out, n_note):
    if "S4" not in {k[0] for k in runs}:
        return
    vs = variants_of(runs, "S4")
    cols = [GRAY if v == NO_SYNC else (BAR_ALT if "FIFO" in v else BAR) for v in vs]
    fig, (a, b) = plt.subplots(1, 2, figsize=(12, 4.2))
    hbars(a, runs, "S4", vs, "fraud_loss_per_attacker_pln", "Strata na oszusta", " zł", colors=cols)
    hbars(b, runs, "S4", vs, "fraud_caught_pct", "Odsetek złapanych oszustów", "%", colors=cols)
    b.set_yticklabels([])
    fig.suptitle("S4 · zalew bufora 50 mikro-transakcjami: FIFO vs kolejka priorytetowa", x=0.01,
                 ha="left", fontsize=14, fontweight="bold", color=TEXT)
    fig.tight_layout()
    save(fig, out, "chart_5_buffer_flood_fifo_vs_priority.png", n_note)


# ============================================================================
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--results", type=Path, default=HERE / "results")
    ap.add_argument("--out", type=Path, default=None)
    args = ap.parse_args()
    out = args.out or args.results / "analysis"
    out.mkdir(parents=True, exist_ok=True)

    runs = load_runs(args.results / "raw_runs.csv")
    meta = {}
    sm = args.results / "summary_metrics.json"
    if sm.exists():
        meta = json.load(open(sm)).get("meta", {})
        s1 = meta.get("scenarios", {}).get("S1", {})
        meta["n_clients_S1"] = meta.get("clients_override") or s1.get("n_clients", 2000)
    ts = json.load(open(args.results / "packet_bytes_timeseries.json"))
    n = min(len(v["rep"]) for v in runs.values())
    n_note = f"Monte Carlo: {n} powtórzeń na wariant · wąsy = 95% CI średniej"

    rep = report(runs, meta)
    (out / "report.md").write_text(rep, encoding="utf-8")
    write_stats_csv(runs, out / "variant_stats.csv")
    print(rep)
    print(f"\nWykresy -> {out}")
    chart_1(runs, out, n_note)
    chart_2(runs, out, n_note)
    chart_3(ts, out, n_note)
    chart_4(runs, out, n_note)
    chart_5(runs, out, n_note)
    print(f"Raport -> {out / 'report.md'}")


if __name__ == "__main__":
    main()
