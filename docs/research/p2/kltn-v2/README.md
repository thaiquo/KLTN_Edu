# P2 KLTN v2 candidate evidence

This version reuses the original P2 100 query IDs, 20 intent families, 75/25 TUNING/TEST split and 700 query–tutor pairs. It updates only the P2 tutors' public evidence after the development-profile rewrite and Qdrant sync. The original P2 files remain untouched.

`manifest.json` binds the original query file, original P2 manifest, new candidate snapshot, full Qdrant inventory and blank A/B/adjudication templates by SHA-256. Use the rubric in `../P2_ANNOTATION_GUIDELINES.md`. Keep annotators A and B separate; do not fill model-generated labels or calculate κ until both humans finish independently. The existing query text and pair IDs map directly to the original P2 version.

Generate a later version in a **new** directory; `p2-build-kltn-snapshot.mjs` refuses to overwrite this one. No B0–B4 evaluation has been run on these updated profiles.
