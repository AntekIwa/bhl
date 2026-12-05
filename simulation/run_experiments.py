"""Monte Carlo: scenariusze S1-S5 x warianty protokołu -> simulation/results/.

Użycie:
    python run_experiments.py                 # 20 powtórzeń, wszystkie scenariusze
    python run_experiments.py --reps 5 --scenarios S1,S5
    python run_experiments.py --clients 5000  # skalowanie populacji (S1, S2, S4, S5)
"""
from __future__ import annotations

import argparse
import csv
import json
import math
import os
import time
from dataclasses import asdict, replace
from multiprocessing import Pool
from pathlib import Path

import numpy as np

from sim import Scenario, Variant, run_one

RESULTS = Path(__file__).parent / "results"

SCENARIOS = {
    "S1": Scenario("S1", "Dzień / szczyt blackoutu (oszuści lokalni)"),
    "S2": Scenario("S2", "Oszust mobilny (skoki między dzielnicami)", fraud_mode="mobile"),
    "S3": Scenario("S3", "Noc / mały ruch", n_clients=200, stores_per_district=2,
                   pharmacies_per_district=1, n_fraud=3, panic=False, visits=(1, 2)),
    "S4": Scenario("S4", "Atak zalewu bufora (50 mikro-tx)", flood_micro_tx=50),
    "S5": Scenario("S5", "Dwa Portfele: sklonowana darmowa e-Recepta", fraud_mode="rx"),
}

NO_SYNC = Variant("NO_SYNC", topology="NO_SYNC", packing="-", budget=0)
V_800 = Variant("VERTEX_ONLY / CHUNKED_800B", budget=800)
V_4K = Variant("VERTEX_ONLY / CHUNKED_4KB", budget=4000)
V_FULL = Variant("VERTEX_ONLY / FULL_STATE", packing="FULL_STATE", budget=0)
V_DELTA = Variant("VERTEX_ONLY / DELTA_SET_RECON", packing="DELTA_SET_RECON", budget=0)
BLE_HI_4K = Variant("STREET_BLE_40mA / CHUNKED_4KB", topology="VERTEX_PLUS_STREET_BLE", budget=4000)
BLE_LO_4K = Variant("STREET_BLE_5mA / CHUNKED_4KB", topology="VERTEX_PLUS_STREET_BLE",
                    budget=4000, ble_power="lo")
BLE_HI_FULL = Variant("STREET_BLE_40mA / FULL_STATE", topology="VERTEX_PLUS_STREET_BLE",
                      packing="FULL_STATE", budget=0)
FIFO_800 = Variant("VERTEX_ONLY / FIFO_800B", packing="CHUNKED_FIFO", budget=800)
FIFO_4K = Variant("VERTEX_ONLY / FIFO_4KB", packing="CHUNKED_FIFO", budget=4000)


def money_only(v: Variant) -> Variant:
    return replace(v, name=v.name.replace("VERTEX_ONLY", "MONEY_ONLY"), wallet_mode="MONEY_ONLY_SYNC")


def dual(v: Variant) -> Variant:
    return replace(v, name=v.name.replace("VERTEX_ONLY", "DUAL_WALLET"))


MAIN = [NO_SYNC, V_800, V_4K, V_FULL, V_DELTA, BLE_HI_4K, BLE_LO_4K, BLE_HI_FULL]
VARIANTS = {
    "S1": MAIN,
    "S2": MAIN,
    "S3": MAIN,
    "S4": [NO_SYNC, FIFO_800, V_800, FIFO_4K, V_4K, V_FULL],
    "S5": [NO_SYNC, money_only(V_800), dual(V_800), money_only(V_4K), dual(V_4K)],
}

METRICS = [
    "fraud_loss_total_pln", "fraud_loss_per_attacker_pln", "fraud_pct_of_volume",
    "successful_double_spends_before_catch", "fraud_caught_pct",
    "propagation_t50_min", "propagation_t90_min", "propagation_reach90_pct",
    "avg_packet_bytes", "max_packet_bytes", "battery_drain_pct_10h",
    "ble_exchanges", "ble_dropped_packets", "ble_dropped_pct",
    "telemetry_coverage_1_starlink_pct_2h", "telemetry_coverage_1_starlink_pct_5h",
    "telemetry_coverage_1_starlink_pct_10h", "telemetry_coverage_2_starlink_pct_2h",
    "telemetry_coverage_2_starlink_pct_5h", "telemetry_coverage_2_starlink_pct_10h",
    "honest_volume_pln", "false_positive_blocks",
]


def _job(args):
    sc, var, rep, seed = args
    m = run_one(sc, var, seed)
    m.update(scenario=sc.name, variant=var.name, topology=var.topology, packing=var.packing,
             budget=var.budget, wallet_mode=var.wallet_mode, rep=rep, seed=seed)
    return m


