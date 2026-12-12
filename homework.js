const HOMEWORK_SUBJECTS=['语文','数学','英语','道德与法治','历史','地理','生物'];
const HOMEWORK_STATUSES={excellent:'优秀',missing:'缺交',other:'其他',review:'待核',unrecorded:'未登记'};
function homework(){return book.homework||{assignments:[],marks:{}}}
function validHomeworkDate(value){
 return typeof value==='string'&&/^(19|20)\d{2}-(0[1-9]|1[0-2])(-\d{2})?$/.test(value)&&Number.isFinite(Date.parse(value));
}
function mergePublishedHomework(saved, published){
 const release=published.homeworkRelease,revision=published.homework?.publishedRevision;
 if(!release||!revision||saved.homework?.publishedRevision===revision)return null;
 const next=deep(saved);
 next.homework||={assignments:[],marks:{}};
 const target=next.homework, ids=new Set(release.assignmentIds), studentIds=new Map();
 const matches=(current, previous)=>previous&&Object.keys(previous).every(key=>current[key]===previous[key]);
 for(const source of published.homework.assignments){
  if(!ids.has(source.id))continue;
  const index=target.assignments.findIndex(a=>a.id===source.id);
  if(index<0)target.assignments.push(source);
  else if(matches(target.assignments[index],release.previousAssignments[source.id]))target.assignments[index]=source;
 }
 const sourceStudents=new Map(published.students.map(s=>[s.id,s]));
 for(const [key,mark] of Object.entries(published.homework.marks)){
  const split=key.lastIndexOf('|'),aid=key.slice(0,split),sid=key.slice(split+1);
  if(!ids.has(aid))continue;
  if(!studentIds.has(sid)){
   const source=sourceStudents.get(sid);
   const named=next.students.filter(s=>s.name===source.name);
   if(named.length>1||(!named.length&&next.students.some(s=>s.id===sid)))throw Error('本机名册存在重名或学号冲突');
   if(!named.length)next.students.push(source);
   studentIds.set(sid,named[0]?.id||sid);
  }
  const targetKey=aid+'|'+studentIds.get(sid), current=target.marks[targetKey];
  if(!current||matches(current,release.previousMarks[key]))target.marks[targetKey]=mark;
 }
 target.publishedRevision=revision;
 return next;
}
function validateHomework(b){
 const h=b.homework;if(h===undefined)return;
 if(!h||!Array.isArray(h.assignments)||!h.marks||typeof h.marks!=='object'||Array.isArray(h.marks)||h.assignments.length>1000||Object.keys(h.marks).length>500000)throw Error('作业记录格式不正确');
 const ids=new Set(),students=new Set(b.students.map(s=>s.id));
 for(const a of h.assignments){if(!a||typeof a.id!=='string'||!a.id||a.id.length>120||ids.has(a.id)||!HOMEWORK_SUBJECTS.includes(a.subject)||!validHomeworkDate(a.date)||typeof a.label!=='string'||a.label.length>80||typeof a.title!=='string'||!a.title.trim()||a.title.length>120||typeof (a.source||'')!=='string'||String(a.source||'').length>180||a.page!=null&&(!Number.isInteger(a.page)||a.page<1||a.page>999))throw Error('作业项目内容或日期无效');ids.add(a.id)}
 for(const [key,mark] of Object.entries(h.marks)){const split=key.lastIndexOf('|'),aid=key.slice(0,split),sid=key.slice(split+1);if(split<1||!ids.has(aid)||!students.has(sid)||!mark||!Object.hasOwn(HOMEWORK_STATUSES,mark.status)||typeof mark.raw!=='string'||mark.raw.length>120||typeof mark.note!=='string'||mark.note.length>500)throw Error('作业逐次记录与学生或项目不匹配')}
}
let homeworkMonth = null;
let homeworkStatus = 'all';

function homeworkAssignments(month) {
 return homework().assignments
  .filter(item => (!month || item.date.startsWith(month)) && (homeworkSubject==='全部' || item.subject===homeworkSubject))
  .sort((a,b) => b.date.localeCompare(a.date) || a.subject.localeCompare(b.subject) || a.label.localeCompare(b.label,'zh-CN'));
}

function homeworkMark(aid,sid){return homework().marks[aid+'|'+sid]||{status:'unrecorded',raw:'',note:''}}

