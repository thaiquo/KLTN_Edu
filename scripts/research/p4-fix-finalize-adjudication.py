"""Validate P4-FIX human approval and produce versioned 700-pair final labels.

Run --preflight before editing the workbook; --finalize after the workbook edit.
Never calls Gemini, Match, PostgreSQL, or Qdrant.
"""
import argparse
import csv
import hashlib
import json
from collections import Counter
from datetime import datetime
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[2]
P2 = ROOT / 'docs/research/p2/kltn-v2'
P4 = ROOT / 'docs/research/p4'
FIX = P4 / 'fix'
KEY = ('queryId', 'pseudonymousTutorId')
REVIEWER = 'Nguyễn Tấn Thịnh'
REVIEW_NOTE = 'Người duyệt xác nhận đã đọc và chấp thuận toàn bộ đề xuất AI ngày 05/12/2026'


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def rows(path):
    with path.open(encoding='utf-8-sig', newline='') as handle:
        return list(csv.DictReader(handle))


def indexed(items, description):
    result = {}
    for row in items:
        key = tuple(row[name] for name in KEY)
        if key in result:
            raise ValueError(f'{description}: duplicate {key}')
        result[key] = row
    return result


def label(value, description):
    if str(value) not in ('0', '1', '2'):
        raise ValueError(f'{description}: invalid label {value!r}')
    return int(value)


def workbook_rows(path):
    book = openpyxl.load_workbook(path, read_only=True, data_only=False)
    if book.sheetnames != ['Review']:
        raise ValueError(f'Workbook tabs changed: {book.sheetnames}')
    sheet = book['Review']
    headers = [sheet.cell(8, col).value for col in range(2, 18)]
    required = ['queryId', 'tutorAlias', 'labelA', 'labelB', 'aiSuggestedLabel',
                'finalLabel', 'reviewerName', 'reviewerNote', 'reviewedAt']
    if any(name not in headers for name in required):
        raise ValueError('Workbook header missing')
    result = []
    for row_number in range(9, 42):
        values = [sheet.cell(row_number, col).value for col in range(2, 18)]
        row = dict(zip(headers, values))
        row['pseudonymousTutorId'] = row['tutorAlias']
        result.append(row)
    if sheet.cell(42, 2).value is not None:
        raise ValueError('Workbook contains unexpected review rows')
    book.close()
    return result


def validate(finalize):
    baseline = json.loads((FIX / 'P4_FIX_BASELINE_HASHES.json').read_text(encoding='utf-8'))['hashes']
    changes = [path for path, expected in baseline.items() if digest(ROOT / path) != expected]
    if changes:
        raise ValueError(f'Historical baseline changed: {changes}')
    manifest = json.loads((P2 / 'manifest.json').read_text(encoding='utf-8'))
    snapshot_path = P2 / 'candidate-snapshot.json'
    snapshot_sha = digest(snapshot_path)
    if snapshot_sha != manifest['files']['candidate-snapshot.json']:
        raise ValueError('Candidate snapshot file hash mismatch')
    snapshot = json.loads(snapshot_path.read_text(encoding='utf-8'))
    snapshot_by_key = indexed(snapshot, 'candidate snapshot')
    a = indexed(rows(P2 / 'annotation-a-reviewed.csv'), 'reviewed A')
    b = indexed(rows(P2 / 'annotation-b-reviewed.csv'), 'reviewed B')
    proposals = indexed(rows(FIX / 'P4_AI_ADJUDICATION_PROPOSALS.csv'), 'AI proposals')
    disputes = indexed(rows(P4 / 'P4_DISAGREEMENTS_NEED_ADJUDICATION.csv'), 'P4 disagreements')
    review = indexed(workbook_rows(FIX / 'P4_AI_ASSISTED_ADJUDICATION_REVIEW.xlsx'), 'review workbook')
    keys = set(snapshot_by_key)
    if len(keys) != 700 or set(a) != keys or set(b) != keys:
        raise ValueError('Snapshot or reviewed A/B coverage is not exactly 700')
    if len(proposals) != 33 or set(proposals) != set(disputes) or set(review) != set(disputes):
        raise ValueError('Proposals, disputes and workbook must have same 33 unique pairs')
    for key in keys:
        for side, source in [('A', a), ('B', b)]:
            label(source[key]['label'], f'{side} {key}')
            if source[key]['candidateSnapshotSha256'] != manifest['candidateSnapshotSha256']:
                raise ValueError(f'{side} snapshot annotation hash mismatch {key}')
    actual_disputes = {key for key in keys if a[key]['label'] != b[key]['label']}
    if actual_disputes != set(disputes) or len(actual_disputes) != 33:
        raise ValueError('A/B disagreement set differs from 33 historical disputes')
    reviewed_at_values = set()
    for key, proposal in proposals.items():
        suggested = label(proposal['suggestedLabel'], f'AI proposal {key}')
        work = review[key]
        if tuple(work[name] for name in ('queryId', 'tutorAlias')) != key:
            raise ValueError(f'Workbook key mismatch {key}')
        if int(work['aiSuggestedLabel']) != suggested:
            raise ValueError(f'Workbook AI suggestion mismatch {key}')
        if int(work['labelA']) != label(a[key]['label'], f'A {key}') or int(work['labelB']) != label(b[key]['label'], f'B {key}'):
            raise ValueError(f'Workbook A/B mismatch {key}')
        if finalize:
            if label(work['finalLabel'], f'final {key}') != suggested:
                raise ValueError(f'Final label differs from approved AI suggestion {key}')
            if work['reviewerName'] != REVIEWER or work['reviewerNote'] != REVIEW_NOTE:
                raise ValueError(f'Reviewer provenance differs {key}')
            timestamp = work['reviewedAt']
            if not isinstance(timestamp, str):
                raise ValueError(f'Missing recorded timestamp {key}')
            datetime.fromisoformat(timestamp.replace('Z', '+00:00'))
            reviewed_at_values.add(timestamp)
        elif any(work[name] is not None for name in ('finalLabel', 'reviewerName', 'reviewerNote', 'reviewedAt')):
            raise ValueError(f'Preflight expected blank approval cells {key}')
    if finalize and len(reviewed_at_values) != 1:
        raise ValueError('All 33 rows must share one actual recording timestamp')
    return {'snapshotSha256': snapshot_sha, 'snapshotAnnotationSha256': manifest['candidateSnapshotSha256'],
            'a': a, 'b': b, 'proposals': proposals, 'review': review, 'snapshot': snapshot,
            'recordedAt': next(iter(reviewed_at_values)) if finalize else None}


