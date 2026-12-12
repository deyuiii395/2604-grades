// Both the website and the workbook use these rules with the same exam record.
const advicePracticeForItem = typeof module !== 'undefined' && module.exports
  ? require('./advice-practice.js').thirdExamPractice : thirdExamPractice;
const adviceCoreSubjects = ['语文', '数学', '英语'];
const adviceFinalSubjects = [...adviceCoreSubjects, '道德与法治', '历史', '地理', '生物'];
const adviceSubjects = exam => exam.kind === '期末' ? adviceFinalSubjects : adviceCoreSubjects;
const advicePercent = n => Number(n.toFixed(1));

function adviceItems(exam, subject, studentId, total) {
  const detail = exam.items?.[subject];
  const marks = detail?.scores?.[studentId];
  if (!Array.isArray(marks) || marks.length !== detail.questions.length ||
      !marks.every(Number.isFinite) || Math.abs(marks.reduce((a, b) => a + b, 0) - total) > 1e-8) return [];
  return detail.questions.map((question, index) => ({...question, mark: marks[index]}));
}

function adviceLabel(label) {
  if (/^\d+$/.test(label)) return '第' + label + '题';
  if (/^(单选|多选)\d+$/.test(label)) return label.replace(/(\d+)$/, '第$1题');
  if (label === '11-16') return '第11至16题';
  if (label === '8-1-2') return '第8题第1、2小题';
  if (label === '8-3') return '第8题第3小题';
  return label;
}

function adviceRow(book, exam, studentId, subject, history) {
  const value = book.scores[exam.id]?.[studentId]?.[subject];
  const max = exam.max[subject];
  if (!Number.isFinite(value) || !(max > 0)) return null;
  const rate = value / max * 100;
  const previous = history.find(item => adviceSubjects(item).includes(subject));
  const before = previous && book.scores[previous.id]?.[studentId]?.[subject];
  const delta = Number.isFinite(before) && previous.max[subject] > 0
    ? rate - before / previous.max[subject] * 100 : null;
  return {subject, value, max, rate, delta, items: adviceItems(exam, subject, studentId, value)};
}

function adviceTrend(row, sign) {
  if (row.delta === null || row.delta * sign < 0.05) return '';
  const direction = sign > 0 ? '提高' : '下降';
  return '得分率较上次' + direction + advicePercent(Math.abs(row.delta)) + '个百分点。';
}

function adviceStrength(top, tied, count) {
  const score = top.subject + top.value + '/' + top.max + '分';
  const percent = advicePercent(top.rate) + '%';
  let text = score + '，得分率' + percent + '。';
  if (count > 1 && tied.length === count) text = tied.map(r => r.subject).join('、') + '得分率相同，均为' + percent + '。';
  else if (count > 1) {
    const who = tied.map(r => r.subject).join('、');
    text = tied.length > 1 ? who + '并列最高，得分率为' + percent + '。'
      : score + '，得分率' + percent + '，在已录科目中最高。';
  }
  const full = top.items.filter(q => Number.isFinite(q.max) && q.mark === q.max)
    .sort((a, b) => b.max - a.max)[0];
  if (full) text += (tied.length > 1 ? top.subject : '') + adviceLabel(full.label) + '拿到满分（' + full.mark + '分）。';
  const trend = adviceTrend(top, 1);
  return text + (trend && !full && tied.length > 1 ? top.subject : '') + trend;
}

function adviceFocus(items) {
  const known = items.filter(q => Number.isFinite(q.max) && q.mark < q.max);
  // Weight the points available for recovery by the fraction lost on this item.
  const priority = q => (q.max - q.mark) ** 2 / q.max;
  if (known.length) return [known.sort((a, b) => priority(b) - priority(a))[0]];
  const zeroes = items.filter(q => q.mark === 0);
  if (!zeroes.length) return [];
  // Begin with a run of consecutive zeroes, respecting the boundaries of the paper.
  let run = [], longest = [];
  for (const item of items) {
    if (run.length && run[0].section !== item.section) run = [];
    if (item.mark === 0) {
      run.push(item);
      if (run.length > longest.length) longest = run.slice();
    } else run = [];
  }
  const first = longest[0];
  const other = zeroes.find(q => q.section !== first.section) || longest[1] || zeroes.find(q => q !== first);
  return other ? [first, other] : [first];
}

