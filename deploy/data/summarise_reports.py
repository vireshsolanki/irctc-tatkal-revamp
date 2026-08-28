#!/usr/bin/env python3
"""Collapse full load-test reports into one slim JSON the showcase app graphs.

Full reports carry a record per virtual user (3-6 MB each). The showcase only
needs the aggregates plus the fairness cut, which fits in ~55 KB.
"""
import json, glob, os, statistics

LABELS = {
    'loadtest-10k.json':             ('10k-burst',         '10,000 users · 40 trains · 1s ramp'),
    'loadtest-20k.json':             ('20k-burst',         '20,000 users · 40 trains · 6s ramp'),
    'loadtest-arrival.json':         ('fcfs',              '10,000 users · 6 trains · order=arrival (models FCFS)'),
    'loadtest-randomised.json':      ('randomised-wide',   '10,000 users · 6 trains · randomised · wave 128/250ms'),
    'loadtest-randomised-tuned.json':('randomised-tuned',  '10,000 users · 6 trains · randomised · wave 12/300ms'),
}
KEEP = ('meta', 'summary', 'latency', 'timeline', 'failures',
        'byOffice', 'byTrain', 'byLegSpan', 'latencyHistogram')


def main():
    out = {}
    for path in sorted(glob.glob('reports/loadtest-*.json')):
        name = os.path.basename(path)
        if name not in LABELS:
            continue
        key, desc = LABELS[name]
        doc = json.load(open(path))
        recs = doc['records']
        wins = [r for r in recs if r['outcome'] == 'confirmed']
        span = max(r['startMs'] for r in recs) or 1

        # Where in the arrival window did the winners come from? Ten equal
        # buckets. A fair system puts ~10% of winners in each.
        deciles = [0] * 10
        for r in wins:
            deciles[min(9, int(r['startMs'] / span * 10))] += 1

        slim = {k: doc[k] for k in KEEP}
        slim['meta']['scenario'] = key
        slim['meta']['description'] = desc
        slim['fairness'] = {
            'winnersByArrivalDecile': deciles,
            'meanArrivalPercentileOfWinners':
                round(statistics.mean(r['startMs'] / span for r in wins) * 100, 1) if wins else None,
            'shareFromEarliestTenth':
                round(deciles[0] / len(wins) * 100, 1) if wins else None,
            'idealShareFromEarliestTenth': 10.0,
        }
        out[key] = slim

    if not out:
        raise SystemExit('no reports/loadtest-*.json found — run `make load` first')

    dst = 'reports/loadtest-summary.json'
    with open(dst, 'w') as fh:
        json.dump({'generatedAt': next(iter(out.values()))['meta']['generatedAt'],
                   'scenarios': out}, fh, indent=1)
    print(f'wrote {dst} ({os.path.getsize(dst):,} bytes, {len(out)} scenarios)')


if __name__ == '__main__':
    main()
