// This module shares the grade book and rendering helpers in app.js.
let detailSubject = '语文';
let detailStudentId = '';

function subjectHistory(exam, subject) {
  const ordered = sorted();
  const end = ordered.findIndex(item => item.id === exam.id);
  return ordered.slice(0, end + 1).filter(item => subj(item).includes(subject));
}

function subjectMenu(subjects, selected = '') {
  return '<div class="subject-menu" aria-label="学科分数详情">' + subjects.map(subject =>
    button(subject + (selected ? '' : '分数详情'), 'detail:' + subject, selected === subject ? 'active' : '')
  ).join('') + '</div>';
}

function subjectPersonLink(person) {
  return button(esc(person.name), 'detail-person:' + esc(encodeURIComponent(person.id)), 'linkbutton');
}

function subjectTable(headers, rows, label) {
  return `<div class="tablewrap"><table aria-label="${esc(label)}"><thead><tr>${headers.map(cell =>
    '<th scope="col">' + cell + '</th>'
  ).join('')}</tr></thead><tbody>${rows.map(cells =>
    '<tr>' + cells.map(cell => '<td>' + cell + '</td>').join('') + '</tr>'
  ).join('')}</tbody></table></div>`;
}

function subjectChanges(exam, subject, comparison, falling) {
  const label = falling ? '退步显著' : '进步显著';
  const description = falling ? '下降' : '上升';
  const rows = !comparison ? [] : falling
    ? comparison.rows.filter(row => row.change < -1e-8)
      .sort((a,b) => a.change - b.change || b.previousRate - a.previousRate || a.student.id.localeCompare(b.student.id,'zh-CN',{numeric:true})).slice(0,10)
    : comparison.stars;
  let content;
  if (!comparison || !comparison.rows.length) content = '<p class="muted">暂无两次均有成绩的学生可供比较。</p>';
  else if (!rows.length) content = `<p class="muted">本次可比学生中无人得分率${description}。</p>`;
  else content = subjectTable(['姓名','上次 / 满分','本次 / 满分','得分率变化'], rows.map(row => [
    subjectPersonLink(row.student),
    score(comparison.previous,row.student.id,subject) + ' / ' + comparison.previous.max[subject],
    score(exam,row.student.id,subject) + ' / ' + exam.max[subject],
    `<strong class="${falling ? 'detail-down' : 'detail-up'}">${signed(row.change,' 个百分点')}</strong>`
  ]), label);
  return card(head(label, badge('按' + description + '幅度 · 最多 10 人')) + content, 'detail-change');
}

function questionBreakdown(exam, subject, person) {
  const detail = exam.items?.[subject];
  const marks = detail?.scores?.[person.id];
  if (!Array.isArray(marks) || !detail.questions?.length || marks.length !== detail.questions.length)
    return '<p class="muted">本场没有这位学生的逐题得分记录。</p>';
  const questions = detail.questions.map((question, index) => {
    const mark = marks[index];
    const max = question.max;
    return {...question, mark, loss: Number.isFinite(max) && Number.isFinite(mark) ? max - mark : null};
  });
  const actual = score(exam,person.id,subject);
  const original = marks.every(Number.isFinite) ? marks.reduce((sum, value) => sum + value, 0) : null;
  if (original !== null && (actual === null || Math.abs(original - actual) > 1e-8))
    return `<p class="notice">原卷逐题合计 ${original} 分，当前成绩为 ${actual ?? '未录入'}。请核对总分后查看小题记录。</p>`;
  const sections = [...new Set(questions.map(q => q.section))];
  const sectionName = value => value == null ? '全卷' : '卷' + esc(value);
  const summaries = sections.map(section => {
    const items = questions.filter(q => q.section === section);
    const total = items.every(q => Number.isFinite(q.mark)) ? items.reduce((sum,q) => sum + q.mark,0) : null;
    const maximum = items.every(q => Number.isFinite(q.max)) ? items.reduce((sum,q) => sum + q.max,0) : null;
    return `${sectionName(section)}得 ${total ?? '—'} 分${maximum === null ? '' : '（满分 ' + maximum + '）'}`;
  });
  const losses = questions.filter(q => q.loss > 0).sort((a,b) => b.loss - a.loss);
  const known = questions.every(q => Number.isFinite(q.max));
  const lossNote = losses.length
    ? '本次失分较多的小题有' + losses.slice(0,3).map(q => `${esc(q.label)}（得 ${q.mark}/${q.max} 分，失 ${q.loss} 分）`).join('、') + '。'
    : known && original !== null ? '本次各题均得满分。' : '';
  const zeroes = questions.filter(q => q.mark === 0);
  const zeroNote = zeroes.length
    ? `其中 ${zeroes.length} 项得 0 分，可先核对${zeroes.slice(0,3).map(q => esc(q.label)).join('、')}。`
    : '所有已登记项均有得分。';
  const note = !known ? '原表未标齐小题满分，按原表顺序列出实得分。' + zeroNote : '';
  const headers = known ? ['卷别','小题','实得分','满分','失分'] : ['卷别','小题','实得分'];
  const rows = questions.map(q => {
    const common = [sectionName(q.section),esc(q.label),q.mark ?? '—'];
    return known ? [...common,q.max,q.loss ?? '—'] : common;
  });
  return `<p>${summaries.join(' · ')}。</p><p>${lossNote}${note}</p><details class="detail-items"><summary>查看全部 ${rows.length} 个评分项</summary>${subjectTable(headers,rows,'本次逐题得分')}</details>`;
}

