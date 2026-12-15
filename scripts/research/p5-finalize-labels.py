"""Validate the user-submitted P5 review workbook and freeze its labels."""

import csv
import hashlib
import json
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / "docs/research/p5/final"
SOURCE = BASE / "P5_HOLDOUT_LABEL_REVIEW.xlsx"
SUBMITTED = BASE / "P5_HOLDOUT_LABEL_REVIEW_SUBMITTED.xlsx"
OUTPUT = BASE / "P5_FINAL_HOLDOUT_LABELS.csv"
PROVENANCE = BASE / "P5_LABEL_SUBMISSION_VALIDATION.json"


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def rows(path, data_only):
    workbook = openpyxl.load_workbook(path, read_only=True, data_only=data_only)
    if workbook.sheetnames != ["Label review"]:
        raise ValueError(f"unexpected sheets: {workbook.sheetnames}")
    sheet = workbook["Label review"]
    header = next(sheet.iter_rows(min_row=8, max_row=8, min_col=2, max_col=17, values_only=True))
    expected = (
        "queryId", "intentFamilyId", "tutorAlias", "queryText", "subject", "level",
        "hardViolations", "bio", "subjectEvidence", "availability", "tuitionVND",
        "label", "evidenceNote", "reviewerName", "reviewedAt", "aiToolUse",
    )
    if tuple(header) != expected:
        raise ValueError("review headers changed")
    result = [tuple(r) for r in sheet.iter_rows(min_row=9, min_col=2, max_col=17, values_only=True) if r[0] is not None]
    workbook.close()
    return result


if OUTPUT.exists() or PROVENANCE.exists():
    raise FileExistsError("P5 labels already frozen; do not overwrite")
original = rows(SOURCE, True)
submitted = rows(SUBMITTED, True)
raw = rows(SUBMITTED, False)
if len(original) != len(submitted) or len(submitted) != 108 or len(raw) != 108:
    raise ValueError("expected 108 rows")
snapshot = json.loads((BASE / "P5_CANDIDATE_SNAPSHOT.json").read_text(encoding="utf-8"))
queries = json.loads((BASE / "P5_HOLDOUT_QUERIES.json").read_text(encoding="utf-8"))
qmap = {q["queryId"]: q for q in queries}
expected_pairs = {(r["queryId"], r["pseudonymousTutorId"]) for r in snapshot}
if len(expected_pairs) != 108:
    raise ValueError("snapshot pair count/uniqueness")
seen = set()
records = []
for index, (before, after, raw_row) in enumerate(zip(original, submitted, raw), start=9):
    if before[:11] != after[:11]:
        raise ValueError(f"frozen input columns B:L changed at row {index}")
    if any(cell != value for cell, value in zip(raw_row, after)):
        raise ValueError(f"formula or cached value mismatch at row {index}")
    query_id, family, alias = after[:3]
    pair = (query_id, alias)
    if pair not in expected_pairs or pair in seen:
        raise ValueError(f"unknown or duplicate pair at row {index}: {pair}")
    seen.add(pair)
    query = qmap[query_id]
    if family != query["intentFamilyId"] or after[3] != query["text"]:
        raise ValueError(f"query/family mismatch at row {index}")
    label, note, reviewer, reviewed_at, ai_use = after[11:16]
    if str(label) not in {"0", "1", "2"} or isinstance(label, bool):
        raise ValueError(f"invalid label at row {index}")
    if any(not isinstance(x, str) or not x.strip() for x in (note, reviewer, reviewed_at, ai_use)):
        raise ValueError(f"missing provenance field at row {index}")
    if datetime.fromisoformat(reviewed_at).tzinfo is None:
        raise ValueError(f"reviewedAt has no offset at row {index}")
    records.append({
        "queryId": query_id,
        "intentFamilyId": family,
        "pseudonymousTutorId": alias,
        "finalLabel": str(label),
        "labelProvenance": "USER_SUBMITTED_AI_ASSISTED_HUMAN_REVIEWED",
        "evidenceNote": note.strip(),
        "reviewerName": reviewer.strip(),
        "reviewedAtAsDeclared": reviewed_at.strip(),
        "aiToolUseAsDeclared": ai_use.strip(),
    })
if seen != expected_pairs:
    raise ValueError("submitted workbook omits snapshot pairs")
if len({r["reviewerName"] for r in records}) != 1 or len({r["reviewedAtAsDeclared"] for r in records}) != 1:
    raise ValueError("reviewer/time pattern changed; inspect before freezing")
if {r["reviewerName"] for r in records} != {"Huỳnh Ngọc Quốc Thái"}:
    raise ValueError("unexpected reviewer name")

with OUTPUT.open("x", encoding="utf-8", newline="") as stream:
    writer = csv.DictWriter(stream, fieldnames=list(records[0]))
    writer.writeheader()
    writer.writerows(records)
provenance = {
    "schemaVersion": "p5-submitted-label-validation-v1",
    "validatedAt": datetime.now(timezone.utc).isoformat(),
    "status": "STRUCTURE_AND_PROVENANCE_FIELDS_PASS",
    "sourceWorkbookSha256": sha(SOURCE),
    "submittedWorkbookSha256": sha(SUBMITTED),
    "candidateSnapshotSha256": sha(BASE / "P5_CANDIDATE_SNAPSHOT.json"),
    "querySha256": sha(BASE / "P5_HOLDOUT_QUERIES.json"),
    "finalLabelsSha256": sha(OUTPUT),
    "pairCount": len(records),
    "labelCounts": dict(sorted(Counter(r["finalLabel"] for r in records).items())),
    "reviewerNameAsDeclared": records[0]["reviewerName"],
    "reviewedAtAsDeclared": records[0]["reviewedAtAsDeclared"],
    "reviewedAtInterpretation": "one repeated time in all workbook rows; not 108 independently observed review events",
    "aiToolUseAsDeclared": records[0]["aiToolUseAsDeclared"],
    "userSubmission": "user stated labeling is complete and supplied this workbook in conversation",
    "externalHumanReviewVerification": False,
    "checks": {
        "all108PairsUniqueAndComplete": True,
        "frozenWorkbookInputsUnchanged": True,
        "labels012AndNotesPresent": True,
        "reviewerTimeAndAiDisclosurePresent": True,
        "rawWorkbookPreservedByteForByte": True,
    },
}
PROVENANCE.write_text(json.dumps(provenance, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(json.dumps({k: provenance[k] for k in ("status", "pairCount", "labelCounts", "reviewerNameAsDeclared")}, ensure_ascii=True))