function homeworkCount(sid,assignments) {
 const counts = {excellent:0,missing:0,review:0};
 for (const item of assignments) {
  if (item.referenceOnly) continue;
  const {status} = homeworkMark(item.id,sid);
  if (Object.hasOwn(counts,status)) counts[status]++;
 }
 return counts;
}

function homeworkStatusTag(status){return `<span class="hw-status hw-${status}">${HOMEWORK_STATUSES[status]}</span>`}

function homeworkFilters(months,month) {
 const options = (items,selected) => items.map(([value,label]) => `<option value="${esc(value)}" ${value===selected?'selected':''}>${esc(label)}</option>`).join('');
 return `<div class="hw-filters">
  <label>月份<select id="homework-month">${options([['','全部月份'],...months.map(item=>[item,item.replace('-',' 年 ')+' 月'])],month)}</select></label>
  <label>学科<select id="homework-subject">${options(['全部',...HOMEWORK_SUBJECTS].map(item=>[item,item]),homeworkSubject)}</select></label>
  <label>跟进状态<select id="homework-status">${options([['all','全部状态'],['missing','只看缺交'],['review','只看待核']],homeworkStatus)}</select></label>
 </div>`;
}

function homeworkPersonView(person, assignments, counts) {
 const items = assignments.filter(item => homeworkStatus==='all' ||
  (!item.referenceOnly && homeworkMark(item.id,person.id).status===homeworkStatus));
 const entries = items.map(item => {
  const mark = homeworkMark(item.id,person.id);
  return `<li><div><time>${esc(item.date)}</time> · ${esc(item.subject)}${item.label?' · '+esc(item.label):''}</div>
   <strong>${esc(item.title)}</strong>
   <div class="hw-entry-meta">${homeworkStatusTag(mark.status)}${item.referenceOnly?'<small>分数核对</small>':''}
   ${mark.raw?`<small>原标记 ${esc(mark.raw)}</small>`:''}</div>${mark.note?`<p>${esc(mark.note)}</p>`:''}
   ${item.source?`<small>${esc(item.source)}${item.page?' · 第'+item.page+'页':''}</small>`:''}
   ${button('修改','hw-mark:'+esc(encodeURIComponent(item.id))+':'+esc(encodeURIComponent(person.id)),'linkbutton')}</li>`;
 });
 return `<section class="card hw-detail" id="homework-person-panel" tabindex="-1">${head(esc(person.name)+'的逐次记录')}
  <p class="muted">优秀 ${counts.excellent} 次 · 缺交 ${counts.missing} 次 · 待核 ${counts.review} 次</p>
  ${entries.length?`<ol class="hw-entries">${entries.join('')}</ol>`:'<p>当前筛选范围没有符合条件的记录。</p>'}</section>`;
}

function homeworkAssignmentList(assignments) {
 const rows = assignments.map(item => {
  let excellent=0, missing=0;
  if (!item.referenceOnly) {
   for (const student of book.students) {
    const {status}=homeworkMark(item.id,student.id);
    if (status==='excellent') excellent++;
    if (status==='missing') missing++;
   }
  }
  return [esc(item.date)+(item.label?`<small>${esc(item.label)}</small>`:''),esc(item.subject),esc(item.title),item.referenceOnly?'—':excellent,
   item.referenceOnly?'—':missing,esc(item.source||'—')+(item.page?' · 第'+item.page+'页':''),
   button('编辑','hw-assignment:'+esc(encodeURIComponent(item.id)),'linkbutton')];
 });
 const controls = `<div class="hw-toolbar">${button('导入逐次记录 JSON','hw-import')}${button('新增作业项目','hw-add-assignment','primary')}</div>`;
 return `<details class="card hw-assignments"><summary>作业项目与导入（当前筛选 ${assignments.length} 项）</summary>
  ${controls}<p class="muted">修改保存在当前浏览器。可从“数据管理”下载完整备份。</p>
  ${rows.length?subjectTable(['日期','学科','作业','优秀','缺交','来源','操作'],rows,'作业项目'):'<p>当前月份和学科没有作业项目。</p>'}</details>`;
}

