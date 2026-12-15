# P2–P5 experiment data protocol (design only)

**Scope.** The P4/P5 files listed in `baseline-manifest.json` remain immutable historical evidence. This protocol defines a separate future dataset; it creates no new query, label, candidate, ranking, or benchmark result. Automated labels in P5 are not human ground truth.

## Versioned, immutable packages

- Use an independent identifier such as `educonnect-tutor-v2`, then freeze `dataset-v2.json`, `candidate-snapshot-v2.json`, `annotation-package-v2.json`, `split-manifest-v2.json`, and `ranking-run-v2-<run-id>.json`. Never reuse a P4/P5 version or overwrite an existing run.
- Each manifest records `schemaVersion`, `datasetVersion`, UTC creation time, branch, commit, dirty-worktree source SHA-256 manifest, query/candidate counts, `candidateSnapshotSha256`, per-file byte SHA-256, Qdrant collection/version/model/dimensions/distance and canonical point/document hash, generation model and prompt version, ranking configuration and evaluator version.
- Hash raw file bytes for file integrity. State separately when a field hashes canonical JSON (dataset/candidate) or `point.id|documentHash` lines (Qdrant). Sign or store the manifest in immutable repository/object storage after review; an uncommitted local file is a measured draft freeze, not an independently preserved archive.
- Any source, query, candidate, label, Qdrant, model or scoring change creates a new version/run. Never edit an old file to make a hash match.

## Candidate and annotation identity

Candidate snapshot rows require `snapshotVersion`, `scopeId`, `queryId`, `pseudonymousTutorId`, approved subject/level/mode, public evidence fields, `capabilityId`, `candidateDocumentSha256`, Qdrant point ID and `documentHash` if indexed, plus source timestamp. The snapshot manifest binds every query to its exact candidate set and hashes the whole canonical snapshot. Point metadata are evidence only; Qdrant must not add a tutor outside the authoritative candidate set.

The annotation package contains one row for every `(queryId, pseudonymousTutorId, candidateSnapshotSha256)` pair, including HARD violations, with blinded public evidence and no score/rank/semantic similarity. It rejects duplicate or missing pairs, unknown query/tutor IDs, mismatched snapshot hashes and mismatched HARD markers. Labels use `0/1/2` with the rubric and evidence text; HARD-violating pairs must be `0`. Human annotators A and B receive separate blinded copies with stable IDs, no access to one another's labels, model labels or run rankings. Adjudication is a third versioned file with disagreement decision and rationale. `annotatorId`, timestamps, rubric version, adjudicator and provenance must be retained. P5 `LLM_JUDGE_CHATGPT` may be used for tooling checks only.

## Split before tuning

- Assign a stable `intentFamilyId` to each underlying learning need. Put its exact wording, paraphrases, schedule/budget variants and any near duplicate in the **same** split. To be conservative, group current P5 subject/level learning goals across online/offline variants; the ten P5 scopes reduce to roughly five families and are too small for a strong held-out claim.
- Freeze a deterministic `split-manifest-v2.json` **before** label inspection or parameter search: `datasetVersion`, `splitAlgorithmVersion`, seed, list of family IDs with member query IDs, assignment (`TUNING` or `TEST`), strata counts, and SHA-256. Split by family/query ID, never randomly by query–tutor pair. All tutors for a query stay together. Check zero family overlap, zero query overlap and duplicate/near-duplicate leakage by manual review plus normalized-text checks.
- Use tuning only for choosing weights, λ, thresholds, prompts and model candidates. Lock choices and code hash before opening test labels/rankings. Evaluate B0–B4 on the same frozen test queries and candidate snapshot. Paired comparisons/CI use **query** as the sampling unit, not pairs. Report expected-empty separately and retain all denominator/sample-size rules.
- If the current small P5 set is reused for design, it is development evidence only; do not relabel its previously inspected test portion as an independent holdout. Obtain additional distinct intent families or a later time-based/external snapshot for a credible final test.

## Validation gates

1. Recompute raw-file SHA-256 and canonical dataset/candidate/Qdrant hashes; compare declared hash types exactly. Do not equate the current local Qdrant inventory with P5.
2. Check schema version, unique IDs, query→family→split membership, candidate scope, pair completeness, label vocabulary, HARD consistency, evidence presence and two independent human annotators before human metrics.
3. Check no test query/family appears in tuning logs, prompts, examples or feature-selection reports. Freeze config before test evaluation and archive both the decision log and final run.
4. Run evaluator with explicit provenance mode. A run using one automated labeler must say `AUTOMATED_SINGLE`; it cannot satisfy the human-label gate. Record NDCG/P/Recall/MRR, expected-empty, sample sizes, paired CI and win/tie/loss for each version without rewriting P5.

The current P5 package already binds 60 query IDs, 21 pseudonymous tutor IDs and 300 pairs to candidate snapshot `ea5060ea…`; this is a structural starting point for P2 annotation. It has zero completed independent human labels. The new version/split is still a proposal, not a completed dataset.
