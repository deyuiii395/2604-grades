// The website and workbook share these comparisons and practice prompts.
const advicePracticeForItem = typeof module !== 'undefined' && module.exports
  ? require('./advice-practice.js').thirdExamPractice : thirdExamPractice;
const adviceCoreSubjects = ['语文', '数学', '英语'];
const adviceNumber = value => Number(value.toFixed(1));
const adviceSum = values => values.reduce((sum, value) => sum + value, 0);
const adviceMean = values => adviceSum(values) / values.length;

function adviceLabel(label) {
  if (/^\d+$/.test(label)) return '第' + label + '题';
  if (/^(单选|多选)\d+$/.test(label)) return label.replace(/(\d+)$/, '第$1题');
  if (label === '11-16') return '第11至16题';
  if (label === '8-1-2') return '第8题第1、2小题';
  if (label === '8-3') return '第8题第3小题';
  return label;
}

function adviceRecord(scores, studentId) {
  const marks = scores[studentId] || {};
  const values = adviceCoreSubjects.map(subject => marks[subject]);
  return {id: studentId, marks, total: values.every(Number.isFinite) ? adviceSum(values) : null};
}

function advicePeerGroup(book, scores, own) {
  const candidates = book.students.filter(student => student.id !== own.id)
    .map(student => adviceRecord(scores, student.id))
    .filter(peer => peer.total !== null)
    .map(peer => ({...peer, distance: Math.abs(peer.total - own.total)}))
    .sort((a, b) => a.distance - b.distance);
  const cutoff = candidates[4]?.distance ?? Infinity;
  const peers = candidates.filter(peer => peer.distance <= cutoff + 1e-8);
  const nextTotal = candidates.find(peer => peer.total > own.total + 1e-8)?.total;
  return {peers, nextTotal};
}

function adviceCompare(own, peers, rows, nextTotal) {
  const totals = peers.map(peer => peer.total);
  const low = Math.min(...totals), high = Math.max(...totals);
  const range = low === high ? adviceNumber(low) + '分' : adviceNumber(low) + '–' + adviceNumber(high) + '分';
  const target = nextTotal === undefined ? '当前已在最高总分档。'
    : '上一总分档' + adviceNumber(nextTotal) + '分，相差' + adviceNumber(nextTotal - own.total) + '分。';
  const details = rows.map(({subject, value, average, gap}) => {
    const diff = gap ? (gap > 0 ? '高' : '低') + Math.abs(gap) + '分' : '持平';
    return subject + adviceNumber(value) + '分，同组' + adviceNumber(average) + '分，' + diff + '。';
  });
  return ['总分' + adviceNumber(own.total) + '，同组均分' + adviceNumber(adviceMean(totals)) + '（' + peers.length + '人，' + range + '）。',
    target, ...details].join('\n');
}

function adviceItemMarks(exam, subject, record) {
  const detail = exam.items?.[subject];
  const marks = detail?.scores?.[record.id];
  if (!Array.isArray(detail?.questions) || !Array.isArray(marks) || marks.length !== detail.questions.length ||
      !marks.every(Number.isFinite) || Math.abs(adviceSum(marks) - record.marks[subject]) > 1e-8) return null;
  return marks;
}

function adviceItemFocus(exam, subject, own, peers) {
  const marks = adviceItemMarks(exam, subject, own);
  if (!marks?.length) return null;
  const peerMarks = peers.map(peer => adviceItemMarks(exam, subject, peer));
  const canCompare = peerMarks.length >= 2 && peerMarks.every(Boolean);
  const items = exam.items[subject].questions.map((question, index) => {
    const mark = marks[index];
    const average = canCompare ? adviceMean(peerMarks.map(values => values[index])) : null;
    const gap = average === null ? 0 : adviceNumber(average - mark);
    return {...question, index, mark, average, gap};
  });
  // A large item is useful to review when it accounts for a substantial gap.
  const scale = (gap, max) => max > 0 ? gap ** 2 / max : gap;
  const byGroup = items.filter(item => item.gap > 0)
    .sort((a, b) => scale(b.gap, b.max) - scale(a.gap, a.max));
  const byLoss = items.filter(item => Number.isFinite(item.max) && item.mark < item.max)
    .sort((a, b) => scale(b.max - b.mark, b.max) - scale(a.max - a.mark, a.max));
  return byGroup[0] || byLoss[0] || items.find(item => item.max === null && item.mark === 0) || null;
}

