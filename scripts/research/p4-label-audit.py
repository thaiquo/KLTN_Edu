"""Read-only P4 annotation validation; never infers adjudicated labels."""
import csv
import hashlib
import json
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / 'docs/research/p2/kltn-v2'
OUT = ROOT / 'docs/research/p4'
OUT.mkdir(parents=True, exist_ok=True)


def read_csv(name):
    with (DATA / name).open(encoding='utf-8-sig', newline='') as stream:
        return list(csv.DictReader(stream))


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def key(row):
    return row['queryId'], row['pseudonymousTutorId']


def kappa(left, right, quadratic=False):
    n = len(left)
    cm = [[0] * 3 for _ in range(3)]
    for a, b in zip(left, right):
        cm[a][b] += 1
    ac = [sum(row) for row in cm]
    bc = [sum(cm[i][j] for i in range(3)) for j in range(3)]
    weight = lambda i, j: ((i-j)/2)**2 if quadratic else int(i != j)
    observed = sum(weight(i, j) * cm[i][j] for i in range(3) for j in range(3)) / n
    expected = sum(weight(i, j) * ac[i] * bc[j] for i in range(3) for j in range(3)) / (n*n)
    return (1 - observed/expected if expected else (1 if observed == 0 else None)), cm


snapshot = json.loads((DATA / 'candidate-snapshot.json').read_text(encoding='utf-8'))
queries = json.loads((ROOT / 'docs/research/p2/P2_QUERIES.json').read_text(encoding='utf-8'))
manifest = json.loads((DATA / 'manifest.json').read_text(encoding='utf-8'))
expected = {key(row): row for row in snapshot}
query_by_id = {row['queryId']: row for row in queries}
errors = []
for name, declared in manifest['files'].items():
    if sha(DATA / name) != declared:
        errors.append(f'manifest hash mismatch: {name}')
if sha(ROOT / 'docs/research/p2/P2_QUERIES.json') != manifest['queryFileSha256']:
    errors.append('query file hash mismatch')

reviewed = {}
for side in ('a', 'b'):
    name = f'annotation-{side}-reviewed.csv'
    rows = read_csv(name)
    base = {key(row): row for row in read_csv(f'annotation-{side}.csv')}
    keys = [key(row) for row in rows]
    if len(rows) != 700 or len(set(keys)) != 700 or set(keys) != set(expected):
        errors.append(f'{side}: 700-pair coverage/uniqueness failed')
    for row in rows:
        pair = key(row)
        if row['label'] not in {'0', '1', '2'}:
            errors.append(f'{side}: invalid label {pair}')
        if not row['evidenceNote'].strip():
            errors.append(f'{side}: blank evidence note {pair}')
        if row['candidateSnapshotSha256'] != manifest['candidateSnapshotSha256']:
            errors.append(f'{side}: snapshot hash mismatch {pair}')
        if pair in base and any(row[field] != base[pair][field]
                                for field in base[pair] if field not in {'label', 'evidenceNote'}):
            errors.append(f'{side}: evidence differs from frozen template {pair}')
        if pair in expected and expected[pair]['hardViolations'] and row['label'] != '0':
            errors.append(f'{side}: HARD violation labeled nonzero {pair}')
    reviewed[side] = {key(row): row for row in rows}

adjudication = read_csv('adjudication.csv')
adjudication_by_key = {key(row): row for row in adjudication}
if len(adjudication) != 700 or len(adjudication_by_key) != 700 or set(adjudication_by_key) != set(expected):
    errors.append('adjudication pair coverage/uniqueness failed')

pairs = sorted(expected)
left = [int(reviewed['a'][pair]['label']) for pair in pairs]
right = [int(reviewed['b'][pair]['label']) for pair in pairs]
ordinary, confusion = kappa(left, right)
weighted, _ = kappa(left, right, quadratic=True)
disagreements = [pair for pair in pairs if reviewed['a'][pair]['label'] != reviewed['b'][pair]['label']]
missing = [pair for pair in disagreements if not (
    adjudication_by_key[pair]['finalLabel'] in {'0', '1', '2'}
    and adjudication_by_key[pair]['adjudicator'].strip()
    and adjudication_by_key[pair]['rationale'].strip()
    and adjudication_by_key[pair]['labelA'] == reviewed['a'][pair]['label']
    and adjudication_by_key[pair]['labelB'] == reviewed['b'][pair]['label'])]

def grouped(field):
    groups = defaultdict(list)
    for pair in pairs:
        groups[query_by_id[pair[0]][field]].append(pair)
    return {name: {'pairs': len(items), 'agreement': sum(reviewed['a'][p]['label'] == reviewed['b'][p]['label'] for p in items) / len(items),
                   'disagreements': sum(reviewed['a'][p]['label'] != reviewed['b'][p]['label'] for p in items)}
            for name, items in sorted(groups.items())}

with (OUT / 'P4_DISAGREEMENTS_NEED_ADJUDICATION.csv').open('w', encoding='utf-8', newline='') as stream:
    writer = csv.writer(stream)
    writer.writerow(['queryId', 'pseudonymousTutorId', 'labelA', 'labelB', 'finalLabel', 'adjudicator', 'rationale'])
    for pair in missing:
        writer.writerow([*pair, reviewed['a'][pair]['label'], reviewed['b'][pair]['label'], '', '', ''])

report = {
    'schemaVersion': 'p4-label-audit-v1',
    'status': 'LABEL_GATE_BLOCKED' if missing or errors else 'LABELS_STRUCTURALLY_READY_PROVENANCE_PENDING',
    'provenance': 'USER_REPORTED_AI_ASSISTED_HUMAN_REVIEW; independent annotation and signed handoffs not evidenced in files',
    'humanIndependentVerified': False,
    'reviewedFiles': {side: {'rows': len(reviewed[side]), 'sha256': sha(DATA / f'annotation-{side}-reviewed.csv'),
                              'labelDistribution': dict(Counter(row['label'] for row in reviewed[side].values()))}
                      for side in ('a', 'b')},
    'snapshotRows': len(snapshot), 'queryCount': len(queries), 'manifestSha256': sha(DATA / 'manifest.json'),
    'agreementPairs': len(pairs) - len(disagreements), 'agreementPercent': 100*(len(pairs)-len(disagreements))/len(pairs),
    'cohenKappaDescriptive': ordinary, 'quadraticWeightedKappaDescriptive': weighted,
    'confusionMatrixRowsAColumnsB': confusion, 'byIntentFamily': grouped('intentFamilyId'), 'bySplit': grouped('split'),
    'disagreements': len(disagreements), 'missingAdjudications': len(missing),
    'adjudicationCompletedRows': sum(bool(row['finalLabel'].strip()) for row in adjudication),
    'evidenceNotesSemanticallyVerified': False, 'validationErrors': errors,
}
(OUT / 'P4_ANNOTATION_AUDIT.json').write_text(json.dumps(report, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
print(json.dumps({k: report[k] for k in ('status','agreementPairs','agreementPercent','cohenKappaDescriptive',
                                        'quadraticWeightedKappaDescriptive','disagreements','missingAdjudications','validationErrors')}, ensure_ascii=False))
