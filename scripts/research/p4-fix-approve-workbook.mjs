import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FileBlob, SpreadsheetFile, Workbook } from '@oai/artifact-tool';

const root = new URL('../../', import.meta.url);
const workbookPath = fileURLToPath(new URL('docs/research/p4/fix/P4_AI_ASSISTED_ADJUDICATION_REVIEW.xlsx', root));
const csvText = readFileSync(new URL('docs/research/p4/fix/P4_AI_ADJUDICATION_PROPOSALS.csv', root), 'utf8');
const source = await Workbook.fromCSV(csvText, { sheetName: 'Proposals' });
const csvRows = source.worksheets.getItem('Proposals').getRange('A1:L34').values;
const headers = csvRows[0];
if (csvRows.length !== 34 || headers[0] !== 'queryId' || headers[1] !== 'pseudonymousTutorId'
    || headers[2] !== 'suggestedLabel') throw Error('AI proposals CSV structure differs');
const proposals = new Map();
for (const row of csvRows.slice(1)) {
  const key = `${row[0]}|${row[1]}`;
  if (proposals.has(key) || !['0', '1', '2'].includes(String(row[2])))
    throw Error(`Duplicate or invalid AI suggestion ${key}`);
  proposals.set(key, Number(row[2]));
}
if (proposals.size !== 33) throw Error(`Expected 33 unique proposals, got ${proposals.size}`);

const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(workbookPath));
const review = workbook.worksheets.getItem('Review');
const header = review.getRange('B8:Q8').values[0];
if (header[0] !== 'queryId' || header[1] !== 'tutorAlias' || header[8] !== 'aiSuggestedLabel'
    || header[12] !== 'finalLabel' || header[15] !== 'reviewedAt')
  throw Error('Review workbook structure differs');
const rows = review.getRange('B9:Q41').values;
if (rows.length !== 33) throw Error('Expected 33 workbook rows');
const seen = new Set();
for (const row of rows) {
  const key = `${row[0]}|${row[1]}`;
  if (seen.has(key) || !proposals.has(key) || Number(row[8]) !== proposals.get(key))
    throw Error(`Workbook/CSV mismatch ${key}`);
  if (row.slice(12, 16).some(value => value !== null && value !== ''))
    throw Error(`Approval cell already populated ${key}`);
  seen.add(key);
}
if (seen.size !== 33) throw Error('Workbook missing an AI proposal');

const recordedAt = new Date().toISOString();
const reviewerName = 'Nguyễn Tấn Thịnh';
const reviewerNote = 'Người duyệt xác nhận đã đọc và chấp thuận toàn bộ đề xuất AI ngày 05/12/2026';
review.getRange('Q9:Q41').setNumberFormat('@');
review.getRange('N9:Q41').values = rows.map(row => [proposals.get(`${row[0]}|${row[1]}`),
  reviewerName, reviewerNote, recordedAt]);
review.getRange('B5').values = [[`Đã ghi nhận phê duyệt của ${reviewerName} cho 33 đề xuất AI; thời điểm ghi nhận chung: ${recordedAt}.`]];
workbook.recalculate();
const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(workbookPath);
console.log(JSON.stringify({ status: 'SAVED', rows: 33, recordedAt, workbookPath }));