function adviceNext(exam, subject, item) {
  if (!item) return '优先复盘' + subject + '。从原卷挑一道失分题，独立重做，按批改结果补齐漏写的步骤或依据。';
  const label = adviceLabel(item.label);
  const ownMark = item.max === null ? item.mark + '分' : item.mark + '/' + item.max + '分';
  const benchmark = item.gap > 0 ? '，同组均分' + adviceNumber(item.average) + '分' : '';
  const scope = exam.id === 'exam-2026-12-09-math' || exam.publishedRevision === '2026-12-third-v1';
  const practice = scope ? advicePracticeForItem(subject, item.label) : '';
  const action = practice || (subject === '英语'
    ? '对照原卷独立重答，标出支持答案的词句或漏写的要点。'
    : '独立重做，按评分要求标出遗漏的步骤，再遮住答案补全。');
  return '优先复盘' + subject + label + '（本人' + ownMark + benchmark + '）。' + action;
}

function buildStudyAdvice(book, exam, student) {
  const scores = book.scores[exam.id] || {};
  const own = adviceRecord(scores, student.id);
  const complete = own.total !== null;
  const {peers, nextTotal} = complete ? advicePeerGroup(book, scores, own) : {peers: []};
  if (!peers.length) {
    const recorded = adviceCoreSubjects.filter(subject => Number.isFinite(own.marks[subject]));
    return {
      comparison: complete ? '本场暂无其他语数英齐全的学生可比。' : '本次语数英成绩待补齐，同分段比较暂缺。',
      strength: recorded.length ? '已录成绩为' + recorded.map(subject => subject + own.marks[subject] + '分').join('、') + '。' : '本次暂无已录成绩。',
      weakness: '待同分段数据齐备后确定主要分差。',
      next: complete ? '选一道本卷失分题，对照批改记录重做。' : '先核对本次参考情况与成绩登记。'
    };
  }
  const rows = adviceCoreSubjects.map(subject => {
    const value = own.marks[subject];
    const average = adviceMean(peers.map(peer => peer.marks[subject]));
    return {subject, value, average, gap: adviceNumber(value - average), room: exam.max[subject] - value};
  });
  const comparison = adviceCompare(own, peers, rows, nextTotal);
  const descending = rows.slice().sort((a, b) => b.gap - a.gap);
  const above = descending.filter(row => row.gap > 0);
  const below = descending.filter(row => row.gap < 0).reverse();
  const leader = descending[0];
  const strength = above.length
    ? above.map(row => row.subject + '领先' + row.gap + '分').join('、') + '。保持' + above[0].subject + '的得分。'
    : leader.gap === 0 ? leader.subject + '与同组均分持平，可先稳住。'
      : leader.subject + '与同组的差距最小，低' + Math.abs(leader.gap) + '分。';
  const available = rows.slice().sort((a, b) => b.room - a.room)[0];
  const focus = below[0] || available;
  const weakness = below.length
    ? below.map(row => row.subject + '低' + Math.abs(row.gap) + '分').join('、') + '。先缩小' + focus.subject + '的分差。'
    : available.room > 0 ? '三科均达到同组均分，' + available.subject + '卷面还有' + adviceNumber(available.room) + '分提升空间。'
      : '本次三科均获满分。';
  const item = focus.room > 0 ? adviceItemFocus(exam, focus.subject, own, peers) : null;
  const next = focus.room > 0 ? adviceNext(exam, focus.subject, item)
    : '保持当前得分，挑一道综合题复述解题过程，再独立完成一道同类新题。';
  return {comparison, strength, weakness, next, peerRows:rows,
    question:item ? {subject:focus.subject,index:item.index,label:adviceLabel(item.label)} : null};
}

if (typeof module !== 'undefined' && module.exports) module.exports = {buildStudyAdvice};
