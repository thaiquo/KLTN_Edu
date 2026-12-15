"""Exploratory paired tests only; reviewed A/B are not final adjudicated labels."""
import json
import math
import random
import statistics
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
P4 = ROOT / 'docs/research/p4'
FIX = P4 / 'fix'
benchmark = json.loads((FIX / 'P4_FIX_BENCHMARK.json').read_text(encoding='utf-8'))
audit = json.loads((P4 / 'P4_ANNOTATION_AUDIT.json').read_text(encoding='utf-8'))
assert audit['status'] == 'LABEL_GATE_BLOCKED'


def percentile(values, fraction):
    values = sorted(values)
    index = fraction * (len(values)-1)
    lo = math.floor(index)
    hi = math.ceil(index)
    return values[lo]*(hi-index) + values[hi]*(index-lo) if hi != lo else values[lo]


def paired_test(pairs, clustered, seed):
    rng = random.Random(seed)
    values = [row['difference'] for row in pairs]
    families = {}
    for row in pairs:
        families.setdefault(row['family'], []).append(row['difference'])
    family_values = list(families.values())
    samples = 2000
    boot = []
    perms = []
    for _ in range(samples):
        if clustered:
            selected = [rng.choice(family_values) for _ in family_values]
            bootstrap_values = [value for group in selected for value in group]
            signs = [rng.choice((-1, 1)) for _ in family_values]
            permuted = [value * sign for group, sign in zip(family_values, signs) for value in group]
        else:
            bootstrap_values = [rng.choice(values) for _ in values]
            permuted = [value * rng.choice((-1, 1)) for value in values]
        boot.append(statistics.mean(bootstrap_values))
        perms.append(statistics.mean(permuted))
    observed = statistics.mean(values)
    stdev = statistics.stdev(values) if len(values) > 1 else 0
    return {
        'pairCount': len(values), 'familyCount': len(families), 'meanDifference': observed,
        'ci95': [percentile(boot, 0.025), percentile(boot, 0.975)],
        'permutationP2sided': (1 + sum(abs(value) >= abs(observed)-1e-12 for value in perms)) / (samples+1),
        'wins': sum(value > 1e-12 for value in values), 'ties': sum(abs(value) <= 1e-12 for value in values),
        'losses': sum(value < -1e-12 for value in values),
        'pairedStandardizedEffect': observed/stdev if stdev else None,
        'bootstrapSamples': samples, 'permutationSamples': samples, 'seed': seed,
    }


results = {}
for side in ('a', 'b'):
    results[side] = {}
    for split in ('TUNING', 'TEST', 'ALL'):
        methods = benchmark['exploratoryMetricsByReviewedFile'][side][split]
        truth = {row['queryId']: row for row in methods['B4']['perQuery']}
        comparisons = {}
        for method in ('B0', 'B1', 'B2', 'B3', 'BM25', 'RRF'):
            baseline = {row['queryId']: row for row in methods[method]['perQuery']}
            for metric in ('ndcg5', 'recall5'):
                pairs = [{'queryId': key, 'family': row['family'], 'difference': row[metric]-baseline[key][metric]}
                         for key, row in truth.items()
                         if row[metric] is not None and baseline[key][metric] is not None]
                name = f'B4_vs_{method}_{metric}'
                comparisons[name] = {
                    'queryPaired': paired_test(pairs, False, 20261205) if len(pairs) >= 2 else None,
                    'familyClustered': paired_test(pairs, True, 20261206) if len(pairs) >= 2 else None,
                }
        # Holm across the 12 planned B4 comparisons within each side/split.
        for method_kind in ('queryPaired', 'familyClustered'):
            ordered = sorted(((name, entry[method_kind]['permutationP2sided'])
                              for name, entry in comparisons.items() if entry[method_kind]), key=lambda item: item[1])
            running = 0
            for rank, (name, pvalue) in enumerate(ordered):
                running = max(running, min(1, pvalue * (len(ordered)-rank)))
                comparisons[name][method_kind]['holmAdjustedP'] = running
        results[side][split] = comparisons

output = {
    'schemaVersion': 'p4-fix-statistics-v1', 'status': 'EXPLORATORY_AI_ASSISTED_REVIEWED_LABELS',
    'finalHumanRelevanceInference': 'BLOCKED_ADJUDICATION_AND_INDEPENDENCE_PROVENANCE',
    'methods': 'paired bootstrap percentile CI and paired sign-flip permutation; query and family-clustered units',
    'familyDependence': '20 families, five variants each; TEST has five families, so low power',
    'multipleComparisonCorrection': 'Holm across 12 planned NDCG@5/Recall@5 comparisons per file and split',
    'comparisons': results,
}
(FIX / 'P4_FIX_STATISTICS.json').write_text(json.dumps(output, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
print(json.dumps({'status': output['status'], 'comparisons': sum(len(x) for side in results.values() for x in side.values())}, ensure_ascii=False))
