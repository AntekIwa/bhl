"""Symulator protokołu offline-first "Dwa Portfele" (Piggyback Gossip / Throwbox).

Model zgodny z docs/SIMULATION_SPEC.md:
- miasto 2x2 dzielnice, M punktów (sklepy + apteki), N klientów, K oszustów,
- symulacja zdarzeniowa (kolejki FIFO przy kasach) z tyknięciem co 1 minutę
  (mijanki BLE, telemetria, pomiar propagacji),
- stan CRDT trzymany jako macierze numpy [węzeł x rekord]
  (węzły = terminale + telefony, rekordy = portfele / nullifiery e-Recept).
"""
from __future__ import annotations

import heapq
from dataclasses import dataclass, field

import numpy as np

# --- rozmiary rekordów (Protobuf, patrz ARCHITECTURE_AND_PROTOCOL.md) -------
HEADER_B = 72        # signer_id 4 B + podpis 64 B + epoch_minute 4 B
WALLET_REC_B = 18    # wallet_id 8 + seq/spent/flags/hop varint + hash 4
RX_REC_B = 10        # rx_hash_short 8 + hop 1 + tag 1
TELE_REC_B = 12      # store_id 4 + braki (bitmapa) 4 + czas 4

FORK = 1             # bit flagi FORK_DETECTED

# --- energia ---------------------------------------------------------------
BATTERY_MAH = 3600.0
SCREEN_MA = 350.0            # ekran + kamera przy skanowaniu QR
BLE_TX_MA = 15.0             # aktywne radio BLE podczas transferu
BLE_THROUGHPUT_BPS = 10_000  # efektywna przepustowość mijanki
COUNTER_BLE_BPS = 50_000     # BLE / Wi-Fi Direct przy kasie (FULL / DELTA)
QR_ANIM_BPS = 1_500          # animowany QR (~3 kl./s x 500 B)

ENC_RATE = 3.75e-3   # szansa mijanki (10 m) na parę osób na ulicy w dzielnicy / min


@dataclass(frozen=True)
class Scenario:
    name: str
    desc: str
    n_clients: int = 2000
    stores_per_district: int = 10
    pharmacies_per_district: int = 3
    n_fraud: int = 5
    fraud_mode: str = "local"        # local | mobile | rx
    flood_micro_tx: int = 0          # S4: mikro-transakcje po każdym oszustwie
    limit: float = 300.0
    max_tx: float = 80.0
    T: int = 600
    panic: bool = True
    visits: tuple = (2, 3, 4)
    p_cross: float = 0.15
    rx_share: float = 0.30           # odsetek klientów z e-Receptą do wykupienia
    rx_market_value: float = 150.0


@dataclass(frozen=True)
class Variant:
    name: str
    topology: str = "VERTEX_ONLY"            # NO_SYNC | VERTEX_ONLY | VERTEX_PLUS_STREET_BLE
    packing: str = "CHUNKED_PRIORITY"        # FULL_STATE | DELTA_SET_RECON | CHUNKED_PRIORITY | CHUNKED_FIFO
    budget: int = 800                        # bajty (tylko CHUNKED_*)
    wallet_mode: str = "DUAL_WALLET_NULLIFIER_SYNC"   # albo MONEY_ONLY_SYNC
    ble_power: str = "hi"                    # hi = 40 mA, lo = 5 mA

    @property
    def sync(self) -> bool:
        return self.topology != "NO_SYNC"

    @property
    def ble(self) -> bool:
        return self.topology == "VERTEX_PLUS_STREET_BLE"


BLE_PARAMS = {"hi": dict(scan_ma=40.0, p_disc=0.90), "lo": dict(scan_ma=5.0, p_disc=0.20)}
IOS_SHARE = 0.30


@dataclass
class World:
    """Wszystko, co zależy tylko od scenariusza i ziarna (wspólne dla wariantów)."""
    M: int
    store_dist: np.ndarray
    store_pharm: np.ndarray
    dist_stores: list
    home: np.ndarray
    visits: list            # per klient: lista (czas_przybycia, sklep, czas_dojścia)
    has_rx: np.ndarray
    android: np.ndarray
    fraud_home: np.ndarray
    fraud_start: np.ndarray
    starlink: tuple


def neighbors(d: int) -> list[int]:
    x, y = d % 2, d // 2
    return [(1 - x) + 2 * y, x + 2 * (1 - y)]


