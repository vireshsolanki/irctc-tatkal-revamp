# Planner train seed

`backend/testdata/trains-planner/` is the compact, 10-service planner seed.
It is generated from the documented [DataMeet railways](https://github.com/datameet/railways)
dump with real Tatkal coach quotas. Every profile has 63 legs: the generator
keeps endpoints, planner city-map stations, junctions, scheduled halts, and
the required demo pair, then removes only passing stops until it fits the
allocator's 64-bit bitmap.

The DataMeet snapshot used on 2026-09-03 contains all nine numbered services
in the planner build notes. It contains no `0xxxx` service travelling from
New Delhi/Anand Vihar to Patna in that direction. `04202 New Delhi-Lucknow
tri-weekly Special` is therefore the documented closest source substitution:
it preserves the Delhi-origin special-service warning, but its required pair
is `NDLS:LKO` rather than the unavailable Patna route.

The snapshot does not expose a service-weekday field. The generator reads it
when a source supplies one and otherwise requires explicit `--runs-on`
overrides for `--numbers`; it never silently turns this demo seed into seven
day services. In particular `09562` is intentionally `runs_on: [6]`.

Regenerate from a local DataMeet checkout (not from the application seed):

```powershell
python deploy/data/generate_trains.py --src <datameet-railways> `
  --out backend/testdata/trains-planner `
  --numbers 12310,12394,22406,04202,12902,12010,09562,12028,12658,12640 `
  --tatkal-quota --major-halts `
  --require 12310=NDLS:RJPB,12394=NDLS:RJPB,22406=ANVT:BGP,04202=NDLS:LKO,12902=ADI:BCT,12010=ADI:BCT,09562=ADI:BDTS,12028=SBC:MAS,12658=SBC:MAS,12640=SBC:MAS `
  --runs-on 12310=0,1,2,3,4,5,6 --runs-on 12394=0,1,2,3,4,5,6 `
  --runs-on 22406=2,5 --runs-on 04202=1,3,5 `
  --runs-on 12902=0,1,2,3,4,5,6 --runs-on 12010=0,1,2,3,4,5,6 `
  --runs-on 09562=6 --runs-on 12028=0,1,2,3,4,5,6 `
  --runs-on 12658=0,1,2,3,4,5,6 --runs-on 12640=0,1,2,3,4,5,6
```

## Reliability records

Generate deterministic synthetic reliability records for the planner trains:

```powershell
python deploy/data/generate_reliability.py --trains backend/testdata/trains-planner --out backend/testdata/reliability
```

Configure the backend seed via `TATKAL_SEED_DIR=/app/testdata/trains-planner` (or relative path in dev).
Configure reliability records via `TATKAL_RELIABILITY_DIR=backend/testdata/reliability`.

## Major halts

Trim planner seed trains to their major halts so per-origin Tatkal availability is meaningful. The booking engine splits each class's Tatkal berths fairly across every boarding origin that shares the final leg (`ProgressiveFill` in `backend/internal/booking`); trimming routes down to major halts (~12 stops) ensures each origin gets a fair per-origin split (6–7 seats instead of ~2 out of 70) while keeping the fairness algorithm untouched.

```powershell
python deploy/data/prune_stops.py --dir backend/testdata/trains-planner --max-stops 12 --require 12310=NDLS:RJPB,12394=NDLS:RJPB,22406=ANVT:BGP,04202=NDLS:LKO,12902=ADI:BCT,12010=ADI:BCT,09562=ADI:BDTS,12028=SBC:MAS,12658=SBC:MAS,12640=SBC:MAS
```

## Rename stops

Rename stop names and train endpoints according to station code renames (e.g., updating ALD to "Prayagraj Jn") while preserving file formatting:

```powershell
python deploy/data/rename_stops.py --dir backend/testdata/trains-planner
```

## Station aliases

Regenerate the committed station alias catalog from the planner train seed:

```powershell
python deploy/data/generate_aliases.py --trains backend/testdata/trains-planner --out backend/testdata/stations/aliases.json
```
