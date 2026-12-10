# P2 independent relevance annotation, rubric v1

## Materials and blinding

Use `P2_QUERIES.json`, `P2_CANDIDATE_SNAPSHOT.json`, and the separate `P2_ANNOTATION_A.csv` or `P2_ANNOTATION_B.csv`. Each file has 700 blank `label` and `evidenceNote` cells. Distribute A and B privately; neither annotator sees the other's labels, AI scores, semantic ranks, prior P5 labels, or adjudication. The CSV rows contain only the user need, public profile evidence, declared tuition and availability. The pseudonym is stable within this P2 snapshot; personal contact data are absent.

## Label 0/1/2

- **2 — Strong fit:** approved subject and level, mode and confirmed HARD conditions pass, with direct, concrete profile evidence for the requested topic or skill. A clear lesson method or example supports the fit.
- **1 — Plausible/partial fit:** approved core subject and level and HARD conditions pass, but topic evidence is partial or general, or there is a meaningful SOFT schedule/budget compromise. Missing topic mention alone is *not* proof of mismatch; record uncertainty in `evidenceNote`.
- **0 — Unsuitable:** a verified HARD violation (subject/level/mode, or user-confirmed HARD schedule/budget), or positive evidence that the tutor's capability is incompatible with the request. A profile merely silent about a topic must not be automatically labeled 0.

`hardViolations` is a machine-generated audit hint from the frozen public snapshot. Verify the source fields before applying label 0. A lexical mention of a topic in a negated sentence is not positive expertise evidence. P2-02 and P2-14 intentionally test this trap. P2-06 has no documented experience years in the Account tutor profile; the mandatory Learning registration uses `0` as an unknown sentinel. Do not treat `0` as proven zero years or silently infer experience.

## Process

1. Each annotator works independently across all 700 `(queryId, pseudonymousTutorId)` pairs, writes `label` and a short quotation or field reference in `evidenceNote`, and records annotator ID, UTC completion time and rubric version in a separate handoff log.
2. Validate labels are exactly 0, 1 or 2, pair IDs are complete and unique, and no test query was used to tune prompts, weights or λ.
3. Only after both signed handoffs, join A/B by pair key. Calculate ordinary and quadratic weighted Cohen's κ with observed agreement and a 3×3 confusion table. Report missing labels separately and never compute κ from incomplete rows as if complete.
4. Send disagreements to a third adjudicator using `P2_ADJUDICATION.csv`. Fill `labelA`, `labelB`, `finalLabel`, `adjudicator`, and `rationale`; retain both original files. Agreement rows may be copied only after the A/B freeze, with an explicit rule in the adjudication log.
5. Freeze final labels and provenance before any held-out TEST evaluation. The 15 TUNING families (75 queries) may inform model selection. The 5 TEST families (25 queries) remain closed until configuration and code hashes are fixed.

No human labels, κ, final relevance metrics or comparative gains exist yet. The generated candidate and HARD flags are study design metadata, not judgments by humans.