def build_world(sc: Scenario, rng: np.random.Generator) -> World:
    D = 4
    spd, ppd = sc.stores_per_district, sc.pharmacies_per_district
    M = D * spd
    store_dist = np.repeat(np.arange(D), spd)
    store_pharm = np.tile(np.r_[np.zeros(spd - ppd, bool), np.ones(ppd, bool)], D)
    dist_stores = [np.flatnonzero(store_dist == d) for d in range(D)]

    N = sc.n_clients
    home = rng.integers(0, D, N)
    has_rx = rng.random(N) < sc.rx_share
    android = rng.random(N) >= IOS_SHARE

    # profil natężenia ruchu (panic buying w godzinach 1-4)
    if sc.panic:
        w = np.array([1.0, 2.5, 2.5, 2.5, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8])
    else:
        w = np.ones(10)
    hours = len(w)
    w = w / w.sum()

    visits = []
    for c in range(N):
        n = int(rng.choice(sc.visits))
        hrs = rng.choice(hours, size=n, p=w)
        times = np.sort(hrs * 60 + rng.random(n) * 60)
        for i in range(1, n):
            times[i] = max(times[i], times[i - 1] + 30)
        times = times[times < sc.T - 10]
        hd = home[c]
        favs = rng.choice(dist_stores[hd], size=min(3, spd), replace=False)
        plan = []
        need_pharm = bool(has_rx[c])
        for i, t in enumerate(times):
            if rng.random() < sc.p_cross:
                d = neighbors(hd)[rng.integers(2)]
                s = int(rng.choice(dist_stores[d]))
            elif rng.random() < 0.6:
                s = int(rng.choice(favs))
            else:
                s = int(rng.choice(dist_stores[hd]))
            if need_pharm and i == len(times) - 1 and not any(store_pharm[p[1]] for p in plan):
                s = int(rng.choice(dist_stores[hd][store_pharm[dist_stores[hd]]]))
            plan.append((float(t), s, float(rng.uniform(5, 15))))
        visits.append(plan)

    K = sc.n_fraud
    fraud_home = rng.integers(0, D, K)
    fraud_start = rng.uniform(30, 120, K) if sc.panic else rng.uniform(0, 120, K)
    s1 = int(rng.choice(dist_stores[0]))
    s2 = int(rng.choice(dist_stores[3]))
    return World(M, store_dist, store_pharm, dist_stores, home, visits, has_rx,
                 android, fraud_home, fraud_start, (s1, s2))


