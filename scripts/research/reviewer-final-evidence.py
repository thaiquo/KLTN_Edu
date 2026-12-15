"""Read-only P3/P4/P5 evidence reconciliation for reviewer response.

Writes only docs/research/reviewer-response-final. It never calls APIs.
"""
from __future__ import annotations

import csv
import hashlib
import json
import math
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
R = ROOT / "docs/research"
OUT = R / "reviewer-response-final"
OUT.mkdir(exist_ok=True)


def read(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def rows(path):
    with (ROOT / path).open(encoding="utf-8-sig", newline="") as fh:
        return list(csv.DictReader(fh))


def digest(path):
    return hashlib.sha256((ROOT / path).read_bytes()).hexdigest()


def write(name, body):
    (OUT / name).write_text(body.rstrip() + "\n", encoding="utf-8")


def metric(order, truth):
    vals = [int(truth.get(i, 0)) for i in order[:5]]
    dcg = sum((2**v - 1) / math.log2(n + 2) for n, v in enumerate(vals))
    ideal = sum((2**v - 1) / math.log2(n + 2) for n, v in enumerate(sorted(truth.values(), reverse=True)[:5]))
    relevant = sum(v >= 1 for v in truth.values())
    return (dcg / ideal if ideal else None, sum(v >= 1 for v in vals) / relevant if relevant else None)


def avg(seq):
    valid = [v for v in seq if v is not None]
    return sum(valid) / len(valid) if valid else None


def rank(ids, scores, results):
    return sorted(ids, key=lambda i: (-scores[i], -float(results[i].get("rating") or 0),
                                        -float(results[i].get("reviewCount") or 0), i))


inputs = [
    "docs/research/p2/P2_QUERIES.json",
    "docs/research/p2/kltn-v2/candidate-snapshot.json",
    "docs/research/p2/kltn-v2/annotation-a-reviewed.csv",
    "docs/research/p2/kltn-v2/annotation-b-reviewed.csv",
    "docs/research/p4/fix/P4_FINAL_RELEVANCE_LABELS.csv",
    "docs/research/p4/fix/P4_FIX_RUNTIME_CAPTURE.json",
    "docs/research/p4/fix/P4_FIX_BENCHMARK.json",
    "docs/research/p4/fix/P4_FIX_SENSITIVITY.json",
    "docs/research/p5/final/P5_HOLDOUT_QUERIES.json",
    "docs/research/p5/final/P5_CANDIDATE_SNAPSHOT.json",
    "docs/research/p5/final/P5_FINAL_HOLDOUT_LABELS.csv",
    "docs/research/p5/final/P5_RUNTIME_CAPTURE.json",
    "docs/research/p5/final/P5_BENCHMARK_RESULTS.json",
    "docs/research/p5/final/P5_STATISTICAL_TESTS.json",
    "docs/research/p3/P3_GOLD_REFERENCE.json",
    "docs/research/p3/fix/P3_FIX_FIELD_METRICS.json",
    "docs/research/p3/fix/P3_FIX_RUNTIME_RESULTS.json",
    "docs/research/p3/fix/P3_FIX_RAW_GEMINI.json",
    "docs/research/p4/fix/P4_FIX_RUNTIME_ASSERTIONS.json",
    "docs/research/p4/fix/P4_AI_ADJUDICATION_PROPOSALS.csv",
    "docs/research/p5/final/P5_LATENCY_RESULTS.json",
    "docs/research/p5/final/P5_REPRODUCIBILITY_MANIFEST.json",
]
before = {p: digest(p) for p in inputs}
p4q = read(inputs[0]); p4snap = read(inputs[1]); p4live = read(inputs[5]); p4bench = read(inputs[6])
historic = read(inputs[7])["configurations"]
p4labels = rows(inputs[4])
assert len(p4q) == 100 and len(p4snap) == len(p4labels) == 700 and len(p4live["cases"]) == 100
assert len({(r["queryId"], r["pseudonymousTutorId"]) for r in p4labels}) == 700
assert Counter(q["split"] for q in p4q) == {"TUNING": 75, "TEST": 25}
p4_truth = defaultdict(dict)
for item in p4labels:
    p4_truth[item["queryId"]][item["pseudonymousTutorId"]] = int(item["finalLabel"])
p4_by_case = {x["queryId"]: x for x in p4live["cases"]}
p4_bench = {x["queryId"]: x for x in p4bench["cases"]}
p4_snap = defaultdict(list)
for item in p4snap:
    p4_snap[item["queryId"]].append(item)

configs = [(factor, lam) for factor in (0.5, 1, 1.5) for lam in (0, 1.5, 3, 4.5, 6)]
sens = {f"specialty{factor:g}_lambda{lam:g}": [] for factor, lam in configs}
for query in (x for x in p4q if x["split"] == "TUNING"):
    qid = query["queryId"]
    eligible = [x["pseudonymousTutorId"] for x in p4_snap[qid] if not x["hardViolations"]]
    live = {x["pseudonymousTutorId"]: x for x in p4_by_case[qid]["results"]}
    prod = p4_bench[qid]["rankings"]["B4"]
    assert set(prod) == set(eligible) == set(live) and len(prod) == len(eligible)
    for factor, lam in configs:
        key = f"specialty{factor:g}_lambda{lam:g}"
        scores = {}
        for ident in eligible:
            item = live[ident]
            weights = [(float(c["weight"]) * (factor if c["criterion"] == "specialty" else 1),
                        float(c["normalizedScore"])) for c in item["criteria"]]
            base = 100 * sum(w*s for w, s in weights) / sum(w for w, _ in weights) if weights else 0
            scores[ident] = base + float(item["semantic"]["rankBoost"]) * lam / 3
        order = rank(eligible, scores, live)
        ndcg, recall = metric(order, p4_truth[qid])
        sens[key].append((qid, order, prod, ndcg, recall))

csv_path = OUT / "SENSITIVITY_RESULTS.csv"
with csv_path.open("w", encoding="utf-8-sig", newline="") as fh:
    writer = csv.DictWriter(fh, fieldnames=["config", "specialtyWeightFactor", "lambdaRankBoost",
        "queryCount", "ndcg5", "ndcgDenominator", "recall5", "recallDenominator",
        "top1ChangedVsB4", "rankOrderChangedVsB4", "hardViolations", "source", "labelStatus"])
    writer.writeheader()
    for factor, lam in configs:
        key = f"specialty{factor:g}_lambda{lam:g}"
        rec = sens[key]
        top = sum((a[1][0] if a[1] else None) != (a[2][0] if a[2] else None) for a in rec)
        order = sum(a[1] != a[2] for a in rec)
        assert top == historic[key]["top1ChangedVsRuntime"] and order == historic[key]["rankOrderChangedVsRuntime"], key
        writer.writerow(dict(config=key, specialtyWeightFactor=factor, lambdaRankBoost=lam,
            queryCount=75, ndcg5=avg(a[3] for a in rec), ndcgDenominator=sum(a[3] is not None for a in rec),
            recall5=avg(a[4] for a in rec), recallDenominator=sum(a[4] is not None for a in rec),
            top1ChangedVsB4=top, rankOrderChangedVsB4=order, hardViolations=0,
            source="OFFLINE_RECONSTRUCTION_P4_FIX_RUNTIME_CAPTURE", labelStatus="RETROSPECTIVE_FINAL_LABELS_TUNING"))
assert sens["specialty1_lambda3"] and all(a[1] == a[2] for a in sens["specialty1_lambda3"])

a = rows(inputs[2]); b = rows(inputs[3])
am = {(r["queryId"],r["pseudonymousTutorId"]): int(r["label"]) for r in a}
bm = {(r["queryId"],r["pseudonymousTutorId"]): int(r["label"]) for r in b}
assert len(am) == len(bm) == 700 and am.keys() == bm.keys()
agreed = sum(am[k] == bm[k] for k in am)
def kappa(weighted=False):
    n = len(am); left = Counter(am.values()); right = Counter(bm.values())
    w = (lambda i,j: ((i-j)/2)**2) if weighted else (lambda i,j: int(i != j))
    obs = sum(w(am[k],bm[k]) for k in am)/n
    exp = sum(w(i,j)*left[i]*right[j]/n**2 for i in range(3) for j in range(3))
    return 1-obs/exp
kap, wkap = kappa(), kappa(True)
assert agreed == 667 and round(kap,4) == 0.9112 and round(wkap,4) == 0.9362

p5q = read(inputs[8]); p5snap = read(inputs[9]); p5labels = rows(inputs[10]); p5live = read(inputs[11]); p5bench = read(inputs[12])
assert len(p5q) == len(p5bench["cases"]) == len(p5live["cases"]) == 20
assert len(p5snap) == len(p5labels) == 108
assert Counter(int(r["finalLabel"]) for r in p5labels) == {0:30, 1:56, 2:22}
assert len({(r["queryId"],r["pseudonymousTutorId"]) for r in p5labels}) == 108
p5_truth = defaultdict(dict); note = {}
for x in p5labels:
    p5_truth[x["queryId"]][x["pseudonymousTutorId"]] = int(x["finalLabel"])
    note[(x["queryId"],x["pseudonymousTutorId"])] = x["evidenceNote"]
p5_snap = {(x["queryId"],x["pseudonymousTutorId"]): x for x in p5snap}
p5_live = {x["queryId"]: x for x in p5live["cases"]}
cases = []
for item in p5bench["cases"]:
    qid = item["queryId"]; truth = p5_truth[qid]
    assert all(not p5_snap[(qid,i)]["hardViolations"] for i in truth)
    b2, b4 = item["rankings"]["B2"], item["rankings"]["B4"]
    n2, _ = metric(b2, truth); n4, _ = metric(b4, truth)
    assert abs(n2 - next(x["ndcg5"] for x in p5bench["relevanceMetrics"]["B2"]["perQuery"] if x["queryId"] == qid)) < 1e-12
    assert abs(n4 - next(x["ndcg5"] for x in p5bench["relevanceMetrics"]["B4"]["perQuery"] if x["queryId"] == qid)) < 1e-12
    cases.append((qid,n4-n2,item))
counts = Counter("win" if d>1e-12 else "loss" if d< -1e-12 else "tie" for _,d,_ in cases)
assert counts == {"win":5,"tie":11,"loss":4}, counts
assert abs(avg(x[1] for x in cases) - (p5bench["relevanceMetrics"]["B4"]["ndcg5"]-
                                       p5bench["relevanceMetrics"]["B2"]["ndcg5"])) < 1e-12

out = ["# B2 so với B4 trên P5: phân tích từng truy vấn", "",
       "Dùng ranking và 108 nhãn đã khóa. Δ = NDCG@5(B4) − NDCG@5(B2). Thắng/hòa/thua = 5/11/4; không tái chạy API.", "",
       "| Query | Family | Δ NDCG@5 | Kết quả | Top-5 B2 (alias:nhãn) | Top-5 B4 (alias:nhãn) | BM25 Top-1 | RRF Top-1 |",
       "|---|---|---:|---|---|---|---|---|"]
for qid,d,item in cases:
    if abs(d)<1e-12: status="HÒA"
    else: status="THẮNG" if d>0 else "THUA"
    def top(name):
        return ", ".join(f"{i}:{p5_truth[qid][i]}" for i in item["rankings"][name][:5])
    out.append(f"| {qid} | {item['intentFamilyId']} | {d:+.6f} | {status} | {top('B2')} | {top('B4')} | {item['rankings']['BM25'][0]} | {item['rankings']['RRF'][0]} |")
out.extend(["", "## Bằng chứng cho các ca thay đổi", "", "Điểm B2 dưới đây tái dựng đúng công thức evaluator P5: `rawScore − semantic.normalizedSignal`; điểm B4 là `rawScore + rankBoost`. `specialty` là criterion trong response. Mô tả hồ sơ/nhãn là bằng chứng trực tiếp; giải thích nguyên nhân tăng/giảm là diễn giải hậu nghiệm.", ""])
for qid,d,item in cases:
    if abs(d)<1e-12: continue
    live = {r["tutorAlias"]:r for r in p5_live[qid]["match"]["results"]}
    moved = list(dict.fromkeys(item["rankings"]["B2"][:5]+item["rankings"]["B4"][:5]))
    out.append(f"### {qid}: {'B4 thắng' if d>0 else 'B4 thua'} (Δ={d:+.6f})")
    out.append(f"B2 Top-5: {', '.join(item['rankings']['B2'][:5])}. B4 Top-5: {', '.join(item['rankings']['B4'][:5])}. BM25: {', '.join(item['rankings']['BM25'][:5])}. RRF: {', '.join(item['rankings']['RRF'][:5])}.")
    out.append("| Alias | Nhãn | B2 score* | B4 score* | Specialty | Semantic signal | Rank boost | Bằng chứng và lý do nhãn |")
    out.append("|---|---:|---:|---:|---:|---:|---:|---|")
    for ident in moved:
        r=live[ident]; s=r["semantic"]; sp=next((c for c in r["criteria"] if c["criterion"]=="specialty"),None)
        ev=p5_snap[(qid,ident)]["publicEvidence"]
        desc="; ".join(c.get("description","") for c in ev.get("subjectCapabilities",[]))[:170].replace("|","/")
        rationale=note[(qid,ident)][:170].replace("|","/")
        out.append(f"| {ident} | {p5_truth[qid][ident]} | {float(r['rawScore'])-float(s['normalizedSignal']):.3f} | {float(r['rawScore'])+float(s['rankBoost']):.3f} | {sp['normalizedScore'] if sp else '—'} | {s['normalizedSignal']} | {s['rankBoost']} | Hồ sơ: {desc}; nhãn: {rationale} |")
    out.append("\n*Score tái dựng offline từ response, chưa phải score được trả trực tiếp cho từng baseline. Ảnh hưởng nhân quả của semantic với nhãn cần nghiên cứu bổ sung.*\n")
write("B2_B4_CASE_ANALYSIS.md", "\n".join(out))

after = {p:digest(p) for p in inputs}
assert before == after
manifest = {"schemaVersion":"reviewer-response-final-v1","status":"OFFLINE_RECONCILIATION",
  "sourceRevision":p5live["sourceRevision"],"productionLambda":3,"p4TuningQueries":75,
  "p4FinalLabelCount":len(p4labels),"p5FinalLabelCount":len(p5labels),
  "p4Agreement":agreed,"cohenKappa":kap,"quadraticWeightedKappa":wkap,
  "p5B4vsB2Counts":dict(counts),"inputSha256":after,
  "scriptSha256":digest("scripts/research/reviewer-final-evidence.py"),
  "outputSha256":{p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(OUT.iterdir())
                  if p.is_file() and p.name != "REPRODUCIBILITY_MANIFEST.json"},
  "checks":{"inputsUnchanged":before==after,"historicSensitivityRankCountsMatch":True,
     "productionConfigMatchesB4":True,"p5PerQueryNdcgMatch":True,"abKappaRecomputed":True,
     "noNetworkRequests":True}}
(OUT/"REPRODUCIBILITY_MANIFEST.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
print(json.dumps({"sensitivityConfigs":len(configs),"tuningQueries":75,"agreement":agreed,
  "kappa":round(kap,6),"weightedKappa":round(wkap,6),"p5Cases":dict(counts),
  "p5NdcgDelta":round(avg(x[1] for x in cases),8),"inputsUnchanged":before==after},ensure_ascii=False))
