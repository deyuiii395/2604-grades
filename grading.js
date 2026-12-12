const GRADE_NAMES = ['优秀','A','B','C','D','E'];
const DEFAULT_GRADE_RATES = [90,85,75,60,45];
const MIDTERM_GRADE_LINES = {
  语文: [87,85,77,69,48],
  数学: [110,108,98,81,30],
  英语: [87.5,85,68.5,50.5,23]
};

function gradeRule(exam) {
  if (exam.grading) return exam.grading;
  // Older backups of this exam predate the grading setting.
  if (exam.id === 'exam-2026-12-09-math' || exam.publishedRevision === '2026-12-third-v1') {
    return {mode:'rate', thresholds:DEFAULT_GRADE_RATES};
  }
  return {mode:'legacy'};
}

function validateExamGrades(book) {
  for (const exam of book.exams) {
    if (exam.grading === undefined) continue;
    const rule = exam.grading;
    if (rule?.mode === 'legacy') continue;
    const lines = rule?.thresholds;
    if (rule?.mode !== 'rate' || !Array.isArray(lines) || lines.length !== 5 ||
        lines.some((n,i) => !Number.isFinite(n) || n <= 0 || n > 100 || (i > 0 && n >= lines[i-1]))) {
      throw Error('请输入从高到低且互不相同的得分率下限，范围为大于 0% 至 100%。');
    }
  }
}

function gradeFor(exam, subject, score) {
  if (!Number.isFinite(score) || !Object.hasOwn(MIDTERM_GRADE_LINES,subject)) return '—';
  const rule = gradeRule(exam);
  const rate = rule.mode === 'rate';
  const value = rate ? score / exam.max[subject] * 100 : score;
  const thresholds = rate ? rule.thresholds : MIDTERM_GRADE_LINES[subject];
  const index = thresholds.findIndex(line => value + 1e-9 >= line);
  return GRADE_NAMES[index < 0 ? 5 : index];
}

function gradeSummary(exam, subject) {
  const rule = gradeRule(exam);
  if (rule.mode === 'rate') {
    const bands = rule.thresholds.map((n,i) => GRADE_NAMES[i] + ' ≥ ' + n + '%');
    return '参考等第按本场得分率划分。' + [...bands,'E < ' + rule.thresholds[4] + '%'].join(' · ');
  }
  const intro = '等第参照初一上期中考试原始分数线。';
  if (!subject) return intro;
  return intro + MIDTERM_GRADE_LINES[subject].map((n,i) => GRADE_NAMES[i] + ' ≥ ' + n + ' 分').join(' · ');
}

function gradeDistribution(exam, subject, values) {
  const rule = gradeRule(exam);
  const rate = rule.mode === 'rate';
  const lines = rate ? rule.thresholds : MIDTERM_GRADE_LINES[subject];
  const bound = index => lines[index] + (rate ? '%' : '');
  const rows = GRADE_NAMES.map((name,i) => {
    const count = values.filter(value => gradeFor(exam,subject,value) === name).length;
    const range = i === 0 ? '≥' + bound(0) : i === 5 ? '<' + bound(4) : bound(i) + '–<' + bound(i-1);
    const percent = values.length ? count / values.length * 100 : 0;
    return `<div class="grade-row"><div class="grade-row-label"><strong class="grade-name">${name}</strong><span class="grade-range">${range}</span><span class="grade-count">${count} 人</span><strong class="grade-percent">${values.length ? fmt(percent)+'%' : '—'}</strong></div><div class="grade-track" aria-hidden="true"><span class="grade-fill" style="width:${percent}%"></span></div></div>`;
  });
  return `<h4 class="grade-heading">成绩分布（六等第）</h4><p class="grade-note">按${rate?'得分率':'参考原始分数线'}划分 · 有效 ${values.length} 人</p><div class="grade-visual" aria-label="${subject}六等第人数和占比">${rows.join('')}</div>`;
}

function editExamGrades(id) {
  const item = book.exams.find(exam => exam.id === id);
  if (!item) throw Error('找不到这场考试');
  draft = item;
  modal = 'grading';
  render();
}

function gradeForm() {
  const rule = gradeRule(draft);
  const lines = rule.thresholds || DEFAULT_GRADE_RATES;
  return `<form id="grading-form"><p>${esc(draft.name)} · 语文、数学、英语</p>
    <label>等第依据<select id="grading-mode" name="mode"><option value="rate">按本场得分率</option><option value="legacy" ${rule.mode==='legacy'?'selected':''}>参照初一上期中原始分数线</option></select></label>
    <fieldset id="grading-thresholds" class="grading-thresholds" ${rule.mode==='legacy'?'disabled hidden':''}>
    <legend>达到该等第的最低得分率（%）</legend><div class="form-two">${lines.map((n,i) => `<label>${GRADE_NAMES[i]}<input type="number" required step="any" min="0" max="100" name="line${i}" value="${n}"></label>`).join('')}</div>
    <p class="muted">低于 D 的下限为 E 等第。以实际得分率判断。</p></fieldset>
    <button class="primary">保存等第设置</button></form>`;
}

function saveExamGrades(form) {
  const values = new FormData(form);
  const mode = values.get('mode');
  const next = deep(book);
  const item = next.exams.find(exam => exam.id === draft.id);
  item.grading = mode === 'legacy' ? {mode} : {mode, thresholds:DEFAULT_GRADE_RATES.map((_,i) => Number(values.get('line'+i)))};
  persist(next);
}
