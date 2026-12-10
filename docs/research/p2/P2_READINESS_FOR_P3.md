# P2 readiness for P3

Status: **HUMAN ANNOTATION PENDING — P3 evaluation gate BLOCKED** (2026-12-05).

| Gate | State | Evidence / next action |
|---|---|---|
| Local data and rollback | PASS | PostgreSQL custom-format backup and 30 new approved synthetic tutors; DBeaver SQL and local verification in `P2_DATA_EXPANSION_REPORT.md`. |
| Search V2 and vector index | PASS | 60 public tutors, 161 Qdrant points; original 107 P1 point IDs/hash/timestamps unchanged. |
| Runtime matching smoke | PASS for tested cases | Student Analyze→Ground plus HARD/SOFT/empty Match with real APIs. This is not an accuracy or quality benchmark. |
| Frozen candidate design | DRAFT | 100 queries, 700 pairs, 20 families, file hashes in manifest. Archive immutable version with reviewed methodology before labels. |
| Independent human A/B labels | PENDING | Assign two humans, blind files, collect 700 labels each and evidence notes. |
| Adjudication and κ | BLOCKED | Compute only after completed independent A/B handoffs. |
| Held-out comparison | BLOCKED | Freeze model/prompt/weights/code before opening 25 TEST queries; evaluate B0–B4 on exactly the same candidate sets. |
| External validity | PENDING | All profiles are synthetic and local; add later real, consented or time-separated evaluation before deployment claims. |

Do not merge P2 data into the P4/P5 historical package, compare raw P2 metrics with the old automatic-label results, or call this a demonstrated improvement. The `P2_DATASET_MANIFEST.json` records a measured local draft; it is not yet an independent immutable archive.