function homeworkView() {
 const months = [...new Set(homework().assignments.map(item=>item.date.slice(0,7)))].sort().reverse();
 const month = homeworkMonth ?? months[0] ?? '';
 const assignments = homeworkAssignments(month);
 const counts = new Map(book.students.map(student=>[student.id,homeworkCount(student.id,assignments)]));
 const totals = {excellent:0,missing:0,review:0};
 for (const count of counts.values()) for (const key of Object.keys(totals)) totals[key]+=count[key];
 const students = sortedStudents().filter(student=>
  (student.name+student.id).includes(homeworkSearch.trim()) &&
  (homeworkStatus==='all' || counts.get(student.id)[homeworkStatus]>0)
 );
 const status = homeworkStatus==='all' ? null : homeworkStatus;
 if (status) students.sort((a,b)=>counts.get(b.id)[status]-counts.get(a.id)[status]);
 const rows = students.map(student=>{
  const count=counts.get(student.id);
  return [button(esc(student.name),'hw-student:'+esc(encodeURIComponent(student.id)),'linkbutton'),
   count.excellent,count.missing,count.review,button('查看日期','hw-student:'+esc(encodeURIComponent(student.id)),'linkbutton')];
 });
 const person = book.students.find(student=>student.id===homeworkStudentId);
 const filters = card(homeworkFilters(months,month)+`<p class="hw-totals">${assignments.length} 项登记 · ${totals.excellent} 次优秀 · ${totals.missing} 次缺交 · ${totals.review} 次待核</p>`,'hw-filter-panel');
 const list = card(head('按学生查看',`<span class="muted">${students.length} 人</span>`)+
  `<input id="homework-search" type="search" aria-label="搜索学生作业" placeholder="搜索姓名或学号…" value="${esc(homeworkSearch)}">
   ${rows.length?subjectTable(['姓名','优秀','缺交','待核','明细'],rows,'学生作业汇总'):'<p>没有匹配的学生。</p>'}`,'hw-student-list');
 return filters+list+(person ? homeworkPersonView(person,assignments,counts.get(person.id)) : '')+homeworkAssignmentList(assignments);
}
function homeworkModal(){
 if(modal==='homework-mark'){const a=homework().assignments.find(x=>x.id===draft.aid),s=book.students.find(x=>x.id===draft.sid);return `<form id="homework-mark-form"><p>${esc(s?.name)} · ${esc(a?.subject)} · ${esc(a?.date)} · ${esc(a?.label)}</p><p class="muted">${esc(a?.title)}${a?.source?' · '+esc(a.source)+(a.page?' 第'+a.page+'页':''):''}</p><label>状态<select name="status">${Object.entries(HOMEWORK_STATUSES).map(([key,label])=>`<option value="${key}" ${draft.status===key?'selected':''}>${label}</option>`).join('')}</select></label><label>登记／统计标记<input name="raw" maxlength="120" value="${esc(draft.raw)}" placeholder="例如：A、空白、缺、补"></label><label>核对备注<textarea name="note" rows="3" maxlength="500">${esc(draft.note)}</textarea></label><p class="muted">改动会更新该生汇总次数，并写入完整 JSON 备份。</p><button class="primary">保存这次记录</button></form>`}
 if(modal==='homework-assignment'){return `<form id="homework-assignment-form"><div class="form-two"><label>学科<select name="subject" ${draft.existing?'disabled':''}>${HOMEWORK_SUBJECTS.map(s=>`<option ${draft.subject===s?'selected':''}>${s}</option>`).join('')}</select></label><label>日期<input name="date" ${draft.date.length===7?'type="text" placeholder="年-月或年-月-日"':'type="date"'} required value="${esc(draft.date)}"></label></div><div class="form-two"><label>登记标签<input name="label" maxlength="80" required value="${esc(draft.label)}" placeholder="例如 11/06①"></label><label>作业名称<input name="title" maxlength="120" required value="${esc(draft.title)}"></label></div><div class="form-two"><label>来源文件名<input name="source" maxlength="180" value="${esc(draft.source||'')}"></label><label>来源页码<input name="page" type="number" min="1" max="999" value="${draft.page||''}"></label></div><button class="primary">保存项目</button>${draft.existing?button('删除这个项目','hw-delete-assignment','hw-danger'):''}</form>`}
 if(modal==='homework-import')return `<p>选择本机的“2604作业逐次记录.json”。导入会按学号核对名册，只更新作业数据，已有考试和成绩保留。</p><label class="upload">选择 JSON 文件<input id="homework-file" type="file" accept=".json,application/json"></label><p id="homework-file-summary" class="notice">选择文件后显示人数与登记项目数。</p><p class="muted">同一作业项目再次导入会覆盖该项目现有状态。请先下载完整备份。</p>${button('确认导入作业记录','hw-confirm-import','primary')}`;
 return '';
}
function homeworkOpenMark(aid,sid){const a=homework().assignments.find(x=>x.id===aid);if(!a||!book.students.some(x=>x.id===sid))throw Error('找不到该次作业或学生');draft={aid,sid,...homeworkMark(aid,sid)};modal='homework-mark';render()}
function homeworkImport(parsed){if(parsed?.format!=='ming-homework-2604-v1'||!Array.isArray(parsed.students)||!parsed.homework)throw Error('请选择网站生成的作业逐次记录 JSON');const incoming={students:parsed.students,exams:[],scores:{},homework:parsed.homework};validate(incoming);validateHomework(incoming);const next=deep(book);for(const s of parsed.students){const old=next.students.find(x=>x.id===s.id);if(old&&old.name!==s.name)throw Error(`学号 ${s.id} 的姓名与网站名册不一致`);if(!old&&next.students.some(x=>x.name===s.name))throw Error(`姓名 ${s.name} 已属于另一学号`);if(!old)next.students.push(s)}next.homework||={assignments:[],marks:{}};const ids=new Set(parsed.homework.assignments.map(a=>a.id));next.homework.assignments=next.homework.assignments.filter(a=>!ids.has(a.id)).concat(parsed.homework.assignments);for(const key of Object.keys(next.homework.marks))if(ids.has(key.slice(0,key.lastIndexOf('|'))))delete next.homework.marks[key];Object.assign(next.homework.marks,parsed.homework.marks);persist(next);homeworkStudentId=next.students[0]?.id||'';notice=`已导入 ${parsed.homework.assignments.length} 次作业、${parsed.students.length} 位学生的逐次记录。`;render()}
function homeworkAction(a){
 if(a==='hw-import'){draft={};modal='homework-import';render();return}
 if(a==='hw-confirm-import'){if(!draft?.importData)throw Error('请先选择 JSON 文件');homeworkImport(draft.importData);return}
 if(a==='hw-add-assignment'){draft={existing:false,id:uid(),subject:homeworkSubject==='全部'?'语文':homeworkSubject,date:new Date().toLocaleDateString('en-CA'),label:'',title:'',source:'',page:null};modal='homework-assignment';render();return}
 if(a.startsWith('hw-assignment:')){const id=decodeURIComponent(a.slice(14)),item=homework().assignments.find(x=>x.id===id);if(!item)throw Error('找不到作业项目');draft={...item,existing:true};modal='homework-assignment';render();return}
 if(a.startsWith('hw-student:')){
  homeworkStudentId=decodeURIComponent(a.slice(11));
  render();
  const panel=$('#homework-person-panel');
  panel?.focus({preventScroll:true});
  panel?.scrollIntoView({block:'start'});
  return;
 }
 if(a.startsWith('hw-mark:')){const [aid,sid]=a.slice(8).split(':').map(decodeURIComponent);homeworkOpenMark(aid,sid);return}
 if(a==='hw-delete-assignment'){if(!draft?.existing)return;if(!confirm('确定删除这次作业及所有学生在这次作业的记录吗？请先下载备份。'))return;const next=deep(book);next.homework.assignments=next.homework.assignments.filter(x=>x.id!==draft.id);for(const key of Object.keys(next.homework.marks))if(key.startsWith(draft.id+'|'))delete next.homework.marks[key];persist(next);return}
}
function homeworkSubmit(form){
 if(form.id==='homework-mark-form'){const f=new FormData(form),next=deep(book),key=draft.aid+'|'+draft.sid,mark={status:String(f.get('status')),raw:String(f.get('raw')||'').trim(),note:String(f.get('note')||'').trim()};next.homework.marks[key]=mark;persist(next);return true}
 if(form.id==='homework-assignment-form'){const f=new FormData(form),next=deep(book),item={id:draft.id,subject:draft.existing?draft.subject:String(f.get('subject')),date:String(f.get('date')),label:String(f.get('label')||'').trim(),title:String(f.get('title')||'').trim(),source:String(f.get('source')||'').trim(),page:f.get('page')?Number(f.get('page')):null};if(draft.existing){const index=next.homework.assignments.findIndex(x=>x.id===item.id);if(index<0)throw Error('找不到作业项目');next.homework.assignments[index]={...next.homework.assignments[index],...item}}else next.homework.assignments.push(item);persist(next);return true}
 return false;
}