def write_csv(path, header, items):
    with path.open('w', encoding='utf-8', newline='') as handle:
        writer = csv.DictWriter(handle, fieldnames=header, lineterminator='\n')
        writer.writeheader()
        writer.writerows(items)


def finalize(validated):
    adjudication = []
    final_labels = []
    counts = Counter()
    for snap in validated['snapshot']:
        key = (snap['queryId'], snap['pseudonymousTutorId'])
        a = validated['a'][key]
        b = validated['b'][key]
        proposal = validated['proposals'].get(key)
        if proposal:
            final = label(validated['review'][key]['finalLabel'], f'final {key}')
            provenance = 'AI_ASSISTED_HUMAN_APPROVED'
            reviewer = REVIEWER
            note = REVIEW_NOTE
            recorded = validated['recordedAt']
            rationale = proposal['suggestedRationale']
            model = proposal['modelVersion']
            prompt = proposal['promptSha256']
            counts['approvedDisagreements'] += 1
        else:
            final = label(a['label'], f'agreement {key}')
            if final != label(b['label'], f'agreement B {key}'):
                raise ValueError(f'Unresolved disagreement {key}')
            provenance = 'AB_AGREEMENT_AI_ASSISTED_REVIEWED'
            reviewer = note = recorded = rationale = model = prompt = ''
            counts['agreements'] += 1
        row = {'queryId': key[0], 'pseudonymousTutorId': key[1], 'labelA': a['label'],
               'labelB': b['label'], 'finalLabel': final, 'labelProvenance': provenance,
               'reviewerName': reviewer, 'reviewerNote': note, 'reviewedAt': recorded,
               'rationale': rationale, 'aiModel': model, 'aiPromptSha256': prompt,
               'candidateSnapshotSha256': validated['snapshotSha256']}
        adjudication.append(row)
        final_labels.append(row.copy())
        counts[f'label{final}'] += 1
    if len(adjudication) != 700 or counts['agreements'] != 667 or counts['approvedDisagreements'] != 33:
        raise ValueError('Final labels coverage/count mismatch')
    header = list(adjudication[0])
    write_csv(FIX / 'P4_ADJUDICATION_APPROVED.csv', header, adjudication)
    write_csv(FIX / 'P4_FINAL_RELEVANCE_LABELS.csv', header, final_labels)
    # Independently reopen both saved files and compare every key/label to snapshot.
    for name in ('P4_ADJUDICATION_APPROVED.csv', 'P4_FINAL_RELEVANCE_LABELS.csv'):
        saved = indexed(rows(FIX / name), name)
        if len(saved) != 700 or set(saved) != {(s['queryId'], s['pseudonymousTutorId']) for s in validated['snapshot']}:
            raise ValueError(f'Saved {name} coverage mismatch')
        if any(saved[(r['queryId'], r['pseudonymousTutorId'])]['finalLabel'] != str(r['finalLabel']) for r in adjudication):
            raise ValueError(f'Saved {name} label mismatch')
    print(json.dumps({'status': 'PASS', 'recordedAt': validated['recordedAt'],
                      'counts': dict(counts), 'snapshotSha256': validated['snapshotSha256']}, ensure_ascii=False))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--preflight', action='store_true')
    parser.add_argument('--finalize', action='store_true')
    args = parser.parse_args()
    if args.preflight == args.finalize:
        parser.error('Choose exactly one of --preflight or --finalize')
    state = validate(args.finalize)
    if args.preflight:
        print(json.dumps({'status': 'PASS', 'pairs': 700, 'agreements': 667,
                          'disagreements': len(state['proposals']), 'workbookRows': len(state['review'])}, ensure_ascii=False))
    else:
        finalize(state)
