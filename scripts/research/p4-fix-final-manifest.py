"""Record approval lineage and hashes without invoking any runtime service."""
import csv
import hashlib
import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FIX = ROOT / 'docs/research/p4/fix'


def sha(path):
    return hashlib.sha256((ROOT / path).read_bytes()).hexdigest()


def read_json(path):
    return json.loads((ROOT / path).read_text(encoding='utf-8'))


parent_path = 'docs/research/p4/fix/P4_FIX_REPRODUCIBILITY.json'
parent = read_json(parent_path)
baseline = read_json('docs/research/p4/fix/P4_FIX_BASELINE_HASHES.json')['hashes']
baseline_changes = [path for path, expected in baseline.items() if sha(path) != expected]
source_changes = [path for path, expected in parent['sourceFilesSha256'].items() if sha(path) != expected]
immutable_input_paths = [
    'docs/research/p4/fix/P4_AI_ADJUDICATION_PROPOSALS.csv',
    'docs/research/p4/fix/P4_AI_ADJUDICATION_PROPOSALS.json',
    'docs/research/p4/fix/P4_FIX_RUNTIME_CAPTURE.json',
    'docs/research/p4/fix/P4_FIX_BENCHMARK.json',
]
input_changes = [path for path in immutable_input_paths
                 if sha(path) != parent['dataFilesSha256'][path]]
workbook_path = 'docs/research/p4/fix/P4_AI_ASSISTED_ADJUDICATION_REVIEW.xlsx'
if sha(workbook_path) == parent['dataFilesSha256'][workbook_path]:
    raise ValueError('Workbook approval was not saved')
with (FIX / 'P4_FINAL_RELEVANCE_LABELS.csv').open(encoding='utf-8', newline='') as handle:
    labels = list(csv.DictReader(handle))
keys = [(row['queryId'], row['pseudonymousTutorId']) for row in labels]
provenance = Counter(row['labelProvenance'] for row in labels)
approved_times = {row['reviewedAt'] for row in labels
                  if row['labelProvenance'] == 'AI_ASSISTED_HUMAN_APPROVED'}
evaluation = read_json('docs/research/p4/fix/P4_FIX_FINAL_EVALUATION.json')
stats = read_json('docs/research/p4/fix/P4_FIX_FINAL_STATISTICS.json')
jar_path = 'backend/ai-service/target/ai-service-0.0.1-SNAPSHOT.jar'
runtime_reused = (sha(jar_path) == parent['aiJarSha256'] == evaluation['sourceRevision']
                  and sha('docs/research/p4/fix/P4_FIX_BENCHMARK.json') == evaluation['rankingSourceSha256']
                  and sha('docs/research/p2/kltn-v2/candidate-snapshot.json') == evaluation['candidateSnapshotSha256']
                  and sha('docs/research/p4/fix/P4_FINAL_RELEVANCE_LABELS.csv') == evaluation['finalLabelsSha256'])
checks = {
    'baselineP2P3P4Unchanged': not baseline_changes,
    'aiSourceUnchanged': not source_changes,
    'proposalsAndRuntimeRankingUnchanged': not input_changes,
    'runtimeRankingReused': runtime_reused,
    'finalLabels700Unique': len(labels) == 700 and len(set(keys)) == 700,
    'labelValuesValid': all(row['finalLabel'] in ('0', '1', '2') for row in labels),
    'provenanceCountsCorrect': provenance == {
        'AB_AGREEMENT_AI_ASSISTED_REVIEWED': 667,
        'AI_ASSISTED_HUMAN_APPROVED': 33,
    },
    'oneApprovalRecordingTime': len(approved_times) == 1,
    'evaluationAndStatisticsComplete': evaluation['status'] == stats['status']
      == 'AI_ASSISTED_HUMAN_APPROVED_FINAL_LABELS',
}
artifacts = [
    workbook_path,
    'docs/research/p4/fix/P4_ADJUDICATION_APPROVED.csv',
    'docs/research/p4/fix/P4_FINAL_RELEVANCE_LABELS.csv',
    'docs/research/p4/fix/P4_FIX_FINAL_EVALUATION.json',
    'docs/research/p4/fix/P4_FIX_FINAL_STATISTICS.json',
    'docs/research/p4/fix/P4_FIX_REPORT.md',
    'docs/research/p4/fix/P4_FIX_READINESS_FOR_P5.md',
    'docs/research/p4/fix/P4_FIX_BEFORE_AFTER.md',
    'scripts/research/p4-fix-approve-workbook.mjs',
    'scripts/research/p4-fix-finalize-adjudication.py',
    'scripts/research/p4-fix-final-evaluation.mjs',
    'scripts/research/p4-fix-final-statistics.py',
    'scripts/research/p4-fix-final-manifest.py',
]
output = {
    'schemaVersion': 'p4-fix-adjudication-final-manifest-v1',
    'status': 'PASS' if all(checks.values()) else 'FAIL',
    'confirmation': {'reviewerName': 'Nguyễn Tấn Thịnh',
                     'confirmationDate': '2026-12-05',
                     'confirmedStatement': 'Tôi đã đọc, kiểm tra và đồng ý toàn bộ 33 nhãn AI đề xuất.',
                     'recordedAt': next(iter(approved_times)) if len(approved_times) == 1 else None,
                     'timestampMeaning': 'One actual recording time shared by 33 approvals; not 33 inferred review times'},
    'labelProvenanceCounts': dict(provenance),
    'checks': checks,
    'baselineHashChanges': baseline_changes,
    'sourceHashChanges': source_changes,
    'immutableInputHashChanges': input_changes,
    'parentP4FixManifestSha256': sha(parent_path),
    'parentPendingWorkbookSha256': parent['dataFilesSha256'][workbook_path],
    'approvedWorkbookSha256': sha(workbook_path),
    'jarSha256': sha(jar_path),
    'artifactSha256': {path: sha(path) for path in artifacts},
    'limitations': ['A/B AI-assisted reviewed; complete independence unverified',
                    'Historical TEST was observed in P3/P4 and is not a blind holdout',
                    'B4 versus B2 family-clustered Holm test does not support superiority'],
}
(FIX / 'P4_FIX_ADJUDICATION_FINAL_MANIFEST.json').write_text(
    json.dumps(output, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(json.dumps({'status': output['status'], 'checks': checks,
                  'recordedAt': output['confirmation']['recordedAt']}, ensure_ascii=False))
if output['status'] != 'PASS':
    raise SystemExit(1)