def stats(xs):
    a = np.array([x for x in xs if x is not None and not (isinstance(x, float) and math.isnan(x))], float)
    if not len(a):
        return dict(mean=None, median=None, p95=None, n=0)
    return dict(mean=float(a.mean()), median=float(np.median(a)),
                p95=float(np.percentile(a, 95)), n=int(len(a)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--reps", type=int, default=20)
    ap.add_argument("--scenarios", default="S1,S2,S3,S4,S5")
    ap.add_argument("--workers", type=int, default=max(1, (os.cpu_count() or 2) - 1))
    ap.add_argument("--clients", type=int, default=None, help="nadpisz N dla S1/S2/S4/S5")
    ap.add_argument("--seed", type=int, default=2026)
    args = ap.parse_args()

    RESULTS.mkdir(exist_ok=True)
    jobs = []
    for sname in args.scenarios.split(","):
        sc = SCENARIOS[sname]
        if args.clients and sname != "S3":
            sc = replace(sc, n_clients=args.clients)
        for var in VARIANTS[sname]:
            for rep in range(args.reps):
                # wspólne liczby losowe: ten sam świat dla każdego wariantu w danym powtórzeniu
                jobs.append((sc, var, rep, args.seed * 1000 + rep))

    print(f"{len(jobs)} przebiegów na {args.workers} procesach...")
    t0 = time.time()
    runs = []
    with Pool(args.workers) as pool:
        for i, r in enumerate(pool.imap_unordered(_job, jobs, chunksize=2), 1):
            runs.append(r)
            if i % 50 == 0 or i == len(jobs):
                print(f"  {i}/{len(jobs)}  ({time.time() - t0:.0f} s)")

    # --- surowe przebiegi ------------------------------------------------------
    key_cols = ["scenario", "variant", "topology", "packing", "budget", "wallet_mode", "rep", "seed"]
    with open(RESULTS / "raw_runs.csv", "w", newline="") as f:
        wr = csv.DictWriter(f, fieldnames=key_cols + METRICS)
        wr.writeheader()
        for r in sorted(runs, key=lambda r: (r["scenario"], r["variant"], r["rep"])):
            wr.writerow({k: r[k] for k in key_cols + METRICS})

    # --- agregaty --------------------------------------------------------------
    groups: dict = {}
    for r in runs:
        groups.setdefault((r["scenario"], r["variant"]), []).append(r)
    summary, timeseries = [], {}
    order = {(s, v.name): (i, j) for i, s in enumerate(VARIANTS) for j, v in enumerate(VARIANTS[s])}
    for (sname, vname), rs in sorted(groups.items(), key=lambda kv: order.get(kv[0], (99, 99))):
        r0 = rs[0]
        row = dict(scenario=sname, scenario_desc=SCENARIOS[sname].desc, variant=vname,
                   topology=r0["topology"], packing=r0["packing"], budget_bytes=r0["budget"],
                   wallet_mode=r0["wallet_mode"], reps=len(rs))
        for m in METRICS:
            st = stats([r[m] for r in rs])
            for k in ("mean", "median", "p95"):
                row[f"{m}_{k}"] = st[k]
        summary.append(row)
        ts = np.array([r["_bytes_ts"] for r in rs], float)
        timeseries.setdefault(sname, {})[vname] = ts.mean(axis=0).tolist()

    cols = list(summary[0].keys())
    with open(RESULTS / "summary_metrics.csv", "w", newline="") as f:
        wr = csv.DictWriter(f, fieldnames=cols)
        wr.writeheader()
        for row in summary:
            wr.writerow({k: ("" if v is None else (round(v, 3) if isinstance(v, float) else v))
                         for k, v in row.items()})
    meta = dict(reps=args.reps, seed=args.seed, clients_override=args.clients,
                scenarios={k: asdict(v) for k, v in SCENARIOS.items()},
                elapsed_s=round(time.time() - t0, 1))
    with open(RESULTS / "summary_metrics.json", "w") as f:
        json.dump(dict(meta=meta, results=summary), f, indent=2, ensure_ascii=False)
    with open(RESULTS / "packet_bytes_timeseries.json", "w") as f:
        json.dump(dict(bin_minutes=10, series=timeseries), f, indent=1)

    print(f"Gotowe w {time.time() - t0:.0f} s -> {RESULTS}")
    print(f"{'scen':4} {'wariant':38} {'strata/oszusta':>14} {'%obrotu':>8} {'t50':>6} {'bateria%':>8} {'pkt B':>8}")
    for row in summary:
        def g(k, fmt):
            v = row[k]
            return format(v, fmt) if v is not None else "-"
        print(f"{row['scenario']:4} {row['variant']:38} {g('fraud_loss_per_attacker_pln_mean', '14.0f')}"
              f" {g('fraud_pct_of_volume_mean', '8.3f')} {g('propagation_t50_min_mean', '6.1f')}"
              f" {g('battery_drain_pct_10h_mean', '8.2f')} {g('avg_packet_bytes_mean', '8.0f')}")


if __name__ == "__main__":
    main()
