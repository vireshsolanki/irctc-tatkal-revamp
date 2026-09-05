#!/usr/bin/env python3
"""Rename train stop names and endpoints according to station code renames."""

import argparse
import glob
import json
import os
import sys

# Ensure UTF-8 output on Windows consoles
if sys.stdout.encoding != "utf-8":
    sys.stdout.reconfigure(encoding="utf-8")

RENAMES = {"ALD": "Prayagraj Jn"}
OLD_NAMES = {
    "ALD": {"ALLAHABAD JN", "Allahabad Jn", "ALLAHABAD", "Allahabad"},
}


def detect_indent(raw: str) -> int:
    for line in raw.splitlines():
        if line.startswith("  ") and not line.startswith("   "):
            return 2
        if line.startswith(" ") and not line.startswith("  "):
            return 1
    return 1


def rename_train(data: dict) -> tuple[dict, int]:
    changes = 0
    for stop in data.get("stops", []):
        code = stop.get("code")
        if code in RENAMES:
            new_name = RENAMES[code]
            if stop.get("name") != new_name:
                stop["name"] = new_name
                changes += 1

    for key in ("from", "to"):
        if key in data and isinstance(data[key], str):
            code_key = f"{key}_code"
            code = data.get(code_key)
            old_val = data[key]
            if code in RENAMES:
                if old_val in OLD_NAMES.get(code, set()) or old_val == code:
                    data[key] = RENAMES[code]
                    changes += 1
            else:
                for r_code, new_name in RENAMES.items():
                    if old_val in OLD_NAMES.get(r_code, set()):
                        data[key] = new_name
                        changes += 1

    return data, changes


def main():
    parser = argparse.ArgumentParser(description="Rename stop and endpoint display names in train JSON files")
    parser.add_argument("--dir", default="backend/testdata/trains-planner", help="Directory with train JSON files")
    args = parser.parse_args()

    json_files = sorted(glob.glob(os.path.join(args.dir, "*.json")))
    if not json_files:
        print(f"No JSON files found in {args.dir}", file=sys.stderr)
        sys.exit(1)

    total_changes = 0
    for fpath in json_files:
        with open(fpath, "r", encoding="utf-8") as f:
            raw = f.read()
        data = json.loads(raw)
        indent = detect_indent(raw)

        data, changes = rename_train(data)
        if changes > 0:
            with open(fpath, "w", encoding="utf-8", newline="\n") as f:
                json.dump(data, f, indent=indent)
                f.write("\n")
            print(f"Updated {os.path.basename(fpath)}: {changes} change(s)")
            total_changes += changes

    print(f"Completed rename: {total_changes} total change(s) across {len(json_files)} file(s)")


if __name__ == "__main__":
    main()