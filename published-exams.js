// Merge the published exam release once, keeping subsequent edits on this browser.
function mergePublishedExams(saved, published) {
 const release = published.exams.find(e => e.publishedRevision);
 if (!release || saved.exams.some(e => e.publishedRevision === release.publishedRevision)) return null;
 const next = deep(saved);
 normalizeOrders(next);
 const localIds = new Map();
 for (const person of published.students) {
  const byId = next.students.find(s => s.id === person.id);
  const matching = next.students.filter(s => s.name === person.name);
  let target = byId?.name === person.name ? byId : null;
  if (!target && matching.length === 1) target = matching[0];
  if (!target) {
   if (byId || matching.length) throw Error('名册中有同名或编号冲突的学生：' + person.name);
   target = deep(person);
   next.students.push(target);
  }
  localIds.set(person.id, target.id);
 }
 for (const source of published.exams) {
  const names = [source.name, source.previousName].filter(Boolean);
  let exam = next.exams.find(e => e.id === source.id);
  if (!exam) {
   const matches = next.exams.filter(e => e.date === source.date && names.includes(e.name));
   if (matches.length > 1) throw Error('有多场同名同日考试：' + source.name);
   exam = matches[0];
  }
  if (!exam) {
   exam = {...source};
   delete exam.items;
   const after = next.exams.findIndex(e => e.date > source.date);
   next.exams.splice(after === -1 ? next.exams.length : after, 0, exam);
  } else if (exam.name === source.previousName) {
   exam.name = source.name;
  }
  if (exam.grading === undefined && source.grading) exam.grading = source.grading;
  if (exam.kind !== source.kind || subj(source).some(s => exam.max[s] !== source.max[s])) {
   throw Error('本机考试满分或类型与发布记录不一致：' + exam.name);
  }
  const rows = next.scores[exam.id] ||= {};
  for (const [id, scores] of Object.entries(published.scores[source.id] || {})) {
   const row = rows[localIds.get(id)] ||= {};
   for (const [subject, value] of Object.entries(scores)) {
    // A saved zero is a real score. Older history may also contain explicit absences.
    if (!(subject in row) || (source === release && row[subject] === null)) row[subject] = value;
   }
  }
  if (source.items) {
   exam.items ||= {};
   for (const [subject, detail] of Object.entries(source.items)) {
    const scores = {};
    for (const [id, values] of Object.entries(detail.scores)) {
     const sid = localIds.get(id);
     if (rows[sid]?.[subject] === published.scores[source.id][id][subject]) scores[sid] = values;
    }
    exam.items[subject] = {questions:detail.questions, scores};
   }
  }
  if (source.publishedRevision) exam.publishedRevision = source.publishedRevision;
 }
 next.exams.forEach((e, i) => e.order = i + 1);
 return next;
}

function validateExamItems(book) {
 const ids = new Set(book.students.map(student => student.id));
 for (const exam of book.exams) {
  if (exam.items === undefined) continue;
  if (!exam.items || typeof exam.items !== 'object' || Array.isArray(exam.items)) throw Error('小题明细格式无效');
  for (const [subject, detail] of Object.entries(exam.items)) {
   if (!subj(exam).includes(subject) || !detail || !Array.isArray(detail.questions) ||
       !detail.questions.length || detail.questions.length > 500 || !detail.scores ||
       typeof detail.scores !== 'object' || Array.isArray(detail.scores)) throw Error('学科小题明细格式无效');
   for (const question of detail.questions) {
    if (!question || typeof question.label !== 'string' || question.label.length > 160 ||
        !Number.isInteger(question.section) || question.section < 1 ||
        (question.max !== null && (!Number.isFinite(question.max) || question.max <= 0))) throw Error('小题题号或满分无效');
   }
   for (const [id, values] of Object.entries(detail.scores)) {
    if (!ids.has(id) || !Array.isArray(values) || values.length !== detail.questions.length ||
        values.some((v, i) => v !== null && (!Number.isFinite(v) || v < 0 || v > (detail.questions[i].max ?? exam.max[subject])))) {
     throw Error('学生的小题分数无效');
    }
   }
  }
 }
}
