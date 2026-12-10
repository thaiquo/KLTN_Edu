# P2 readiness gate — 2026-12-05

Overall: **PARTIAL**. P2 can start annotation preparation against the frozen P5 candidate package, but cannot claim independent human relevance or a new held-out result.

| Gate | State | Evidence / next condition | Blocker type |
|---|---|---|---|
| Historical P5 bytes frozen with SHA-256 | PASS for local inventory; PARTIAL for provenance | `baseline-manifest.json` records 29 artifact hashes and verifies them. Four file SHA values declared in the old P5 manifest do not equal current file bytes. Preserve both; determine historical hash method/origin and archive reviewed P1 manifest. | Documentation / provenance |
| Source and worktree identified | PASS locally | Branch, HEAD, all pre-P1 dirty paths and 14 related source content hashes recorded. HEAD alone is insufficient. No checkout/commit/merge occurred. | Technical before shared freeze |
| AI configuration provenance | PARTIAL | Defaults and allowlisted local environment values identified; Qdrant metadata verified. No provider response metadata proves the exact generation model used for every historical run. | Technical / documentation |
| Current Qdrant separated from P5 | PASS | Current 107-point read-only inventory hash `7a42dfa…` vs P5 `b62650c…`; current file has per-point metadata and its own SHA-256. P5 has only aggregate hash, so changed point IDs cannot be proven. | Historical evidence limit |
| Offline P5 reproduction | PASS for automated labels only | 14/14 p4 tests; `p4-evaluator.mjs` reproduces B0–B4, 60 queries, B4−B2 NDCG@5 +0.0006176688, CI crosses zero. | Human validity remains open |
| Leakage-safe tuning/test protocol | PASS as design; NOT EXECUTED | `experiment-data-protocol.md` defines intent-family grouping and split before tuning. No new split, queries, labels or benchmark was generated in P1. | Technical / study design |
| P2 annotation package binds query/tutor/snapshot | PASS structurally | P5 package has 60 unique query IDs, 21 pseudonymous tutors, 300 pairs and candidate hash `ea5060ea…`; evaluator validates pair/HARD markers. Two independent human label sets and adjudication remain empty. | Personnel |

Before scientific evaluation: resolve the four declared SHA discrepancies without changing P5 files; archive the P1 manifest; recruit two independent trained human annotators and an adjudicator; freeze a sufficiently sized intent-family split and candidate/Qdrant snapshot; document model/prompt versions; then run P2 labeling and only later P3–P5 test evaluation. Do not use the LLM label CSV as either human annotator.
