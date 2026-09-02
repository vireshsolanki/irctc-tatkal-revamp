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
import argparse, json, os, re, sys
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

# These are deliberately codes rather than display names: they are the stable
# join keys shared by schedules, the planner city map, and the booking engine.
CITY_MAP_CODES = {
    "NDLS", "NZM", "ANVT", "DLI", "CSMT", "BCT", "LTT", "BDTS", "DR",
    "ST", "UDN", "ADI", "SBIB", "PNBE", "PPTA", "RJPB", "DNR", "SBC",
    "YPR", "BNC", "KJM", "MAS", "MS", "TBM", "HWH", "SDAH", "KOAA",
}


def normalized_number(value):
    value = str(value or "").strip()
    return value.zfill(5) if value.isdigit() and len(value) < 5 else value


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


def _time_minutes(value):
    if not value or value == "None":
        return None
    parts = str(value).split(":")
    try:
        return int(parts[0]) * 60 + int(parts[1])
    except (ValueError, IndexError):
        return None


def _ordered_rows(rows):
    """Return unique schedule rows in source route order."""
    ordered, seen = [], set()
    for row in sorted(rows, key=lambda r: r.get("id", 0)):
        code = (row.get("station_code") or "").strip().upper()
        if not code or code in seen:
            continue
        seen.add(code)
        ordered.append(row)
    return ordered


def _is_junction(row):
    name = (row.get("station_name") or "").upper()
    return "JUNCTION" in name or bool(re.search(r"(?:^|\s)JN\.?$", name))


def _has_scheduled_halt(row):
    """A pass-through has equal arrival/departure times in the DataMeet dump."""
    arrival = _time_minutes(row.get("arrival"))
    departure = _time_minutes(row.get("departure"))
    return arrival is not None and departure is not None and arrival != departure


