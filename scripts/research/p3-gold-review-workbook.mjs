import fs from 'node:fs/promises';
import {Workbook, SpreadsheetFile} from '@oai/artifact-tool';

const payload=JSON.parse(await fs.readFile('p3-gold-review-workbook-data.json','utf8'));
const wb=Workbook.create();
const summary=wb.worksheets.add('START HERE');
const review=wb.worksheets.add('Gold Review');
const flagged=wb.worksheets.add('Cases to Review');

summary.getRange('B2').values=[['P3 GOLD – CHỜ NGƯỜI DUYỆT']];
summary.getRange('B3').values=[['START HERE']];
summary.getRange('B5:C13').values=[
  ['Xác nhận chung','Nguyễn Tấn Thịnh đã xem, đồng ý hướng xây dựng Gold và góp ý rà soát các điểm chưa rõ.'],
  ['Tình trạng chốt','75 dòng chưa thấy vấn đề trong audit; 25 dòng cần xem xét. Chưa có Gold FINAL hoặc accuracy human-validated.'],
  ['Nguồn','Gold quy tắc P3, query P2, Analyze/Ground P3-FIX đã lưu.'],
  ['Cần làm','Đọc 100 dòng ở Gold Review; xem 25 ca tại Cases to Review.'],
  ['Giữ nguyên','Không sửa câu query gốc, Gold nháp, Analyze/Ground hay P4/P5.'],
  ['Chấp nhận nguyên trạng','Điền Q=APPROVE_AS_IS; R=tên người duyệt; S=thời điểm thực tế.'],
  ['Chấp nhận chỉnh sửa','Điền P=JSON chỉ gồm trường Gold cần sửa, Q=APPROVE_CORRECTION; R/S như trên.'],
  ['Chưa quyết định','Giữ P/Q/R/S trống; trạng thái vẫn PENDING.'],
  ['Điều kiện chốt','Góp ý chung đã ghi nhận; chốt các ca chưa rõ và ghi quyết định trong workbook trước Gold FINAL.'],
];
summary.getRange('B2:C13').format.font={name:'Arial',size:10};
summary.getRange('B2:C2').format={fill:'#173A53',font:{name:'Arial',size:14,bold:true,color:'#FFFFFF'}};
summary.getRange('B5:B13').format={fill:'#E5EFF5',font:{name:'Arial',size:10,bold:true,color:'#173A53'}};
summary.getRange('A:A').format.columnWidth=2;
summary.getRange('B:B').format.columnWidth=23;
summary.getRange('C:C').format.columnWidth=110;

review.getRange('B2').values=[['P3 – đã có xác nhận chung; 25 ca cần quyết định cụ thể']];
review.getRange('B3').values=[['Gold Review']];
review.getRange('B4:T4').values=[[...payload.headers,'Status']];
review.getRange('B5:T104').values=payload.rows.map(r=>[...r,payload.statusByQuery[r[0]]]);
review.getRange('T5').formulas=[[
  '=IF(AND(Q5="APPROVE_AS_IS",P5="",R5<>"",S5<>""),"APPROVED_AS_IS",IF(AND(Q5="APPROVE_CORRECTION",P5<>"",R5<>"",S5<>""),"APPROVED_CORRECTION",IF(COUNTA(P5:S5)=0,"PENDING","INCOMPLETE_REVIEW")))'
]];
review.getRange('T5:T104').fillDown();
review.getRange('B2:T104').format.font={name:'Arial',size:10};
review.getRange('B2:T2').format={fill:'#173A53',font:{name:'Arial',size:14,bold:true,color:'#FFFFFF'}};
review.getRange('B4:T4').format={fill:'#DDEBF2',font:{name:'Arial',size:10,bold:true,color:'#173A53'}};
review.getRange('P5:S104').format.fill='#FFF3CD';
review.getRange('T5:T104').format.fill='#FCE8E6';
review.getRange('A:A').format.columnWidth=2;
review.getRange('B:C').format.columnWidth=16;
review.getRange('D:D').format.columnWidth=65;
review.getRange('E:G').format.columnWidth=19;
review.getRange('H:J').format.columnWidth=40;
review.getRange('K:L').format.columnWidth=22;
review.getRange('M:M').format.columnWidth=70;
review.getRange('N:O').format.columnWidth=19;
review.getRange('P:Q').format.columnWidth=50;
review.getRange('R:T').format.columnWidth=25;
review.freezePanes.freezeRows(4);

const keys=['queryId','intentFamilyId','issueTypes','queryText','currentGold','analyzeObserved',
  'proposedReview','reason','status'];
flagged.getRange('B2').values=[['25 CA CẦN XEM XÉT – ĐỀ XUẤT, CHƯA PHẢI QUYẾT ĐỊNH']];
flagged.getRange('B3').values=[['Cases to Review']];
flagged.getRange('B4:J4').values=[['Query ID','Family','Vấn đề','Câu gốc','Gold hiện tại',
  'Analyze đã lưu','Phương án đề xuất','Lý do','Status tại lúc xuất']];
flagged.getRange('B5:J29').values=payload.proposals.map(p=>keys.map(k=>p[k]));
flagged.getRange('B2:J29').format.font={name:'Arial',size:10};
flagged.getRange('B2:J2').format={fill:'#173A53',font:{name:'Arial',size:14,bold:true,color:'#FFFFFF'}};
flagged.getRange('B4:J4').format={fill:'#DDEBF2',font:{name:'Arial',size:10,bold:true,color:'#173A53'}};
flagged.getRange('A:A').format.columnWidth=2;
flagged.getRange('B:D').format.columnWidth=21;
flagged.getRange('E:E').format.columnWidth=66;
flagged.getRange('F:G').format.columnWidth=55;
flagged.getRange('H:I').format.columnWidth=78;
flagged.getRange('J:J').format.columnWidth=20;
flagged.freezePanes.freezeRows(4);

wb.recalculate();
const path='../../../docs/research/p3/gold-review-finalization/P3_GOLD_REVIEW_PENDING.xlsx';
const output=await SpreadsheetFile.exportXlsx(wb);
await output.save(path);
console.log(JSON.stringify({path,reviewRows:payload.rows.length,flaggedRows:payload.proposals.length}));
