"""Audit P3 draft gold and prepare a human-review queue without approving labels."""
from __future__ import annotations

import csv
import hashlib
import json
from collections import Counter, defaultdict
from pathlib import Path

from openpyxl import load_workbook  # read-only input; XLSX output is authored separately

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / "docs/research"
OUT = BASE / "p3/gold-review-finalization"
OUT.mkdir(parents=True, exist_ok=True)


def load(rel):
    return json.loads((ROOT / rel).read_text(encoding="utf-8"))


def sha(rel):
    return hashlib.sha256((ROOT / rel).read_bytes()).hexdigest()


inputs = [
    "docs/research/reviewer-response-final/P3_GOLD_HUMAN_REVIEW.xlsx",
    "docs/research/p3/P3_GOLD_REFERENCE.json",
    "docs/research/p2/P2_QUERIES.json",
    "docs/research/p3/fix/P3_FIX_RUNTIME_RESULTS.json",
    "docs/research/p3/fix/P3_FIX_FIELD_METRICS.json",
    "docs/research/p3/fix/P3_FIX_RAW_GEMINI.json",
    "backend/learning-service/src/main/resources/db/migration/V4__teaching_catalog_reference_data.sql",
]
before = {p: sha(p) for p in inputs}
gold_file = load(inputs[1]); gold = gold_file["queries"]
source = {q["queryId"]: q for q in load(inputs[2])}
runtime_file = load(inputs[3]); runtime = {a["queryId"]: a for a in runtime_file["attempts"]}
metrics = load(inputs[4]); details = {d["queryId"]: d for d in metrics["details"]}
assert gold_file["labelStatus"] == "RULE_DRAFT_NOT_HUMAN_ADJUDICATED"
assert len(gold) == len(source) == len(runtime) == len(details) == 100
ids = [q["queryId"] for q in gold]
assert len(set(ids)) == 100 and set(ids) == set(source) == set(runtime) == set(details)
assert Counter(q["split"] for q in gold) == {"TUNING": 75, "TEST": 25}
families = Counter(q["intentFamilyId"] for q in gold)
assert len(families) == 20 and set(families.values()) == {5}

book = load_workbook(ROOT / inputs[0], read_only=True, data_only=False)
assert book.sheetnames == ["P3 Gold Review"]
sheet = book.active
header = [sheet.cell(4, c).value for c in range(2, 20)]
assert header[0] == "Query ID" and header[14] == "Gold sửa bởi người duyệt JSON"
book_rows = list(sheet.iter_rows(min_row=5, max_row=104, min_col=2, max_col=19, values_only=True))
assert len(book_rows) == 100 and len({r[0] for r in book_rows}) == 100
wb_by_id = {r[0]: r for r in book_rows}
assert set(wb_by_id) == set(ids)
assert all(wb_by_id[q["queryId"]][2] == q["text"] == source[q["queryId"]]["text"] for q in gold)

decisions = {}
for ident, row in wb_by_id.items():
    correction, decision, reviewer, reviewed_at = row[14:18]
    if all(x in (None, "") for x in (correction, decision, reviewer, reviewed_at)):
        decisions[ident] = "PENDING"
    elif decision == "APPROVE_AS_IS" and correction in (None, "") and reviewer and reviewed_at:
        decisions[ident] = "APPROVED_AS_IS"
    elif decision == "APPROVE_CORRECTION" and correction and reviewer and reviewed_at:
        parsed = json.loads(correction)
        assert isinstance(parsed, dict), ident
        decisions[ident] = "APPROVED_CORRECTION"
    else:
        decisions[ident] = "INCOMPLETE_REVIEW"
assert Counter(decisions.values()) == {"PENDING": 100}, "Unexpected review decisions; inspect before any output"

