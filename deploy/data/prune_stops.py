#!/usr/bin/env python3
"""Prune planner seed trains to their major halts for meaningful Tatkal availability."""

import argparse
import glob
import json
import os
import sys

# Ensure UTF-8 output on Windows consoles
if sys.stdout.encoding != 'utf-8':
    sys.stdout.reconfigure(encoding='utf-8')

MAJOR_CODES = {
    "NDLS", "NZM", "ANVT", "DLI", "CSMT", "BCT", "LTT", "BDTS",
    "DR", "ST", "UDN", "ADI", "SBIB", "PNBE", "PPTA", "RJPB",
    "DNR", "SBC", "YPR", "BNC", "KJM", "MAS", "MS", "TBM",
    "HWH", "SDAH", "KOAA", "BRC", "LKO", "BGP", "MTJ", "AGC",
    "CNB", "ALD", "PRYJ", "MGS", "DDU", "GAYA", "BSB", "JP",
    "BPL", "NGP", "VAPI", "BVI", "BSL", "JHS", "KPD", "AJJ"
}

DEFAULT_REQUIRE = (
    "12310=NDLS:RJPB,12394=NDLS:RJPB,22406=ANVT:BGP,04202=NDLS:LKO,"
    "12902=ADI:BCT,12010=ADI:BCT,09562=ADI:BDTS,12028=SBC:MAS,"
    "12658=SBC:MAS,12640=SBC:MAS"
)


def parse_require(require_args):
    result = {}
    if not require_args:
        require_args = [DEFAULT_REQUIRE]
    for arg in require_args:
        for item in arg.split(","):
            item = item.strip()
            if not item:
                continue
            if "=" in item:
                train_num, pair = item.split("=", 1)
                train_num = train_num.strip()
                if ":" in pair:
                    p1, p2 = pair.split(":", 1)
                    result[train_num] = (p1.strip(), p2.strip())
    return result


def prune_train(data, max_stops, required_pair):
    stops = data.get("stops", [])
    before_count = len(stops)
    if before_count == 0:
        return data, before_count, 0, []

    req_stations = set(required_pair) if required_pair else set()

    # Step 1: Filter stops in original order
    # Keep first & last, both required-pair stations, codes in MAJOR_CODES, names with JN/JUNCTION
    initial_kept = []
    is_mandatory = []
    n_stops = len(stops)

    for i, s in enumerate(stops):
        code = s.get("code", "")
        name = s.get("name", "")
        name_upper = name.upper()

        is_first_last = (i == 0 or i == n_stops - 1)
        is_req = code in req_stations
        is_major = code in MAJOR_CODES
        is_jn = ("JN" in name_upper or "JUNCTION" in name_upper)

        if is_first_last or is_req or is_major or is_jn:
            initial_kept.append(s)
            is_mandatory.append(is_first_last or is_req)

    # Step 2: If still above max-stops, drop non-required extras evenly spaced along the route
    if len(initial_kept) > max_stops:
        droppable_indices = [
            idx for idx, mand in enumerate(is_mandatory) if not mand
        ]
        excess = len(initial_kept) - max_stops
        if excess > len(droppable_indices):
            excess = len(droppable_indices)

        if excess > 0 and droppable_indices:
            drop_positions = [
                int((k + 0.5) * len(droppable_indices) / excess)
                for k in range(excess)
            ]
            drop_set = {droppable_indices[p] for p in drop_positions}
            kept = [s for idx, s in enumerate(initial_kept) if idx not in drop_set]
        else:
            kept = initial_kept
    else:
        kept = initial_kept

    # Renumber sequence starting from 1
    for seq, s in enumerate(kept, start=1):
        s["sequence"] = seq

    # Set from_code / to_code
    data["from_code"] = kept[0]["code"]
    data["to_code"] = kept[-1]["code"]
    data["stops"] = kept

    kept_codes = [s["code"] for s in kept]
    return data, before_count, len(kept), kept_codes


def main():
    parser = argparse.ArgumentParser(description="Prune planner seed trains to major halts")
    parser.add_argument("--dir", default="backend/testdata/trains-planner", help="Directory with train JSON files")
    parser.add_argument("--max-stops", type=int, default=12, help="Max stops per train")
    parser.add_argument("--require", action="append", default=[], help="Required pairs per train")

    args = parser.parse_args()
    req_map = parse_require(args.require)

    json_files = sorted(glob.glob(os.path.join(args.dir, "*.json")))
    if not json_files:
        print(f"No JSON files found in {args.dir}", file=sys.stderr)
        sys.exit(1)

    for fpath in json_files:
        with open(fpath, "r", encoding="utf-8") as f:
            data = json.load(f)

        num = str(data.get("number", ""))
        pair = req_map.get(num)
        data, before, after, kept_codes = prune_train(data, args.max_stops, pair)

        with open(fpath, "w", encoding="utf-8", newline="\n") as f:
            json.dump(data, f, indent=1)
            f.write("\n")

        print(f"{num}: {before} \u2192 {after} [{', '.join(kept_codes)}]")


if __name__ == "__main__":
    main()