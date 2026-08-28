#!/usr/bin/env python3
"""
Generate real Indian Railways train profiles for load testing.

Source: https://github.com/datameet/railways (Open Data, DataMeet)
  trains.json     5,208 trains: name, from/to, zone, distance, class flags
  schedules.json  stop-by-stop timetable rows keyed by train_number
  stations.json   station master

Usage:
  python3 generate_trains.py --src <dir> --out <dir> [--limit 300] [--min-stops 6]

Why we filter:
  * >64 stops cannot be represented — one berth is a uint64, one bit per leg.
  * <4 stops gives no interesting leg-overlap behaviour to test.
"""
import argparse, json, os, sys
from collections import defaultdict

# Coach counts approximate a real rake; berth counts are the real per-coach
# figures. Rate/min are approximate Indian Railways base fares per km, used with
# the real route distance from the dataset so fares are in a believable range.
#                 code coaches berths  rate/km  min fare
CLASS_MAP = {
    "sleeper":    ("SL", 10, 72, 0.40,  120),
    "third_ac":   ("3A",  4, 64, 1.05,  450),
    "second_ac":  ("2A",  2, 46, 1.50,  650),
    "first_ac":   ("1A",  1, 18, 2.50, 1100),
    "chair_car":  ("CC",  6, 78, 0.90,  350),
    "first_class":("FC",  1, 26, 1.20,  450),
}
TATKAL_PREMIUM = 1.30  # 30% of basic fare for all classes above second sitting

# Real Tatkal quota per coach, per Railway Board rules. Tatkal is a SLICE of the
# rake, not the whole train — seeding full coaches understates contention by an
# order of magnitude and makes any load result meaningless.
#   SL        10% of coach accommodation
#   3A / CC   6 berths per coach
#   2A        4 berths per coach
# First AC and Executive carry NO Tatkal quota at all (IRCTC Tatkal FAQ).
TATKAL_PER_COACH = {
    "SL": lambda b: max(1, round(b * 0.10)),
    "3A": lambda b: 6,
    "2A": lambda b: 4,
    "CC": lambda b: 6,
    "FC": lambda b: 2,
}
NO_TATKAL = {"1A", "EC"}
MAX_LEGS = 63  # one uint64 per berth, leaving headroom


def load(src, name):
    with open(os.path.join(src, name)) as fh:
        doc = json.load(fh)
    return doc.get("features", doc) if isinstance(doc, dict) else doc


def props(row):
    return row.get("properties", row)


def _minutes(row):
    """Absolute minutes from journey start, using departure then arrival."""
    for key in ("departure", "arrival"):
        t = row.get(key)
        if t and t != "None":
            parts = t.split(":")
            try:
                return (int(row.get("day", 1) or 1) - 1) * 1440 + int(parts[0]) * 60 + int(parts[1])
            except (ValueError, IndexError):
                continue
    return None