function adviceReview(exam, row, tiedForLow, count) {
  const {subject, value, max, rate, items} = row;
  let weakness = subject + value + '/' + max + '分（' + advicePercent(rate) + '%）。';
  if (count > 1 && tiedForLow === 1) weakness = subject + '得分率相对最低，得' + value + '/' + max + '分。';
  weakness += adviceTrend(row, -1);
  const focus = adviceFocus(items);
  if (!focus.length) {
    return {weakness, next: '从本次' + subject + '卷找出一处扣分，遮住批改痕迹重做，核对后写下需要改动的那一步。'};
  }
  const item = focus[0];
  const labels = focus.map(q => adviceLabel(q.label)).join('、');
  if (Number.isFinite(item.max)) {
    weakness += adviceLabel(item.label) + '得' + item.mark + '/' + item.max + '分。';
  } else {
    weakness += labels + (focus.length > 1 ? '均' : '') + '得0分。';
  }
  const scoped = exam.id === 'exam-2026-12-09-math' || exam.publishedRevision === '2026-12-third-v1';
  const exercise = scoped ? advicePracticeForItem(subject, item.label) : '';
  let next = '复盘' + subject + labels + '。';
  if (exercise) next += exercise;
  else if (scoped && subject === '英语' && focus.every(q => q.section === 1)) {
    next += '重选答案，写出支持答案的关键词，再说明一个干扰项与哪条信息不符。隔天遮住订正重做。';
  } else if (subject === '英语') next += '先独立重答，标出帮助判断的关键词，对照批改结果写下一处需要修改的地方，隔天再做一遍。';
  else next += '先独立重做，对照评分要求标出遗漏之处，再遮住答案补全。';
  return {weakness, next};
}

function buildStudyAdvice(book, exam, student) {
  const ordered = [...book.exams].sort((a, b) => (a.order ?? 9999) - (b.order ?? 9999)
    || a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
  const index = ordered.findIndex(e => e.id === exam.id);
  const history = ordered.slice(0, Math.max(index, 0)).reverse();
  const rows = adviceSubjects(exam).map(s => adviceRow(book, exam, student.id, s, history)).filter(Boolean)
    .sort((a, b) => b.rate - a.rate);
  if (!rows.length) return {strength: '本次暂无可分析的成绩。', weakness: '待有成绩后确定复习重点。', next: '先核对本场参考情况与成绩登记。'};
  const top = rows[0], bottom = rows.at(-1);
  const best = rows.filter(row => Math.abs(row.rate - top.rate) < 1e-8);
  const lowest = rows.filter(row => Math.abs(row.rate - bottom.rate) < 1e-8);
  const strength = top.value === 0 ? '已录科目本次均为0分，需结合平时练习寻找已掌握的内容。'
    : adviceStrength(top, best, rows.length);
  if (rows.every(r => r.value === r.max)) {
    return {strength, weakness: '本次已录科目均获满分。', next: '从本次选一道需要多步作答的题，遮住答案复述过程，再换一道同类新题独立完成。'};
  }
  // At an equal rate, focus first on the subject that fell most, then one with item evidence.
  const focus = lowest.slice().sort((a, b) => Math.min(0, a.delta ?? 0) - Math.min(0, b.delta ?? 0)
    || Number(b.items.length > 0) - Number(a.items.length > 0))[0];
  return {strength, ...adviceReview(exam, focus, lowest.length, rows.length)};
}

if (typeof module !== 'undefined' && module.exports) module.exports = {buildStudyAdvice};