function personSubjectHistory(exam, subject, person, history, comparison) {
  if (!person) return '';
  const selector = `<select id="detail-person" aria-label="选择查看历次成绩的学生">${book.students.map(st =>
    `<option value="${esc(st.id)}" ${person.id === st.id ? 'selected' : ''}>${esc(st.id)} · ${esc(st.name)}</option>`
  ).join('')}</select>`;
  let previousRate = null;
  const rows = history.map(item => {
    const value = score(item,person.id,subject);
    const rate = value === null ? null : value / item.max[subject] * 100;
    const delta = rate === null || previousRate === null ? null : rate - previousRate;
    previousRate = rate;
    return [esc(item.name),value ?? '—',item.max[subject],rate === null ? '—' : fmt(rate) + '%',signed(delta,' 个百分点')];
  });
  const previousItems = comparison?.previous.items?.[subject]?.scores?.[person.id];
  const itemNote = comparison && !previousItems && exam.items?.[subject]?.scores?.[person.id]
    ? '<p class="muted">上次仅有本科总分。下方小题记录可定位本次失分，两场试卷的分差无法逐题归因。</p>' : '';
  const matched = comparison?.rows.find(row => row.student.id === person.id);
  let summary = '';
  if (matched) {
    const old = score(comparison.previous,person.id,subject), current = score(exam,person.id,subject);
    const sameScale = exam.max[subject] === comparison.previous.max[subject];
    const rawChange = sameScale ? `，相差 ${signed(current-old,' 分')}` : '';
    summary = `<p class="detail-readout">从${esc(comparison.previous.name)}到${esc(exam.name)}，${subject}由 <b>${old}/${comparison.previous.max[subject]}</b> 变为 <b>${current}/${exam.max[subject]}</b>${rawChange}。得分率由 ${fmt(matched.previousRate)}% 变为 ${fmt(matched.currentRate)}%，变化 ${signed(matched.change,' 个百分点')}。</p>`;
  }
  return `<section class="card person-subject" id="subject-person-panel" tabindex="-1">${head(esc(person.name) + '的' + subject + '记录',selector)}${summary}${subjectTable(['考试','分数','满分','得分率','较上次同科'],rows,'个人历次成绩')}<h4>本次试卷</h4>${questionBreakdown(exam,subject,person)}${itemNote}</section>`;
}

function subjectDetailView(exam) {
  if (!exam) return emptyState();
  const subjects = subj(exam);
  if (!subjects.includes(detailSubject)) detailSubject = subjects[0];
  const subject = detailSubject, history = subjectHistory(exam,subject);
  const previous = history.at(-2), comparison = progress(exam,previous,[subject]);
  const values = nvals(exam,subject), currentAverage = avg(values);
  const down = comparison?.rows.filter(row => row.change < -1e-8) || [];
  const defaultPerson = down.length ? down.reduce((a,b) => a.change < b.change ? a : b).student : book.students[0];
  const person = book.students.find(st => st.id === detailStudentId) || defaultPerson;
  const compareNote = previous
    ? `对比${esc(previous.name)}与${esc(exam.name)}。两次均有分数的 ${comparison.rows.length} 人中，${comparison.improved} 人上升，${comparison.rows.length-comparison.improved-down.length} 人持平，${down.length} 人下降，同一组学生的得分率平均变化 ${signed(comparison.average,' 个百分点')}。`
    : '当前为首场同科考试，待录入下一场成绩后可比较变化。';
  const averages = history.map(item => {
    const values = nvals(item,subject), mean = avg(values);
    return [esc(item.name),values.length,item.max[subject],fmt(mean),mean === null ? '—' : fmt(mean/item.max[subject]*100) + '%'];
  });
  const byId = [...book.students].sort((a,b) => a.id.localeCompare(b.id,'zh-CN',{numeric:true}));
  const roster = byId.map(st => {
    const value = score(exam,st.id,subject);
    const change = comparison?.rows.find(row => row.student.id === st.id)?.change ?? null;
    return [esc(st.id),subjectPersonLink(st),...history.map(item => score(item,st.id,subject) ?? '—'),
      value === null ? '—' : fmt(value/exam.max[subject]*100)+'%',signed(change,' 个百分点')];
  });
  const current = `<div class="detail-overview"><div><h2>${esc(exam.name)}</h2><p>${values.length} 份有效成绩 · 满分 ${exam.max[subject]} 分 · 班级均分 ${fmt(currentAverage)}</p></div>${button('返回学科分析','view-subjects')}</div>`;
  const grading = CORE.includes(subject) ? `<p class="grade-note">${gradeSummary(exam,subject)}</p>` : '';
  const changes = `<p class="detail-note">${compareNote}进步、退步各展示变化幅度最大的十人以内。点击姓名可查看个人历次成绩和本次试卷。</p><div class="detail-changes">${subjectChanges(exam,subject,comparison,false)}${subjectChanges(exam,subject,comparison,true)}</div>`;
  return `<div class="subject-detail">${subjectMenu(subjects,subject)}${current}${grading}${changes}${personSubjectHistory(exam,subject,person,history,comparison)}${card(head(subject+'历次班级情况')+subjectTable(['考试','有效人数','满分','班级平均分','平均得分率'],averages,'历次班级情况'))}${card(head('全班'+subject+'历次分数')+subjectTable(['学号','姓名',...history.map(item => esc(item.name)+'<small>满分 '+item.max[subject]+'</small>'),'本次得分率','较上次同科'],roster,'全班历次分数'))}</div>`;
}

function showSubjectPerson(id, questionIndex) {
  detailStudentId = id;
  render();
  if (Number.isInteger(questionIndex) && questionIndex >= 0) {
    const details = document.querySelector('.detail-items');
    const row = details?.querySelectorAll('tbody tr')[questionIndex];
    if (row) {
      details.open = true;
      row.classList.add('focus-question');
      row.tabIndex = -1;
      row.focus();
      row.scrollIntoView({block:'center'});
      return;
    }
  }
  document.getElementById('subject-person-panel')?.focus();
}
