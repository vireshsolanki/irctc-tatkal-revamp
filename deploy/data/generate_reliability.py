#!/usr/bin/env python3
"""
generate_reliability.py

Generates deterministic synthetic reliability records for train profiles.
Reads train profile JSON files, samples lognormal delay distributions based on
category priors, and writes output JSON matching build notes §7.2.
"""

import argparse
import json
import math
import os
import random
import re
import sys
from pathlib import Path


PRIORS = {
    "vande-bharat": {"on_time": 0.91, "mean_delay": 18, "sigma": 12},
    "rajdhani-shatabdi": {"on_time": 0.85, "mean_delay": 25, "sigma": 18},
    "duronto": {"on_time": 0.82, "mean_delay": 22, "sigma": 15},
    "tejas": {"on_time": 0.88, "mean_delay": 20, "sigma": 14},
    "superfast": {"on_time": 0.75, "mean_delay": 30, "sigma": 20},
    "garib-rath": {"on_time": 0.75, "mean_delay": 40, "sigma": 30},
    "express": {"on_time": 0.70, "mean_delay": 45, "sigma": 35},
    "passenger": {"on_time": 0.65, "mean_delay": 65, "sigma": 50},
    "special": {"on_time": 0.45, "mean_delay": 140, "sigma": 110},
}


def lognormal_params(mean: float, sigma: float):
    var = sigma ** 2
    mu = math.log((mean ** 2) / math.sqrt(mean ** 2 + var))
    s = math.sqrt(math.log(1.0 + var / (mean ** 2)))
    return mu, s


def detect_special(number: str, name: str, category: str):
    is_special = (category == "special") or number.startswith("0")
    special_tokens = ["SPL", "SPECIAL", "FESTIVAL", "PUJA", "HOLIDAY", "SUMMER"]
    found_token = None
    for token in special_tokens:
        if token in name.upper():
            is_special = True
            found_token = token
            break

    if not is_special:
        return False, None

    reasons = []
    if number.startswith("0"):
        reasons.append("number_prefix_0")
    if found_token:
        reasons.append(f"name_token:{found_token}")
    if not reasons:
        reasons.append("category_special")

    return True, " + ".join(reasons)


def generate_record(train_data: dict, base_seed: int = 42) -> dict:
    number = str(train_data.get("number", "")).strip()
    name = str(train_data.get("name", "")).strip()
    category = str(train_data.get("category", "")).strip().lower()
    zone = str(train_data.get("zone", "")).strip().upper()

    num_digits = re.sub(r"\D", "", number)
    seed_val = (int(num_digits) if num_digits else 12345) + base_seed * 1000000
    rng = random.Random(seed_val)

    is_special, special_reason = detect_special(number, name, category)
    if is_special:
        category = "special"
    elif category not in PRIORS:
        if "RAJDHANI" in name.upper() or "SHATABDI" in name.upper():
            category = "rajdhani-shatabdi"
        elif "GARIB RATH" in name.upper():
            category = "garib-rath"
        elif number.startswith(("12", "22", "20")):
            category = "superfast"
        elif number.startswith("1"):
            category = "express"
        elif number.startswith("5"):
            category = "passenger"
        else:
            category = "express"

    prior = PRIORS.get(category, PRIORS["express"])
    mu, sigma = lognormal_params(prior["mean_delay"], prior["sigma"])

    sample_days = 90
    delays = [rng.lognormvariate(mu, sigma) for _ in range(sample_days)]
    avg_delay = max(1, int(round(sum(delays) / sample_days)))
    sorted_delays = sorted(delays)
    p90_delay = max(avg_delay, int(round(sorted_delays[int(0.90 * sample_days)])))

    # Base on-time percentage with slight deterministic variance
    jitter = rng.uniform(-2.0, 2.0)
    base_on_time = prior["on_time"] * 100.0
    if is_special:
        # Specials experience heavier real-world operational degradation
        on_time = max(5.0, min(98.0, round(base_on_time * 0.88 + jitter, 1)))
    else:
        on_time = max(5.0, min(98.0, round(base_on_time + jitter, 1)))

    # Seasonal risk multipliers
    if zone in ["NR", "NER", "ECR", "NCR"]:
        fog = round(rng.uniform(1.8, 2.3), 1)
    else:
        fog = round(rng.uniform(1.1, 1.3), 1)

    if zone in ["WR", "CR", "SR", "SWR", "ECOR"]:
        monsoon = round(rng.uniform(1.3, 1.6), 1)
    else:
        monsoon = round(rng.uniform(1.0, 1.2), 1)

    if is_special or zone in ["ECR", "NR", "ER"]:
        festival = round(rng.uniform(1.8, 2.4), 1)
    else:
        festival = round(rng.uniform(1.3, 1.6), 1)

    record = {
        "trainNumber": number,
        "category": category,
        "isSpecial": is_special,
    }
    if is_special and special_reason:
        record["specialReason"] = special_reason

    record.update({
        "avgDelayMin": avg_delay,
        "p90DelayMin": p90_delay,
        "onTimePct30d": on_time,
        "seasonalRisk": {
            "fogDecJan": fog,
            "monsoonJunSep": monsoon,
            "festivalOctNov": festival,
        },
    })

    # Worst segment if stops are available
    stops = train_data.get("stops", [])
    if len(stops) >= 2:
        from_stop = stops[0].get("code", "")
        to_stop = stops[-1].get("code", "")
        # Pick intermediate segment if available for realism
        if len(stops) >= 4:
            mid1 = len(stops) // 3
            mid2 = (2 * len(stops)) // 3
            from_stop = stops[mid1].get("code", from_stop)
            to_stop = stops[mid2].get("code", to_stop)

        reason = "congestion"
        if is_special:
            reason = "festival_congestion"
        elif fog >= 1.8:
            reason = "fog_corridor"
        elif monsoon >= 1.4:
            reason = "monsoon_caution"

        record["worstSegment"] = {
            "from": from_stop,
            "to": to_stop,
            "reason": reason,
        }

    record.update({
        "sampleDays": sample_days,
        "asOf": "2026-09-03T00:00:00+05:30",
        "source": "synthetic-v1",
        "illustrative": True,
    })

    return record


def main():
    parser = argparse.ArgumentParser(description="Generate synthetic reliability records for train profiles.")
    parser.add_argument("--trains", required=True, help="Directory containing train profile JSON files")
    parser.add_argument("--out", required=True, help="Output directory for reliability JSON files")
    parser.add_argument("--seed", type=int, default=42, help="RNG seed base (default: 42)")

    args = parser.parse_args()

    trains_dir = Path(args.trains)
    out_dir = Path(args.out)

    if not trains_dir.is_dir():
        print(f"Error: trains directory {trains_dir} does not exist", file=sys.stderr)
        sys.exit(1)

    out_dir.mkdir(parents=True, exist_ok=True)

    train_files = sorted(trains_dir.glob("*.json"))
    if not train_files:
        print(f"Warning: no .json files found in {trains_dir}", file=sys.stderr)

    generated = 0
    for file_path in train_files:
        try:
            with open(file_path, "r", encoding="utf-8") as f:
                train_data = json.load(f)
        except Exception as e:
            print(f"Failed to load {file_path}: {e}", file=sys.stderr)
            continue

        number = train_data.get("number")
        if not number:
            continue

        record = generate_record(train_data, base_seed=args.seed)
        out_file = out_dir / f"{number}.json"
        with open(out_file, "w", encoding="utf-8") as f:
            json.dump(record, f, indent=2)
            f.write("\n")
        generated += 1

    print(f"Generated {generated} reliability records in {out_dir}")


if __name__ == "__main__":
    main()
