"""Predeclared paired inference on user-submitted P5 holdout labels."""

import hashlib
import json
import math
import random
import statistics
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / "docs/research/p5/final"
benchmark = json.loads((BASE / "P5_BENCHMARK_RESULTS.json").read_text(encoding="utf-8"))
validation = json.loads((BASE / "P5_LABEL_SUBMISSION_VALIDATION.json").read_text(encoding="utf-8"))
assert benchmark["labelGate"] == "USER_SUBMITTED_AI_ASSISTED_HUMAN_REVIEWED"
assert benchmark["finalLabelsSha256"] == validation["finalLabelsSha256"]
assert benchmark["relevanceMetrics"]["B4"]["ndcgDenominator"] == 20


def percentile(values, fraction):
    values = sorted(values)
    index = fraction * (len(values) - 1)
    lo, hi = math.floor(index), math.ceil(index)
    return values[lo] * (hi - index) + values[hi] * (index - lo) if hi != lo else values[lo]


def paired_test(pairs, clustered, seed):
    rng = random.Random(seed)
    values = [row["difference"] for row in pairs]
    families = {}
    for row in pairs:
        families.setdefault(row["family"], []).append(row["difference"])
    family_values = list(families.values())
    samples = 2000
    boot, perms = [], []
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
        "pairCount": len(values), "familyCount": len(families), "meanDifference": observed,
        "ci95": [percentile(boot, 0.025), percentile(boot, 0.975)],
        "permutationP2sided": (1 + sum(abs(value) >= abs(observed) - 1e-12 for value in perms)) / (samples + 1),
        "wins": sum(value > 1e-12 for value in values),
        "ties": sum(abs(value) <= 1e-12 for value in values),
        "losses": sum(value < -1e-12 for value in values),
        "pairedStandardizedEffect": observed / stdev if stdev else None,
        "bootstrapSamples": samples, "permutationSamples": samples, "seed": seed,
    }


methods = benchmark["relevanceMetrics"]
truth = {row["queryId"]: row for row in methods["B4"]["perQuery"]}
comparisons = {}
for method in ("B0", "B1", "B2", "B3", "BM25", "RRF"):
    baseline = {row["queryId"]: row for row in methods[method]["perQuery"]}
    for metric in ("ndcg5", "recall5"):
        pairs = [{"queryId": key, "family": row["family"], "difference": row[metric] - baseline[key][metric]}
                 for key, row in truth.items() if row[metric] is not None and baseline[key][metric] is not None]
        name = f"B4_vs_{method}_{metric}"
        comparisons[name] = {
            "queryPaired": paired_test(pairs, False, 20261205) if len(pairs) >= 2 else None,
            "familyClustered": paired_test(pairs, True, 20261206) if len(pairs) >= 2 else None,
        }
for unit in ("queryPaired", "familyClustered"):
    ordered = sorted(((name, result[unit]["permutationP2sided"])
                      for name, result in comparisons.items() if result[unit]), key=lambda x: x[1])
    running = 0
    for index, (name, p) in enumerate(ordered):
        running = max(running, min(1, p * (len(ordered) - index)))
        comparisons[name][unit]["holmAdjustedP"] = running

output = {
    "schemaVersion": "p5-final-statistics-v1",
    "status": "USER_SUBMITTED_AI_ASSISTED_HUMAN_REVIEWED",
    "primaryComparison": "B4_vs_B2_ndcg5",
    "labelEvidence": "user-submitted workbook; reviewer/time/AI use as declared; no external verification",
    "finalLabelsSha256": benchmark["finalLabelsSha256"],
    "rankingSourceSha256": hashlib.sha256((BASE / "P5_BENCHMARK_RESULTS.json").read_bytes()).hexdigest(),
    "queryCount": 20, "familyCount": 10,
    "methods": "paired bootstrap percentile CI and paired sign-flip permutation; query and family-clustered units",
    "familyDependence": "two paraphrase/budget variants per family; clustered inference uses 10 families",
    "multipleComparisonCorrection": "Holm across 12 planned B4 versus baseline NDCG@5/Recall@5 comparisons",
    "cosineNotIndependent": "COSINE order duplicates B3 in 20/20 queries and is not included in Holm family",
    "comparisons": comparisons,
}
(BASE / "P5_STATISTICAL_TESTS.json").write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(json.dumps({"status": output["status"], "primary": comparisons["B4_vs_B2_ndcg5"],
                  "vsBM25": comparisons["B4_vs_BM25_ndcg5"]}, ensure_ascii=True))