class Sim:
    def __init__(self, sc: Scenario, var: Variant, seed: int):
        self.sc, self.var = sc, var
        wrng = np.random.default_rng(seed)
        self.w = build_world(sc, wrng)
        self.wrng = np.random.default_rng(seed + 10_000_019)   # losowość świata w trakcie
        self.prng = np.random.default_rng(seed + 20_000_033)   # losowość protokołu
        w = self.w
        N, K, M = sc.n_clients, sc.n_fraud, w.M

        # --- układ kolumn (rekordów) -------------------------------------------
        self.c_fraud = N + np.arange(K)
        nsyb = sc.flood_micro_tx
        self.c_sybil = N + K + np.arange(K * nsyb).reshape(K, nsyb)
        base = N + K + K * nsyb
        rx_clients = np.flatnonzero(w.has_rx)
        self.c_rx_client = np.full(N, -1)
        self.c_rx_client[rx_clients] = base + np.arange(len(rx_clients))
        base += len(rx_clients)
        self.c_rx_fraud = base + np.arange(K) if sc.fraud_mode == "rx" else np.array([], int)
        W = base + len(self.c_rx_fraud)
        self.is_rx = np.zeros(W, bool)
        self.is_rx[self.c_rx_client[rx_clients]] = True
        self.is_rx[self.c_rx_fraud] = True
        self.rec_size = np.where(self.is_rx, RX_REC_B, WALLET_REC_B)
        self.sync_cols = np.ones(W, bool)
        if var.wallet_mode == "MONEY_ONLY_SYNC":
            self.sync_cols &= ~self.is_rx

        # --- stan CRDT: węzły = M terminali + N telefonów --------------------
        nodes = M + N
        self.seq = np.zeros((nodes, W), np.int16)
        self.spent = np.zeros((nodes, W), np.float32)
        self.h = np.zeros((nodes, W), np.int32)
        self.flg = np.zeros((nodes, W), np.int8)
        self.ts = np.full((nodes, W), -1.0, np.float32)
        self.amt = np.zeros((nodes, W), np.float32)
        self.tele = np.full((nodes, M), -1.0, np.float32)
        self.M, self.N, self.K, self.W = M, N, K, W

        # --- liczniki --------------------------------------------------------
        self.honest_volume = 0.0
        self.fraud_accepted = np.zeros(K)
        self.fraud_n_acc = np.zeros(K, int)
        self.fraud_caught = np.zeros(K, bool)
        self.fraud_visited = [set() for _ in range(K)]
        self.fraud_pos = w.fraud_home.copy()
        self.false_positive = 0
        self.pkt_bytes = []                        # paczki terminal -> klient
        nb = sc.T // 10
        self.ts_bytes_sum = np.zeros(nb)
        self.ts_bytes_cnt = np.zeros(nb)
        self.energy_mah = np.zeros(N)
        self.ble_exchanges = 0
        self.ble_dropped = 0
        self.free_at = np.zeros(M)
        self.out_end = np.full(N, -1.0)
        self.out_dist = np.zeros(N, int)
        self.tele_cov = {}
        # pomiar propagacji (próbka transakcji uczciwych)
        self.samples = []   # [wallet, seq, t0, district, t50, t90]

    # ------------------------------------------------------------------ gossip
    def build_packet(self, s: int, r: int, t: float):
        v, sc = self.var, self.sc
        known = np.flatnonzero((self.seq[s] > 0) & self.sync_cols)
        tknown = np.flatnonzero(self.tele[s] >= 0)
        if v.packing == "FULL_STATE":
            idx, tidx = known, tknown
            nbytes = HEADER_B + int(self.rec_size[idx].sum()) + TELE_REC_B * len(tidx)
        elif v.packing == "DELTA_SET_RECON":
            newer = (self.seq[s, known] > self.seq[r, known]) | (
                (self.flg[s, known] & ~self.flg[r, known]) != 0)
            idx = known[newer]
            tidx = tknown[self.tele[s, tknown] > self.tele[r, tknown]]
            d = len(idx) + len(tidx)
            # Minisketch-like: szkic ~8 B / różnicę + stały narzut
            payload = int(self.rec_size[idx].sum()) + TELE_REC_B * len(tidx)
            # przy dużej różnicy taniej wysłać pełny stan (+16 B flaga) niż szkic
            full = int(self.rec_size[known].sum()) + TELE_REC_B * len(tknown) + 16
            nbytes = HEADER_B + min(64 + 8 * d + payload, full)
        else:
            B = v.budget
            slots = max(2, (B // 10) // TELE_REC_B)
            if len(tknown) > slots:
                own = tknown[tknown == s] if s < self.M else tknown[:0]
                rest = tknown[tknown != s] if s < self.M else tknown
                pick = self.prng.choice(rest, size=slots - len(own), replace=False)
                tidx = np.r_[own, pick]
            else:
                tidx = tknown
            budget = B - HEADER_B - TELE_REC_B * len(tidx)
            if len(known):
                tsk = self.ts[s, known]
                if v.packing == "CHUNKED_FIFO":
                    order = np.argsort(-tsk, kind="stable")
                else:
                    fork = (self.flg[s, known] & FORK) != 0
                    fresh = (t - tsk) <= 30
                    high = (self.spent[s, known] >= 0.5 * sc.limit) & ~self.is_rx[known]
                    tier = np.where(fork, 0, np.where(fresh, 1, np.where(high, 2, 3)))
                    sec = np.where(tier == 1, -self.amt[s, known], -tsk)
                    sec = np.where(tier == 3, self.prng.random(len(known)), sec)
                    order = np.lexsort((sec, tier))
                sizes = self.rec_size[known[order]]
                n = int(np.searchsorted(np.cumsum(sizes), budget, side="right"))
                idx = known[order[:n]]
            else:
                idx = known
            nbytes = HEADER_B + int(self.rec_size[idx].sum()) + TELE_REC_B * len(tidx)
        return idx, tidx, nbytes

    def merge(self, s: int, r: int, idx: np.ndarray, tidx: np.ndarray, t: float):
        if len(idx):
            rs, ss = self.seq[r, idx], self.seq[s, idx]
            fork_new = (rs > 0) & (rs == ss) & (self.h[r, idx] != self.h[s, idx])
            newer = ss > rs
            ui = idx[newer]
            self.seq[r, ui] = self.seq[s, ui]
            self.h[r, ui] = self.h[s, ui]
            self.amt[r, ui] = self.amt[s, ui]
            self.spent[r, idx] = np.maximum(self.spent[r, idx], self.spent[s, idx])
            self.flg[r, idx] |= self.flg[s, idx]
            self.ts[r, idx] = np.maximum(self.ts[r, idx], self.ts[s, idx])
            fi = idx[fork_new]
            if len(fi):
                self.flg[r, fi] |= FORK
                self.ts[r, fi] = t
        if len(tidx):
            self.tele[r, tidx] = np.maximum(self.tele[r, tidx], self.tele[s, tidx])

    def exchange(self, s, r, t):
        idx, tidx, nbytes = self.build_packet(s, r, t)
        self.merge(s, r, idx, tidx, t)
        return nbytes

    def counter_energy(self, nbytes: int) -> float:
        """mAh zużyte przez telefon klienta na wymianę przy kasie."""
        v = self.var
        if v.packing in ("FULL_STATE", "DELTA_SET_RECON"):
            sec_screen, sec_radio = 2.5, nbytes / COUNTER_BLE_BPS
            return (SCREEN_MA * sec_screen + BLE_TX_MA * sec_radio) / 3600
        sec = 2.5 if nbytes <= 1000 else 2.5 + nbytes / QR_ANIM_BPS
        return SCREEN_MA * sec / 3600

    def write(self, node, col, seq, spent, t, amount):
        self.seq[node, col] = seq
        self.spent[node, col] = spent
        self.h[node, col] = self.prng.integers(1, 2**31 - 1)
        self.ts[node, col] = t
        self.amt[node, col] = amount

    # ----------------------------------------------------------------- płatność
    def pay_honest(self, c: int, m: int, t: float):
        sc, v = self.sc, self.var
        ph = self.M + c
        if v.sync:
            up = self.exchange(ph, m, t)
            self.energy_mah[c] += self.counter_energy(up) * 0.5
        remaining = sc.limit - float(self.spent[ph, c])
        if remaining >= 5:
            amount = float(min(remaining, sc.max_tx, max(10.0, self.wrng.normal(45, 18))))
            new_seq = int(self.seq[ph, c]) + 1
            if (self.flg[m, c] & FORK) or self.seq[m, c] >= new_seq or \
                    self.spent[m, c] + amount > sc.limit + 1e-6:
                self.false_positive += 1
            else:
                new_spent = float(self.spent[ph, c]) + amount
                self.write(m, c, new_seq, new_spent, t, amount)
                self.seq[ph, c], self.spent[ph, c] = self.seq[m, c], self.spent[m, c]
                self.h[ph, c], self.ts[ph, c], self.amt[ph, c] = self.h[m, c], t, amount
                self.honest_volume += amount
                if len(self.samples) < 40 and 30 <= t <= sc.T - 120 and self.wrng.random() < 0.03:
                    self.samples.append([c, new_seq, t, int(self.w.store_dist[m]), np.nan, np.nan])
        rc = self.c_rx_client[c]
        if rc >= 0 and self.w.store_pharm[m] and self.seq[ph, rc] == 0:
            self.write(m, rc, 1, 0.0, t, sc.rx_market_value)
            self.seq[ph, rc], self.h[ph, rc] = 1, self.h[m, rc]
            self.ts[ph, rc], self.amt[ph, rc] = t, sc.rx_market_value
        if v.sync:
            down = self.exchange(m, ph, t)
            self.energy_mah[c] += self.counter_energy(down) * 0.5
            self.pkt_bytes.append(down)
            b = min(int(t // 10), len(self.ts_bytes_sum) - 1)
            self.ts_bytes_sum[b] += down
            self.ts_bytes_cnt[b] += 1

    def pay_fraud(self, k: int, m: int, t: float) -> bool:
        """Zwraca True, jeśli oszust został zablokowany."""
        sc = self.sc
        self.fraud_visited[k].add(m)
        if sc.fraud_mode == "rx":
            col = self.c_rx_fraud[k]
            if self.seq[m, col] > 0 or (self.flg[m, col] & FORK):
                self.flg[m, col] |= FORK
                self.ts[m, col] = t
                return True
            self.write(m, col, 1, 0.0, t, sc.rx_market_value)
            self.fraud_accepted[k] += sc.rx_market_value
            self.fraud_n_acc[k] += 1
            return False
        col = self.c_fraud[k]
        if self.seq[m, col] > 0 or (self.flg[m, col] & FORK):
            # tx_seq=1 <= znany max_tx_seq z innym hashem -> FORK, blokada
            self.flg[m, col] |= FORK
            self.ts[m, col] = t
            return True
        self.write(m, col, 1, sc.max_tx, t, sc.max_tx)   # zresetowany portfel: spent 0 -> 80
        self.fraud_accepted[k] += sc.max_tx
        self.fraud_n_acc[k] += 1
        for j in self.c_sybil[k]:                         # S4: zalew bufora
            self.write(m, j, int(self.seq[m, j]) + 1, float(self.spent[m, j]) + 1.0, t, 1.0)
        return False

    def fraud_next(self, k: int, t: float):
        """Wybór kolejnego sklepu i czasu dojazdu."""
        sc, w, rng = self.sc, self.w, self.wrng
        cur = self.fraud_pos[k]
        allowed = w.store_pharm if sc.fraud_mode == "rx" else np.ones(w.M, bool)
        unv = np.array([s for s in range(w.M) if allowed[s] and s not in self.fraud_visited[k]])
        if len(unv) == 0:
            return None
        same = unv[w.store_dist[unv] == cur]
        if sc.fraud_mode == "mobile":
            other = unv[w.store_dist[unv] != cur]
            pool, travel = (other, 25.0) if len(other) else (same, rng.uniform(5, 10))
        elif len(same):
            pool, travel = same, rng.uniform(5, 10)
        else:
            near = unv[np.isin(w.store_dist[unv], neighbors(cur))]
            pool = near if len(near) else unv
            travel = rng.uniform(20, 35)
        s = int(rng.choice(pool))
        self.fraud_pos[k] = w.store_dist[s]
        return s, travel

    # --------------------------------------------------------------- tyknięcia
    def tick(self, t: int):
        sc, w = self.sc, self.w
        if t % 30 == 0:
            self.tele[np.arange(w.M), np.arange(w.M)] = t
        if self.var.ble:
            self.street_ble(t)
        # propagacja
        for smp in self.samples:
            if not np.isnan(smp[5]):
                continue
            stores = w.dist_stores[smp[3]]
            frac = float(np.mean(self.seq[stores, smp[0]] >= smp[1]))
            if np.isnan(smp[4]) and frac >= 0.5:
                smp[4] = t - smp[2]
            if frac >= 0.9:
                smp[5] = t - smp[2]
        if t in (120, 300, sc.T - 1):
            s1, s2 = w.starlink
            k1 = self.tele[s1] >= 0
            k2 = k1 | (self.tele[s2] >= 0)
            self.tele_cov[t] = (float(100 * k1.mean()), float(100 * k2.mean()))

    def street_ble(self, t: int):
        p = BLE_PARAMS[self.var.ble_power]
        active = (self.out_end > t) & self.w.android
        for d in range(4):
            ids = np.flatnonzero(active & (self.out_dist == d))
            n = len(ids)
            if n < 2:
                continue
            k = self.prng.poisson(ENC_RATE * n * (n - 1) / 2)
            for _ in range(k):
                if self.prng.random() > p["p_disc"]:
                    continue
                a, b = self.prng.choice(ids, 2, replace=False)
                pa, pb = self.M + a, self.M + b
                ia, ta, ba = self.build_packet(pa, pb, t)
                ib, tb, bb = self.build_packet(pb, pa, t)
                self.ble_exchanges += 1
                p_drop = 0.30 + 0.30 * min(1.0, (ba + bb) / 2 / 16_000)
                if self.prng.random() < p_drop:
                    self.ble_dropped += 1
                    frac = self.prng.random()
                    ba, bb = ba * frac, bb * frac
                else:
                    self.merge(pa, pb, ia, ta, t)
                    self.merge(pb, pa, ib, tb, t)
                e = BLE_TX_MA * (ba + bb) / BLE_THROUGHPUT_BPS / 3600
                self.energy_mah[a] += e
                self.energy_mah[b] += e

    # -------------------------------------------------------------- główna pętla
    def run(self) -> dict:
        sc, w = self.sc, self.w
        ev = []
        cnt = 0

        def push(t, typ, a=0, b=0):
            nonlocal cnt
            cnt += 1
            heapq.heappush(ev, (t, cnt, typ, a, b))

        for t in range(sc.T):
            push(float(t), "tick", t)
        for c, plan in enumerate(w.visits):
            for (ta, s, tt) in plan:
                push(ta - tt, "leave", c, s)
                push(ta, "arrive", c, s)
        for k in range(sc.n_fraud):
            pool = w.dist_stores[w.fraud_home[k]]
            if sc.fraud_mode == "rx":
                pool = pool[w.store_pharm[pool]]
            push(float(w.fraud_start[k]), "f_arrive", k, int(self.wrng.choice(pool)))

        while ev:
            t, _, typ, a, b = heapq.heappop(ev)
            if t >= sc.T:
                break
            if typ == "tick":
                self.tick(a)
            elif typ == "leave":
                self.out_end[a] = t + 1e9
                self.out_dist[a] = w.store_dist[b]
            elif typ in ("arrive", "f_arrive"):
                if typ == "arrive":
                    self.out_end[a] = t
                start = max(t, self.free_at[b])
                svc = self.wrng.uniform(1.5, 2.0)
                if typ == "f_arrive" and sc.flood_micro_tx:
                    svc += 5.0
                self.free_at[b] = start + svc
                push(start + svc, "pay" if typ == "arrive" else "f_pay", a, b)
            elif typ == "pay":
                self.pay_honest(a, b, t)
                self.out_end[a] = t + self.wrng.uniform(5, 15)
                self.out_dist[a] = w.store_dist[b]
            elif typ == "f_pay":
                if self.pay_fraud(a, b, t):
                    self.fraud_caught[a] = True
                    continue
                nxt = self.fraud_next(a, t)
                if nxt is not None:
                    push(t + nxt[1], "f_arrive", a, nxt[0])
        return self.metrics()

    # ----------------------------------------------------------------- metryki
    def metrics(self) -> dict:
        sc, v = self.sc, self.var
        if sc.fraud_mode == "rx":
            loss_k = np.maximum(0, self.fraud_accepted - sc.rx_market_value)
            honest_rx = float((self.seq[:self.M][:, self.c_rx_client[self.c_rx_client >= 0]] > 0)
                              .any(axis=0).sum()) * sc.rx_market_value
            volume = self.honest_volume + honest_rx + self.fraud_accepted.sum()
        else:
            loss_k = np.maximum(0, self.fraud_accepted - sc.limit)
            volume = self.honest_volume + self.fraud_accepted.sum()
        smp = np.array(self.samples, float).reshape(-1, 6)
        t50 = smp[:, 4] if len(smp) else np.array([np.nan])
        t90 = smp[:, 5] if len(smp) else np.array([np.nan])

        hours = sc.T / 60
        drain = self.energy_mah.copy()
        participants = np.ones(self.N, bool)
        if v.ble:
            drain[self.w.android] += BLE_PARAMS[v.ble_power]["scan_ma"] * hours
            participants = self.w.android
        drain_pct = 100 * drain[participants] / BATTERY_MAH if v.sync else np.zeros(1)

        def nanmean(x):
            x = x[~np.isnan(x)]
            return float(x.mean()) if len(x) else np.nan

        cov = self.tele_cov
        last = sc.T - 1
        pk = np.array(self.pkt_bytes) if self.pkt_bytes else np.zeros(1)
        return dict(
            fraud_loss_total_pln=float(loss_k.sum()),
            fraud_loss_per_attacker_pln=float(loss_k.mean()),
            fraud_pct_of_volume=float(100 * loss_k.sum() / volume) if volume else 0.0,
            successful_double_spends_before_catch=float(np.maximum(0, self.fraud_n_acc - 1).mean()),
            fraud_caught_pct=float(100 * self.fraud_caught.mean()),
            propagation_t50_min=nanmean(t50),
            propagation_t90_min=nanmean(t90),
            propagation_reach90_pct=float(100 * np.mean(~np.isnan(t90))),
            avg_packet_bytes=float(pk.mean()),
            max_packet_bytes=float(pk.max()),
            battery_drain_pct_10h=float(drain_pct.mean()),
            ble_exchanges=float(self.ble_exchanges),
            ble_dropped_packets=float(self.ble_dropped),
            ble_dropped_pct=float(100 * self.ble_dropped / self.ble_exchanges) if self.ble_exchanges else 0.0,
            telemetry_coverage_1_starlink_pct_2h=cov[120][0],
            telemetry_coverage_1_starlink_pct_5h=cov[300][0],
            telemetry_coverage_1_starlink_pct_10h=cov[last][0],
            telemetry_coverage_2_starlink_pct_2h=cov[120][1],
            telemetry_coverage_2_starlink_pct_5h=cov[300][1],
            telemetry_coverage_2_starlink_pct_10h=cov[last][1],
            honest_volume_pln=float(self.honest_volume),
            false_positive_blocks=float(self.false_positive),
            _bytes_ts=(self.ts_bytes_sum / np.maximum(1, self.ts_bytes_cnt)).tolist(),
        )


def run_one(sc: Scenario, var: Variant, seed: int) -> dict:
    return Sim(sc, var, seed).run()