budget_errors = []
topic_mismatches = []
flags = defaultdict(list)
for q in gold:
    ident = q["queryId"]
    assert q["status"] == "RULE_DRAFT_NOT_HUMAN_ADJUDICATED"
    assert len(q["weakTopics"]) == 1 and q["weakTopics"][0] in q["text"]
    budget = q["budget"]
    if "ngân sách không quá" in q["text"]:
        assert budget["min"] is None and budget["max"] is not None and budget["target"] is None
        assert q["budgetConstraintMode"] == "HARD"
    elif "mong muốn khoảng" in q["text"]:
        assert budget["min"] is None and budget["max"] is None and budget["target"] is not None
        assert q["budgetConstraintMode"] == "SOFT"
    else:
        raise AssertionError(f"Unrecognized budget wording: {ident}")
    if "chỉ học được" in q["text"]:
        assert q["scheduleConstraintMode"] == "HARD"
    elif "ưu tiên học" in q["text"]:
        assert q["scheduleConstraintMode"] == "SOFT"
    else:
        raise AssertionError(f"Unrecognized schedule wording: {ident}")
    analyze = runtime[ident]["analyze"]["requirement"]
    if budget["max"] is not None and analyze["budget"].get("target") is not None:
        budget_errors.append(ident)
    if not details[ident]["normalizedCorrect"]["weakTopic"]:
        topic_mismatches.append(ident)
    if q["subjectHint"] == "Spring Boot":
        flags[ident].append("SPRING_GOAL_VS_LEVEL")
    if q["subjectHint"] == "TOEIC":
        flags[ident].append("TOEIC_TARGET_VS_CATALOG_LABEL")
    if ident in topic_mismatches:
        flags[ident].append("TOPIC_COMPARISON")

assert len(budget_errors) == 59 and sum(q["budget"]["max"] is not None for q in gold) == 60
assert len(topic_mismatches) == 19
assert len(flags) == 25
family_topics = defaultdict(set)
for q in gold:
    family_topics[q["intentFamilyId"]].add(tuple(q["weakTopics"]))
assert all(len(values) == 1 for values in family_topics.values())

proposals = []
for q in gold:
    ident = q["queryId"]
    if ident not in flags:
        continue
    kinds = flags[ident]
    if "SPRING_GOAL_VS_LEVEL" in kinds:
        proposal = ("Người duyệt chọn: (A) giữ levelHint='làm dự án' nếu xem là cấp Hướng dẫn dự án "
                    "trong catalog; hoặc (B) levelHint=null và ghi 'làm dự án' là learningGoal. "
                    "Giữ nguyên topic JWT cookie, CSRF, RBAC cho Spring Boot API.")
        reason = ("Câu gốc không nêu trình độ đầu vào. Catalog có PROJECT_MENTORING/Hướng dẫn dự án "
                  "(COACHING_LEVEL), nhưng đó không tự chứng minh người học nêu cấp độ.")
    elif "TOEIC_TARGET_VS_CATALOG_LABEL" in kinds:
        number = "650" if "650" in q["levelHint"] else "750"
        proposal = (f"Giữ raw Gold 'mục tiêu {number}' đúng câu gốc; nếu cần mã catalog, "
                    f"ghi riêng TOEIC_{number} (nhãn catalog '{number}+'). Không đổi mục tiêu thành '{number}+'. "
                    "Giữ nguyên nội dung chủ đề và giới hạn thời gian nếu có.")
        reason = "Mục tiêu điểm nêu trong câu là giá trị đích; dấu '+' là tên mức trong catalog, không có trong câu gốc."
    else:
        proposal = "Giữ topic Gold đầy đủ như câu gốc; đánh dấu Analyze rút gọn là sai/thiếu ý nếu người duyệt xác nhận."
        reason = "Topic Gold là nguyên văn nhu cầu; Analyze đã lưu bỏ bớt bối cảnh, không dùng kết quả hệ thống để sửa Gold."
    proposals.append({"queryId": ident, "intentFamilyId": q["intentFamilyId"],
        "issueTypes": ";".join(kinds), "queryText": q["text"],
        "currentGold": json.dumps({k:q[k] for k in ("subjectHint","levelHint","weakTopics","budget",
                                           "scheduleConstraintMode","budgetConstraintMode")}, ensure_ascii=False),
        "analyzeObserved": json.dumps({"levelHint":runtime[ident]["analyze"]["requirement"].get("levelHint"),
                                        "weakTopics":runtime[ident]["analyze"]["requirement"].get("weakTopics")}, ensure_ascii=False),
        "proposedReview": proposal, "reason": reason,
        "reviewerDecision": "", "reviewerName": "", "reviewedAt": "", "status": "PENDING"})

with (OUT / "P3_GOLD_REVIEW_CASES.csv").open("w", encoding="utf-8-sig", newline="") as fh:
    writer = csv.DictWriter(fh, fieldnames=list(proposals[0]))
    writer.writeheader(); writer.writerows(proposals)

