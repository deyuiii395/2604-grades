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
function homeworkAssignments(){return [...homework().assignments].filter(a=>homeworkSubject==='全部'||a.subject===homeworkSubject).sort((a,b)=>a.date.localeCompare(b.date)||a.subject.localeCompare(b.subject)||a.label.localeCompare(b.label,'zh-CN'))}
function homeworkMark(aid,sid){return homework().marks[aid+'|'+sid]||{status:'unrecorded',raw:'',note:''}}
function homeworkCount(sid,subject){const selected=homework().assignments.filter(a=>!a.referenceOnly&&(subject==='全部'||a.subject===subject));return selected.reduce((n,a)=>{const status=homeworkMark(a.id,sid).status;if(status==='excellent')n.excellent++;else if(status==='missing')n.missing++;else if(status==='review')n.review++;return n},{excellent:0,missing:0,review:0})}
function homeworkStatusTag(status){return `<span class="hw-status hw-${status}">${HOMEWORK_STATUSES[status]}</span>`}
function homeworkView(){
 const all=homework().assignments,selected=homeworkAssignments(),students=book.students.filter(s=>(s.name+s.id).includes(homeworkSearch)),st=book.students.find(s=>s.id===homeworkStudentId)||book.students[0],totals=book.students.reduce((n,s)=>{const c=homeworkCount(s.id,homeworkSubject);n.excellent+=c.excellent;n.missing+=c.missing;n.review+=c.review;return n},{excellent:0,missing:0,review:0});
 const filters=`<label class="hw-filter">学科 <select id="homework-subject"><option>全部</option>${HOMEWORK_SUBJECTS.map(s=>`<option ${homeworkSubject===s?'selected':''}>${s}</option>`).join('')}</select></label>`;
 const summary=`<div class="metrics hw-metrics">${metric('登记项目',selected.length,homeworkSubject==='全部'?'全部学科':'当前学科')}${metric('优秀记录',totals.excellent,'逐次记录合计')}${metric('缺交记录',totals.missing,'可点开核对具体日期')}${metric('待核记录',totals.review,'不计入优秀或缺交')}</div>`;
 const list=card(head('按学生查看',filters)+`<p class="muted">次数由逐次状态自动计算。待核、未登记以及标注“分数核对”的项目不计入汇总。</p><input id="homework-search" type="search" aria-label="搜索学生作业" placeholder="搜索姓名或学号…" value="${esc(homeworkSearch)}"><div class="tablewrap"><table><thead><tr><th>学号</th><th>姓名</th><th>优秀</th><th>缺交</th><th>待核</th><th>明细</th></tr></thead><tbody>${students.map(s=>{const c=homeworkCount(s.id,homeworkSubject);return `<tr><td>${esc(s.id)}</td><td>${esc(s.name)}</td><td>${c.excellent}</td><td><strong>${c.missing}</strong></td><td>${c.review}</td><td>${button('查看','hw-student:'+encodeURIComponent(s.id),'linkbutton')}</td></tr>`}).join('')||'<tr><td colspan="6">没有匹配的学生</td></tr>'}</tbody></table></div>`);
 let detail=card(head('逐次明细',st?`<select id="homework-student" aria-label="选择作业学生">${book.students.map(s=>`<option value="${esc(s.id)}" ${st.id===s.id?'selected':''}>${esc(s.id)} · ${esc(s.name)}</option>`).join('')}</select>`:'')+(st?(()=>{const c=homeworkCount(st.id,homeworkSubject),missing=selected.filter(a=>!a.referenceOnly&&homeworkMark(a.id,st.id).status==='missing');return `<div class="hw-person"><b>${esc(st.name)}</b><span>优秀 ${c.excellent} 次 · 缺交 ${c.missing} 次 · 待核 ${c.review} 次</span></div><div class="hw-missing-list"><h4>缺交的具体记录</h4>${missing.length?`<ol>${missing.map(a=>{const mark=homeworkMark(a.id,st.id);return `<li><span>${esc(a.date)} · ${esc(a.subject)} · ${esc(a.label)} · ${esc(a.title)}${a.source?`<small>来源：${esc(a.source)}${a.page?' 第'+a.page+'页':''}</small>`:''}${mark.raw?`<small>统计标记：${esc(mark.raw)}</small>`:''}</span>${button('修改','hw-mark:'+encodeURIComponent(a.id)+':'+encodeURIComponent(st.id),'linkbutton')}</li>`}).join('')}</ol>`:'<p class="muted">当前筛选范围没有缺交记录。</p>'}</div><div class="tablewrap"><table><thead><tr><th>日期／次数</th><th>学科与作业</th><th>状态</th><th>统计标记／备注</th><th>来源</th><th>操作</th></tr></thead><tbody>${selected.map(a=>{const m=homeworkMark(a.id,st.id);return `<tr><td>${esc(a.date)}<small>${esc(a.label)}</small></td><td>${esc(a.subject)}<small>${esc(a.title)}</small></td><td>${homeworkStatusTag(m.status)}</td><td>${esc(m.raw||'—')}${m.note?`<small>${esc(m.note)}</small>`:''}</td><td>${a.source?`${esc(a.source)}${a.page?' · 第'+a.page+'页':''}`:'—'}</td><td>${button('修改','hw-mark:'+encodeURIComponent(a.id)+':'+encodeURIComponent(st.id),'linkbutton')}</td></tr>`}).join('')||'<tr><td colspan="6">暂无作业项目。可新增项目或导入逐次记录。</td></tr>'}</tbody></table></div>`})():'<p>请先导入学生名册或作业记录。</p>'));
 const assignments=card(head('作业项目',button('新增作业项目','hw-add-assignment'))+`<p class="muted">每个项目对应一次作业登记。可改日期、标题与来源；学生状态在逐次明细中修改。</p><div class="tablewrap"><table><thead><tr><th>日期</th><th>学科</th><th>作业</th><th>优秀</th><th>缺交</th><th>来源</th><th>操作</th></tr></thead><tbody>${selected.map(a=>{const counts=a.referenceOnly?{excellent:'—',missing:'—'}:book.students.reduce((n,s)=>{const status=homeworkMark(a.id,s.id).status;if(status==='excellent')n.excellent++;if(status==='missing')n.missing++;return n},{excellent:0,missing:0});return `<tr><td>${esc(a.date)}<small>${esc(a.label)}</small></td><td>${esc(a.subject)}</td><td>${esc(a.title)}</td><td>${counts.excellent}</td><td>${counts.missing}</td><td>${esc(a.source||'—')}${a.page?' · 第'+a.page+'页':''}</td><td>${button('编辑','hw-assignment:'+encodeURIComponent(a.id),'linkbutton')}</td></tr>`}).join('')||'<tr><td colspan="7">暂无项目</td></tr>'}</tbody></table></div>`);
 return `<div class="notice">对作业记录的修改保存在当前浏览器。换设备时，可在“数据管理”下载和恢复完整备份。</div><div class="hw-toolbar">${button('导入逐次记录 JSON','hw-import')}${button('新增作业项目','hw-add-assignment','primary')}<span class="muted">已存 ${all.length} 项 · ${book.students.length} 位学生</span></div>${summary}${list}${detail}<details class="card hw-assignments"><summary>查看和编辑作业项目（${selected.length}）</summary>${assignments}</details>`;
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
 if(a.startsWith('hw-student:')){homeworkStudentId=decodeURIComponent(a.slice(11));render();return}
 if(a.startsWith('hw-mark:')){const [aid,sid]=a.slice(8).split(':').map(decodeURIComponent);homeworkOpenMark(aid,sid);return}
 if(a==='hw-delete-assignment'){if(!draft?.existing)return;if(!confirm('确定删除这次作业及所有学生在这次作业的记录吗？请先下载备份。'))return;const next=deep(book);next.homework.assignments=next.homework.assignments.filter(x=>x.id!==draft.id);for(const key of Object.keys(next.homework.marks))if(key.startsWith(draft.id+'|'))delete next.homework.marks[key];persist(next);return}
}
function homeworkSubmit(form){
 if(form.id==='homework-mark-form'){const f=new FormData(form),next=deep(book),key=draft.aid+'|'+draft.sid,mark={status:String(f.get('status')),raw:String(f.get('raw')||'').trim(),note:String(f.get('note')||'').trim()};next.homework.marks[key]=mark;persist(next);return true}
 if(form.id==='homework-assignment-form'){const f=new FormData(form),next=deep(book),item={id:draft.id,subject:draft.existing?draft.subject:String(f.get('subject')),date:String(f.get('date')),label:String(f.get('label')||'').trim(),title:String(f.get('title')||'').trim(),source:String(f.get('source')||'').trim(),page:f.get('page')?Number(f.get('page')):null};if(draft.existing){const index=next.homework.assignments.findIndex(x=>x.id===item.id);if(index<0)throw Error('找不到作业项目');next.homework.assignments[index]={...next.homework.assignments[index],...item}}else next.homework.assignments.push(item);persist(next);return true}
 return false;
}