def build_stops(rows):
    """Order schedule rows into a stop list with strictly increasing times.

    The source data has gaps ("None" arrivals at originating stations) and the
    occasional out-of-order row. The engine requires each stop to be strictly
    after the previous one, so we rebuild a monotonic clock: take the real time
    where we have it, and push forward a minute where the data would go
    backwards. Route order comes from the ascending per-train row id.
    """
    rows = sorted(rows, key=lambda r: r.get("id", 0))
    stops, seen, prev = [], set(), -1
    for r in rows:
        code = (r.get("station_code") or "").strip().upper()
        if not code or code in seen:
            continue  # a repeated code would make the route circular
        seen.add(code)

        mins = _minutes(r)
        if mins is None or mins <= prev:
            mins = prev + 1 if prev >= 0 else 0
        prev = mins

        stops.append({
            "code": code,
            "name": (r.get("station_name") or code).strip(),
            "sequence": len(stops) + 1,
            "time": f"{(mins // 60) % 24:02d}:{mins % 60:02d}",
            "day_offset": mins // 1440 + 1,
        })
    return stops


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--limit", type=int, default=300)
    ap.add_argument("--min-stops", type=int, default=6)
    ap.add_argument("--tatkal-quota", action="store_true",
                    help="seed only the real Tatkal slice of each rake")
    ap.add_argument("--max-stations", type=int, default=0,
                    help="greedily pick trains until about this many stations are covered")
    args = ap.parse_args()

    trains = load(args.src, "trains.json")
    sched = load(args.src, "schedules.json")

    by_train = defaultdict(list)
    for row in sched:
        p = props(row)
        num = str(p.get("train_number") or "").strip()
        if num:
            by_train[num].append(p)

    stats = defaultdict(int)
    out = []
    for row in trains:
        p = props(row)
        num = str(p.get("number") or "").strip()
        if not num or num not in by_train:
            stats["no_schedule"] += 1
            continue

        stops = build_stops(by_train[num])
        if len(stops) < args.min_stops:
            stats["too_few_stops"] += 1
            continue
        if len(stops) - 1 > MAX_LEGS:
            stops = stops[:MAX_LEGS + 1]  # truncate; still a valid contiguous route
            stats["truncated"] += 1

        distance = int(p.get("distance") or 0) or max(1, len(stops) * 45)
        classes = []
        for flag, (code, coaches, berths, rate, floor) in CLASS_MAP.items():
            if int(p.get(flag) or 0) <= 0:
                continue
            if args.tatkal_quota and code in NO_TATKAL:
                continue  # no Tatkal quota exists in these classes
            per_coach = berths
            if args.tatkal_quota:
                per_coach = TATKAL_PER_COACH.get(code, lambda b: max(1, round(b * 0.10)))(berths)
            fare = int(max(floor, round(distance * rate)) * TATKAL_PREMIUM)
            classes.append({
                "code": code,
                "fare": fare,
                "coaches": [{"id": f"{code}{i+1}", "berths": per_coach} for i in range(coaches)],
            })
        if not classes:
            stats["no_tatkal_class" if args.tatkal_quota else "no_reserved_class"] += 1
            continue

        out.append({
            "number": num,
            "name": (p.get("name") or f"Train {num}").strip(),
            "from_code": stops[0]["code"],
            "to_code": stops[-1]["code"],
            "zone": (p.get("zone") or "").strip(),
            "distance_km": int(p.get("distance") or 0),
            "runs_on": [0, 1, 2, 3, 4, 5, 6],
            "stops": stops,
            "classes": classes,
        })

    # Stratified sample across route length. Taking only the longest routes would
    # produce a monoculture; real load mixes short hops with end-to-end runs, and
    # the fragmentation behaviour we care about only shows up in that mix.
    if args.max_stations:
        # Greedy set cover: repeatedly take the train adding the most unseen
        # stations, so the network spans the country instead of N trains all
        # running the same corridor.
        out.sort(key=lambda t: len(t["stops"]), reverse=True)
        covered, picked = set(), []
        while out and len(picked) < args.limit:
            best = max(out, key=lambda t: len({x["code"] for x in t["stops"]} - covered))
            gained = {x["code"] for x in best["stops"]} - covered
            covered |= gained
            picked.append(best)
            out.remove(best)
        out = picked
    else:
        out.sort(key=lambda t: len(t["stops"]))
        if len(out) > args.limit:
            step = len(out) / args.limit
            out = [out[int(i * step)] for i in range(args.limit)]

    os.makedirs(args.out, exist_ok=True)
    for t in out:
        with open(os.path.join(args.out, f"{t['number']}.json"), "w") as fh:
            json.dump(t, fh, indent=1)

    legs = [len(t["stops"]) - 1 for t in out]
    berths = sum(c["berths"] for t in out for cl in t["classes"] for c in cl["coaches"])
    print(f"wrote {len(out)} trains -> {args.out}")
    print(f"  legs      min={min(legs)} max={max(legs)} mean={sum(legs)/len(legs):.1f}")
    print(f"  berths    {berths:,} across {sum(len(t['classes']) for t in out)} train-classes")
    stations = {x["code"] for t in out for x in t["stops"]}
    print(f"  mode      {'REAL TATKAL QUOTA' if args.tatkal_quota else 'full rake'}")
    print(f"  stations  {len(stations):,} distinct")
    print(f"  zones     {len(set(t['zone'] for t in out))}")
    print(f"  classes   {sorted({c['code'] for t in out for c in t['classes']})}")
    print(f"  skipped   {dict(stats)}")


if __name__ == "__main__":
    sys.exit(main())