strict_full = sum(d["normalizedStrictFull"] for d in details.values())
full = sum(d["normalizedFullCorrect"] for d in details.values())
strict_target_full = sum(d["normalizedStrictFull"] and ident not in budget_errors for ident,d in details.items())
target_full = sum(d["normalizedFullCorrect"] and ident not in budget_errors for ident,d in details.items())
assert (full, strict_full, target_full, strict_target_full) == (80,71,32,29)
metric_rows = [
    ("Raw Gemini", "full semantic (historic policy)", metrics["after"]["rawFullCorrect"], 100, "EXPLORATORY_RULE_GOLD"),
    ("Analyze Java", "full semantic (historic policy)", full, 100, "EXPLORATORY_RULE_GOLD"),
    ("Raw Gemini", "strict full (historic policy)", metrics["after"]["rawStrictFull"], 100, "EXPLORATORY_RULE_GOLD"),
    ("Analyze Java", "strict full (historic policy)", strict_full, 100, "EXPLORATORY_RULE_GOLD"),
    ("Analyze Java", "full semantic; max-only target checked", target_full, 100, "EXPLORATORY_DIAGNOSTIC_NOT_OFFICIAL"),
    ("Analyze Java", "strict full; max-only target checked", strict_target_full, 100, "EXPLORATORY_DIAGNOSTIC_NOT_OFFICIAL"),
    ("Analyze Java", "invented target on max-only Gold", len(budget_errors), 60, "ERROR_COUNT_NOT_ACCURACY"),
    ("Ground", "subject ID vs P2 catalog metadata", metrics["after"]["subjectIdCorrect"], 100, "EXPLORATORY_CATALOG_REFERENCE"),
    ("Ground", "level ID vs P2 catalog metadata", metrics["after"]["levelIdCorrect"], 100, "EXPLORATORY_CATALOG_REFERENCE"),
    ("Ground", "budget preserved from Analyze", metrics["after"]["budgetPreserved"], 100, "PRESERVATION_NOT_ACCURACY"),
]
for field in ("subject", "level", "scheduleDay", "scheduleTime", "budgetMin", "budgetMax",
              "budgetTarget", "weakTopic", "scheduleMode", "budgetMode"):
    cell = metrics["after"]["normalizedFields"][field]
    metric_rows.append(("Analyze Java", field, cell["correct"], cell["denominator"],
                        "EXPLORATORY_RULE_GOLD; TARGET_MAX_ONLY_EXCLUDED" if field == "budgetTarget"
                        else "EXPLORATORY_RULE_GOLD"))
with (OUT / "P3_EXPLORATORY_METRIC_TABLE.csv").open("w", encoding="utf-8-sig", newline="") as fh:
    writer = csv.writer(fh)
    writer.writerow(["component", "metric", "numerator", "denominator", "status"])
    writer.writerows(metric_rows)
summary = {"schemaVersion":"p3-gold-review-audit-v1", "goldStatus":gold_file["labelStatus"],
    "totalQueries":100, "reviewStatusCounts":dict(Counter(decisions.values())),
    "userGeneralFeedback":{"status":"CONFIRMED_GENERAL_REVIEW_WITH_REQUESTED_CLARIFICATIONS",
                           "source":"user messages 2026-12-05; feedback is not a per-row workbook decision"},
    "rowsWithoutFlaggedIssue":75,
    "flaggedReviewRows":len(proposals), "flagTypes":dict(Counter(k for kinds in flags.values() for k in kinds)),
    "topicFamilyConsistency":20, "maxOnlyGoldRows":60, "maxOnlyAnalyzeInventedTargetRows":59,
    "topicComparisonMismatches":19, "oldExploratory":{"full":full,"strict":strict_full},
    "exploratoryWithMaxOnlyTargetChecked":{"full":target_full,"strict":strict_target_full},
    "humanValidatedMetricStatus":"BLOCKED_PENDING_100_REVIEW_DECISIONS",
    "officialFinalGoldCreated":False, "officialAccuracyCalculated":False,
    "inputSha256":before, "sourceRevision":runtime_file["sourceRevision"]}
(OUT / "P3_GOLD_REVIEW_AUDIT.json").write_text(json.dumps(summary,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")

workbook_payload = {"headers":header,"rows":[list(wb_by_id[i]) for i in ids],"proposals":proposals,
    "statusByQuery":decisions}
(ROOT / "backend/ai-service/target/p3-gold-review-workbook-data.json").write_text(
    json.dumps(workbook_payload,ensure_ascii=False),encoding="utf-8")
assert before == {p:sha(p) for p in inputs}
print(json.dumps({k:summary[k] for k in ("totalQueries","reviewStatusCounts","flaggedReviewRows",
    "maxOnlyGoldRows","maxOnlyAnalyzeInventedTargetRows","oldExploratory",
    "exploratoryWithMaxOnlyTargetChecked","humanValidatedMetricStatus")},ensure_ascii=False))
