import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
const root = new URL('../../', import.meta.url);
const at = p => new URL(p, root);
const out = at('docs/research/p5/final/P5_HOLDOUT_QUERIES.json');
if (existsSync(out)) throw Error('P5 holdout queries already frozen; create a new version');
const p2 = JSON.parse(readFileSync(at('docs/research/p2/P2_QUERIES.json'), 'utf8'));
const byScope = new Map(p2.map(q => [`${q.subjectCode}|${q.levelCode}`, q]));
const specs = [
  ['MATHEMATICS','GRADE_12','Toán lớp 12',
    'Mình học online và muốn hiểu cách tính thể tích khối chóp khi đặt hệ trục tọa độ, không chỉ chép công thức có sẵn.',
    'Cần người kèm qua mạng giải thích vì sao đổi từ hình vẽ sang tọa độ Oxyz để tìm thể tích một khối đa diện.',
    ['thể tích khối chóp bằng tọa độ Oxyz'],['đổi hình vẽ sang hệ trục để tính thể tích khối đa diện']],
  ['LITERATURE','GRADE_12','Ngữ văn lớp 12',
    'Tôi học online, cần phân tích người kể chuyện thay đổi điểm nhìn như thế nào trong một truyện hiện đại.',
    'Muốn có gia sư trực tuyến chỉ ra tác dụng của giọng kể và vị trí người thuật chuyện, tránh học thuộc bài mẫu.',
    ['điểm nhìn người kể chuyện và giọng trần thuật'],['vị trí người thuật chuyện và tác dụng giọng kể']],
  ['ENGLISH','GRADE_12','Tiếng Anh lớp 12',
    'Em học online và muốn được sửa mạch ý trong email xin học bổng bằng tiếng Anh, nhất là các câu nối đoạn.',
    'Cần người dạy qua mạng đọc bản nháp thư ứng tuyển rồi góp ý cách liên kết lập luận, không chỉ chữa từng từ.',
    ['coherence và liên kết ý trong email tiếng Anh'],['mạch lập luận trong thư ứng tuyển tiếng Anh']],
  ['PHYSICS','GRADE_12','Vật lý lớp 12',
    'Tôi muốn học online cách đọc đồ thị vận tốc và gia tốc của vật dao động để hiểu lúc nào chúng đổi dấu.',
    'Cần gia sư qua mạng diễn giải quan hệ giữa li độ, vận tốc, gia tốc trên biểu đồ chuyển động tuần hoàn.',
    ['đồ thị vận tốc và gia tốc trong dao động'],['quan hệ li độ vận tốc gia tốc trên biểu đồ dao động']],
  ['CHEMISTRY','GRADE_12','Hóa học lớp 12',
    'Em cần học online điện phân dung dịch: xác định ion nào phản ứng trước ở điện cực và vì sao.',
    'Muốn gia sư trực tuyến giúp lập thứ tự phóng điện rồi kiểm tra cân bằng ion trong bài điện phân.',
    ['điện phân dung dịch và thứ tự phóng điện'],['cân bằng ion tại điện cực trong điện phân']],
  ['TOEIC','TOEIC_650','TOEIC mục tiêu 650',
    'Tôi ôn TOEIC online, hay chọn sai dạng từ ở Part 5 và muốn biết cách loại các phương án nhiễu.',
    'Cần người kèm qua mạng nhận diện bẫy từ loại trong câu điền khuyết TOEIC, không ưu tiên luyện nghe.',
    ['TOEIC Part 5 bẫy từ loại'],['dạng từ và phương án nhiễu trong câu điền khuyết TOEIC']],
  ['JAVA','BEGINNER','Java nhập môn',
    'Em học Java online, muốn đọc stack trace để tìm lỗi exception rồi viết test cho hàm vừa sửa.',
    'Cần gia sư qua mạng hướng dẫn lần theo thông báo lỗi chương trình và kiểm chứng cách sửa bằng unit test.',
    ['debug stack trace exception và unit test Java'],['lần theo lỗi runtime và viết kiểm thử phương thức Java']],
  ['PYTHON','INTERMEDIATE','Python trung cấp',
    'Tôi học Python online để tự viết pytest cho API và kiểm tra dữ liệu đọc từ file, không tập trung làm biểu đồ.',
    'Muốn người dạy qua mạng hướng dẫn tự động hóa kiểm thử endpoint và xử lý tệp đầu vào bằng Python.',
    ['pytest kiểm thử API và xử lý file Python'],['automation kiểm thử endpoint và đọc tệp Python']],
  ['SPRING_BOOT','PROJECT_MENTORING','Spring Boot dự án',
    'Mình làm dự án Spring Boot online, cần phát hiện truy vấn JPA N+1 và viết integration test để tránh tái phát.',
    'Cần mentor qua mạng kiểm tra số câu SQL do ORM tạo ra rồi dựng bài test tích hợp cho service.',
    ['JPA N+1 và integration test Spring Boot'],['đo truy vấn ORM và kiểm thử tích hợp service Spring Boot']],
  ['DATABASE_SYSTEMS','YEAR_3','Cơ sở dữ liệu năm 3',
    'Em học online về transaction isolation, muốn biết vì sao hai giao dịch cùng cập nhật lại gây deadlock.',
    'Cần gia sư qua mạng mô phỏng khóa dữ liệu khi nhiều giao dịch chạy đồng thời và cách tránh bế tắc.',
    ['transaction isolation và deadlock'],['khóa dữ liệu giao dịch đồng thời và tránh bế tắc']]
];
const queries = [];
for (let i=0;i<specs.length;i++) {
  const [subjectCode,levelCode,scopeLabel,textA,textB,topicsA,topicsB] = specs[i];
  const scope = byScope.get(`${subjectCode}|${levelCode}`);
  if (!scope) throw Error(`Missing catalog scope ${subjectCode}/${levelCode}`);
  for (let variant=0;variant<2;variant++) {
    const hardBudget = variant === 1;
    queries.push({ queryId:`P5H-Q${String(i+1).padStart(2,'0')}-${variant+1}`,
      intentFamilyId:`P5H-F${String(i+1).padStart(2,'0')}`, split:'NEW_HOLDOUT_PENDING_LABELS',
      text:(variant ? textB : textA) + (hardBudget ? ' Ngân sách tối đa 350000 đồng mỗi buổi.' : ''),
      scopeLabel, subjectCode, levelCode, subjectId:scope.subjectId, levelId:scope.levelId,
      teachingMode:'ONLINE', learningGoal:null, weakTopics:variant ? topicsB : topicsA,
      tutorPreferences:[], preferredSchedules:[], scheduleConstraintMode:'SOFT',
      budgetMin:null, budgetMax:hardBudget ? 350000 : null,
      budgetConstraintMode:hardBudget ? 'HARD' : 'SOFT',
      authoredQueryProvenance:'AGENT_AUTHORED_SYNTHETIC_RESEARCH_QUERY',
      labelStatus:'PENDING_HUMAN_REVIEW' });
  }
}
if (queries.length !== 20 || new Set(queries.map(q=>q.queryId)).size !== 20) throw Error('Query coverage');
const normalized = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const old = new Set(p2.map(q => normalized(q.text)));
if (queries.some(q => old.has(normalized(q.text)))) throw Error('Exact normalized text overlap with P2');
mkdirSync(at('docs/research/p5/final/'),{recursive:true});
writeFileSync(out,JSON.stringify(queries,null,2)+'\n');
console.log(JSON.stringify({queries:queries.length,families:specs.length,sha256:createHash('sha256').update(readFileSync(out)).digest('hex')}));