def major_halts(rows, required_codes):
    """Reduce a physical schedule to at most 64 stops without losing a demo pair.

    Start with the complete route, retain all semantic stops, then remove only
    passing stations. This preserves a dense, 63-leg demo bitmap where the
    physical schedule is longer than the allocator can represent.
    """
    ordered = _ordered_rows(rows)
    codes = {(row.get("station_code") or "").strip().upper() for row in ordered}
    missing = sorted(set(required_codes) - codes)
    if missing:
        raise ValueError("required demo stops missing from source schedule: " + ", ".join(missing))
    if len(ordered) <= MAX_LEGS + 1:
        return ordered

    protected = set(required_codes)
    protected.add((ordered[0].get("station_code") or "").strip().upper())
    protected.add((ordered[-1].get("station_code") or "").strip().upper())
    for row in ordered:
        code = (row.get("station_code") or "").strip().upper()
        if code in CITY_MAP_CODES or _is_junction(row) or _has_scheduled_halt(row):
            protected.add(code)

    passing = [i for i, row in enumerate(ordered)
               if (row.get("station_code") or "").strip().upper() not in protected]
    keep_passing = MAX_LEGS + 1 - (len(ordered) - len(passing))
    if keep_passing < 0:
        raise ValueError("major stops alone exceed the 63-leg bitmap")
    if keep_passing >= len(passing):
        return ordered

    # Space retained passing stations across the route rather than retaining a
    # contiguous prefix, which would silently erase the useful middle legs.
    retained = set()
    if keep_passing:
        for n in range(keep_passing):
            retained.add(passing[(n * (len(passing) - 1)) // max(keep_passing - 1, 1)])
    result = [row for i, row in enumerate(ordered)
              if (row.get("station_code") or "").strip().upper() in protected or i in retained]
    if len(result) > MAX_LEGS + 1:
        raise ValueError("major-halts result exceeds 63 legs")
    return result


def build_stops(rows):
    """Order schedule rows into a stop list with strictly increasing times.

    The source data has gaps ("None" arrivals at originating stations) and the
    occasional out-of-order row. The engine requires each stop to be strictly
    after the previous one, so we rebuild a monotonic clock: take the real time
    where we have it, and push forward a minute where the data would go
    backwards. Route order comes from the ascending per-train row id.
    """
    rows = _ordered_rows(rows)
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


def classify(number, name):
    upper = (name or "").upper()
    if number.startswith("0") or any(token in upper for token in ("SPL", "SPECIAL", "FESTIVAL", "PUJA")):
        return "special"
    if "GARIB RATH" in upper:
        return "garib-rath"
    if "RAJDHANI" in upper or "SHATABDI" in upper:
        return "rajdhani-shatabdi"
    if "PASSENGER" in upper or number.startswith("5"):
        return "passenger"
    if "SUPERFAST" in upper or " SF" in upper or number.startswith(("12", "20", "22")):
        return "superfast"
    return "express"


def parse_requirements(values):
    required = {}
    for value in values:
        for item in value.split(","):
            if not item.strip():
                continue
            try:
                number, pair = item.split("=", 1)
                origin, destination = pair.split(":", 1)
            except ValueError as exc:
                raise ValueError("--require entries must be NUMBER=FROM:TO") from exc
            required[normalized_number(number)] = (origin.strip().upper(), destination.strip().upper())
    return required


def _parse_days(value):
    names = {"SUN": 0, "SUNDAY": 0, "MON": 1, "MONDAY": 1, "TUE": 2, "TUESDAY": 2,
             "WED": 3, "WEDNESDAY": 3, "THU": 4, "THURSDAY": 4, "FRI": 5, "FRIDAY": 5,
             "SAT": 6, "SATURDAY": 6}
    if isinstance(value, dict):
        return sorted({day for name, day in names.items()
                       if name in {str(key).upper() for key, enabled in value.items() if enabled}})
    if isinstance(value, str) and len(value) == 7 and set(value) <= {"0", "1"}:
        return [day for day, enabled in enumerate(value) if enabled == "1"]
    if isinstance(value, str) and len(value) == 7 and value.isdigit():
        return _parse_days(list(value))
    if isinstance(value, str) and len(value) == 7 and set(value.upper()) <= set("SMTWF-"):
        # The conventional compact form is Sunday-first: SMTWTFS.
        return [day for day, enabled in enumerate(value) if enabled.upper() != "-"]
    if isinstance(value, (list, tuple)):
        raw = value
    elif isinstance(value, str):
        raw = re.split(r"[\s,|/]+", value.strip())
    else:
        raw = [value]
    days = []
    for part in raw:
        if isinstance(part, bool):
            continue
        text = str(part).strip().upper()
        if not text:
            continue
        day = names.get(text)
        if day is None:
            try:
                day = int(text)
            except ValueError as exc:
                raise ValueError(f"invalid weekday {part!r}") from exc
        if day < 0 or day > 6:
            raise ValueError(f"weekday {day} is outside 0..6")
        if day not in days:
            days.append(day)
    return sorted(days)


def parse_runs_on_overrides(values):
    overrides = {}
    for value in values:
        for item in value.split(";"):
            if not item.strip():
                continue
            try:
                number, days = item.split("=", 1)
            except ValueError as exc:
                raise ValueError("--runs-on entries must be NUMBER=DAYS") from exc
            parsed = _parse_days(days)
            if not parsed:
                raise ValueError("--runs-on cannot be empty")
            overrides[normalized_number(number)] = parsed
    return overrides


def source_runs_on(train, rows):
    """Decode weekday data when a future DataMeet dump exposes it."""
    keys = ("runs_on", "run_days", "running_days", "days", "weekdays")
    for source in [train, *rows[:1]]:
        for key in keys:
            if key in source and source[key] not in (None, ""):
                parsed = _parse_days(source[key])
                if parsed:
                    return parsed
    return []


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--limit", type=int, default=300)
    ap.add_argument("--numbers", default="",
                    help="comma-separated train numbers; overrides --limit")
    ap.add_argument("--min-stops", type=int, default=6)
    ap.add_argument("--tatkal-quota", action="store_true",
                    help="seed only the real Tatkal slice of each rake")
    ap.add_argument("--max-stations", type=int, default=0,
                    help="greedily pick trains until about this many stations are covered")
    ap.add_argument("--major-halts", action="store_true",
                    help="drop passing stations while preserving city stops, junctions and scheduled halts")
    ap.add_argument("--require", action="append", default=[],
                    help="NUMBER=FROM:TO check; repeat or comma-separate entries")
    ap.add_argument("--runs-on", action="append", default=[],
                    help="NUMBER=DAYS override (0=Sunday); repeat for multiple trains")
    args = ap.parse_args()

    try:
        requested = [normalized_number(number) for number in args.numbers.split(",") if number.strip()]
        if len(set(requested)) != len(requested):
            raise ValueError("--numbers contains a duplicate train number")
        requirements = parse_requirements(args.require)
        runs_on_overrides = parse_runs_on_overrides(args.runs_on)
    except ValueError as exc:
        ap.error(str(exc))

    trains = load(args.src, "trains.json")
    sched = load(args.src, "schedules.json")

    by_train = defaultdict(list)
    for row in sched:
        p = props(row)
        num = normalized_number(p.get("train_number"))
        if num:
            by_train[num].append(p)

    train_by_number = {}
    for row in trains:
        p = props(row)
        num = normalized_number(p.get("number"))
        if num:
            train_by_number[num] = p

    if requested:
        missing = [number for number in requested if number not in train_by_number or number not in by_train]
        if missing:
            ap.error("requested train(s) missing from DataMeet source: " + ", ".join(missing))

    stats = defaultdict(int)
    out = []
    selected_rows = ([train_by_number[number] for number in requested] if requested else
                     [props(row) for row in trains])
    for p in selected_rows:
        num = normalized_number(p.get("number"))
        if not num or num not in by_train:
            stats["no_schedule"] += 1
            continue

        rows = by_train[num]
        required_pair = requirements.get(num)
        try:
            if args.major_halts:
                required_codes = required_pair or ()
                rows = major_halts(rows, required_codes)
            stops = build_stops(rows)
        except ValueError as exc:
            ap.error(f"train {num}: {exc}")
        if len(stops) < args.min_stops:
            stats["too_few_stops"] += 1
            continue
        if len(stops) - 1 > MAX_LEGS:
            if args.major_halts:
                ap.error(f"train {num}: major-halts did not fit the 63-leg bitmap")
            stops = stops[:MAX_LEGS + 1]  # legacy mode: contiguous route prefix
            stats["truncated"] += 1

        if required_pair:
            origin, destination = required_pair
            codes = [stop["code"] for stop in stops]
            try:
                if codes.index(origin) >= codes.index(destination):
                    raise ValueError
            except ValueError:
                ap.error(f"train {num}: required pair {origin}:{destination} is absent or out of order after filtering")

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

        runs_on = runs_on_overrides.get(num) or source_runs_on(p, rows)
        if not runs_on:
            # The historic DataMeet dump has no service-frequency column. Do
            # not silently claim a daily service for an explicit demo seed.
            if requested:
                ap.error(f"train {num}: no runs_on data in source; supply --runs-on {num}=DAYS")
            runs_on = [0, 1, 2, 3, 4, 5, 6]

        out.append({
            "number": num,
            "name": (p.get("name") or f"Train {num}").strip(),
            "from_code": stops[0]["code"],
            "to_code": stops[-1]["code"],
            "zone": (p.get("zone") or "").strip(),
            "distance_km": int(p.get("distance") or 0),
            "category": classify(num, (p.get("name") or "").strip()),
            "runs_on": runs_on,
            "stops": stops,
            "classes": classes,
        })

    # An explicit request is ordered and complete by definition. Otherwise use
    # the existing stratified sampling behaviour for broad load-test pools.
    # Stratified sample across route length. Taking only the longest routes would
    # produce a monoculture; real load mixes short hops with end-to-end runs, and
    # the fragmentation behaviour we care about only shows up in that mix.
    if requested:
        pass
    elif args.max_stations:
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
