import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { SpreadsheetFile, Workbook } from '@oai/artifact-tool';

const root = new URL('../../', import.meta.url);
const readJson = async (path) => JSON.parse(await fs.readFile(new URL(path, root), 'utf8'));
const proposals = (await readJson('docs/research/p4/fix/P4_AI_ADJUDICATION_PROPOSALS.json')).proposals;
const queries = new Map((await readJson('docs/research/p2/P2_QUERIES.json')).map(row => [row.queryId, row]));
const snapshots = new Map((await readJson('docs/research/p2/kltn-v2/candidate-snapshot.json'))
  .map(row => [`${row.queryId}|${row.pseudonymousTutorId}`, row]));
const disagreementCsv = await fs.readFile(new URL('docs/research/p4/P4_DISAGREEMENTS_NEED_ADJUDICATION.csv', root), 'utf8');
const disagreements = new Map(disagreementCsv.trim().split(/\r?\n/).slice(1).map(line => {
  const [queryId, pseudonymousTutorId, labelA, labelB] = line.split(',');
  return [`${queryId}|${pseudonymousTutorId}`, { labelA: Number(labelA), labelB: Number(labelB) }];
}));
if (proposals.length !== 33 || disagreements.size !== 33) throw Error('Expected exactly 33 disagreements and proposals');

const workbook = Workbook.create();
const sheet = workbook.worksheets.add('Review');
sheet.showGridLines = false;
sheet.getRange('A:A').format.columnWidth = 2.83203125;
sheet.getRange('B2').values = [['Đối chiếu 33 bất đồng nhãn P4']];
sheet.getRange('B3').values = [['Review']];
sheet.getRange('B5').values = [['Đề xuất do Gemini hỗ trợ. Người duyệt kiểm tra bằng chứng rồi tự ghi finalLabel (0, 1 hoặc 2), tên, ghi chú và thời gian.']];
sheet.getRange('B6').values = [['A: Nguyễn Tấn Thịnh; B: Huỳnh Ngọc Quốc Thái. Hai bộ reviewed có sử dụng AI và được báo cáo là đã xem, chấp nhận. Nhãn cuối chưa được phân xử.']];
sheet.getRange('B2:Q2').format.borders = { bottom: { style: 'thin', color: '#B9C9D4' } };
sheet.getRange('B2').format.font = { name: 'Helvetica Neue', size: 14, bold: true, color: '#233B50' };
sheet.getRange('B3:Q6').format.font = { name: 'Helvetica Neue', size: 10, color: '#233B50' };
const headers = ['queryId','tutorAlias','queryText','bio','subjectEvidence','hardViolations',
  'labelA','labelB','aiSuggestedLabel','aiRationale','aiEvidence','uncertainty',
  'finalLabel','reviewerName','reviewerNote','reviewedAt'];
sheet.getRange('B8:Q8').values = [headers];
const rows = proposals.map(proposal => {
  const key = `${proposal.queryId}|${proposal.pseudonymousTutorId}`;
  const query = queries.get(proposal.queryId);
  const snapshot = snapshots.get(key);
  const dispute = disagreements.get(key);
  if (!query || !snapshot || !dispute) throw Error(`Missing source ${key}`);
  const capabilities = snapshot.publicEvidence.subjectCapabilities ?? [];
  const relevant = capabilities.filter(item => item.subjectId === query.subjectId);
  return [proposal.queryId, proposal.pseudonymousTutorId, query.text,
    snapshot.publicEvidence.bio ?? '', relevant.map(item => item.description).join(' | '),
    (snapshot.hardViolations ?? []).join(' | '), dispute.labelA, dispute.labelB,
    proposal.suggestedLabel, proposal.suggestedRationale, proposal.supportingEvidence,
    proposal.uncertainty, null, null, null, null];
});
sheet.getRange('B9:Q41').values = rows;
sheet.getRange('B8:Q41').format.font = { name: 'Helvetica Neue', size: 10, color: '#263238' };
sheet.getRange('B8:Q8').format = { fill: '#233B50', font: { name: 'Helvetica Neue', size: 10, bold: true, color: '#FFFFFF' } };
sheet.getRange('B8:Q8').format.rowHeight = 30;
sheet.getRange('B8:Q8').format.horizontalAlignment = 'center';
sheet.getRange('B9:Q41').format.wrapText = true;
sheet.getRange('B9:Q41').format.rowHeight = 72;
for (const [column,width] of Object.entries({B:16,C:18,D:54,E:48,F:52,G:24,H:10,I:10,J:15,K:60,L:45,M:14,N:14,O:22,P:45,Q:22})) {
  sheet.getRange(`${column}:${column}`).format.columnWidth = width;
}
sheet.getRange('N9:Q41').format.fill = '#FFF3D2';
sheet.getRange('N9:N41').dataValidation = { rule: { type: 'list', values: ['0','1','2'] } };
sheet.getRange('M9:M41').conditionalFormats.add('containsText', {
  text: 'HIGH', format: { fill: '#FCE8E6', font: { color: '#B42318', bold: true } },
});
sheet.getRange('M9:M41').conditionalFormats.add('containsText', {
  text: 'MEDIUM', format: { fill: '#FFF1C1', font: { color: '#8A5700' } },
});
sheet.tables.add('B8:Q41', true, 'AdjudicationReview');
sheet.freezePanes.freezeRows(8);
workbook.recalculate();
const check = await workbook.inspect({ kind: 'table', sheetId: 'Review', range: 'B8:Q10',
  tableMaxRows: 3, tableMaxCols: 16, maxChars: 2500 });
console.log(check.ndjson);
const outputPath = new URL('docs/research/p4/fix/P4_AI_ASSISTED_ADJUDICATION_REVIEW.xlsx', root);
const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(fileURLToPath(outputPath));
console.log(`Saved ${fileURLToPath(outputPath)}`);
