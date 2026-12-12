(()=>{'use strict';
const KEY='ming-grades-2604-v1',CORE=['语文','数学','英语'],EXTRA=['道德与法治','历史','地理','生物'],ALL=[...CORE,...EXTRA],EMPTY=()=>({students:[],exams:[],scores:{},homework:{assignments:[],marks:{}}});
let book=EMPTY(),view='overview',examId='',studentId='',search='',draft=null,modal='',notice='',storageOK=true,demo=false,homeworkSubject='全部',homeworkStudentId='',homeworkSearch='';
let scoreOrder='total';
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),fmt=n=>n==null?'—':Number(n).toFixed(1),avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null,subj=e=>e.kind==='期末'?ALL:CORE,uid=()=>globalThis.crypto?.randomUUID?.()||String(Date.now())+Math.random().toString(16).slice(2),deep=x=>JSON.parse(JSON.stringify(x));
function validate(b){if(!b||!Array.isArray(b.students)||!Array.isArray(b.exams)||!b.scores||typeof b.scores!=='object'||Array.isArray(b.scores))throw Error('备份数据格式不正确');if(b.students.length>500||b.exams.length>100)throw Error('最多支持500位学生和100场考试');for(const list of [b.students,b.exams]){const ids=new Set();for(const x of list){if(!x||typeof x.id!=='string'||!x.id.trim()||x.id.length>80||['__proto__','constructor','prototype'].includes(x.id)||typeof x.name!=='string'||!x.name.trim()||x.name.length>80||ids.has(x.id))throw Error('学号或考试编号重复、为空或无效');ids.add(x.id)}}for(const e of b.exams){if(e.order!==undefined&&(!Number.isInteger(e.order)||e.order<1||e.order>1000))throw Error('考试顺序无效');if(!['平时','期中','期末'].includes(e.kind)||!/^\d{4}-\d{2}-\d{2}$/.test(e.date)||!Number.isFinite(Date.parse(e.date)))throw Error('考试类型或日期无效');for(const s of subj(e))if(!Number.isFinite(e.max?.[s])||e.max[s]<=0||e.max[s]>1000)throw Error('满分应为1至1000之间的数值')}for(const [eid,rows] of Object.entries(b.scores)){const e=b.exams.find(x=>x.id===eid);if(!e||!rows||typeof rows!=='object')throw Error('成绩对应的考试不存在');for(const [sid,scores] of Object.entries(rows)){if(!b.students.some(x=>x.id===sid)||!scores||typeof scores!=='object')throw Error('成绩对应的学生不存在');for(const [s,v] of Object.entries(scores))if(!subj(e).includes(s)||v!==null&&(!Number.isFinite(v)||v<0||v>e.max[s]))throw Error('存在超出满分范围或科目不匹配的成绩')}}validateExamItems(b);validateExamGrades(b)}
function normalizeOrders(b){b.exams.sort((a,c)=>((a.order??9999)-(c.order??9999))||a.date.localeCompare(c.date)||a.name.localeCompare(c.name));b.exams.forEach((e,i)=>e.order=i+1)}
function persist(next){validate(next);validateHomework(next);normalizeOrders(next);if(!demo){if(!storageOK)throw Error('当前浏览器禁止本地存储；请更换浏览器或允许本地文件存储');localStorage.setItem(KEY,JSON.stringify(next))}book=next;notice=demo?'演示数据只在当前页面有效，没有保存':'已保存在当前浏览器 · '+new Date().toLocaleTimeString('zh-CN');modal='';render()}
function publishedBook(includeRelease=false){
 const source=document.getElementById('published-book');
 const published=source ? JSON.parse(source.textContent) : EMPTY();
 if(!includeRelease)delete published.homeworkRelease;
 return published;
}
function init(){
 try{
  const saved=localStorage.getItem(KEY);
  const candidate=saved===null ? publishedBook() : JSON.parse(saved);
  validate(candidate);
  validateHomework(candidate);
  normalizeOrders(candidate);
  book=candidate;
  if (saved !== null) {
   try {
    const updated = mergePublishedExams(candidate, publishedBook());
    if (updated) {
     validate(updated);
     localStorage.setItem(KEY, JSON.stringify(updated));
     book=updated;
     notice='已补入网站发布的考试成绩，本机已有的分数和作业记录已保留。';
    }
   } catch (err) {
    notice='仍在使用本机记录，未能合并网站成绩：'+err.message;
   }
   try {
    const updated = mergePublishedHomework(book, publishedBook(true));
    if(updated){
     validate(updated);
     validateHomework(updated);
     localStorage.setItem(KEY, JSON.stringify(updated));
     book=updated;
     notice=[notice,'已补入网站发布的作业记录。'].filter(Boolean).join(' ');
    }
   } catch (err) {
    notice=[notice,'未能合并网站作业：'+err.message].filter(Boolean).join(' ');
   }
  }
 }catch(err){
  storageOK=false;
  notice='读取学情记录失败：'+err.message;
 }
 examId=sorted().at(-1)?.id||'';
 studentId=book.students[0]?.id||'';
 render();
}
function sorted(){return [...book.exams].sort((a,b)=>((a.order??9999)-(b.order??9999))||a.date.localeCompare(b.date)||a.name.localeCompare(b.name))}function exam(){return book.exams.find(e=>e.id===examId)||sorted().at(-1)}function sortedStudents(){return [...book.students].sort((a,b)=>a.name.localeCompare(b.name,'zh-CN')||a.id.localeCompare(b.id,'zh-CN',{numeric:true}))}function student(){return book.students.find(s=>s.id===studentId)||sortedStudents()[0]}function score(e,id,s){return book.scores[e.id]?.[id]?.[s]??null}function total(e,id,ss=CORE){if(!e)return null;const values=ss.map(s=>score(e,id,s));return values.every(v=>typeof v==='number')?values.reduce((a,b)=>a+b,0):null}function rate(e,id){const t=total(e,id);return t==null?null:t/CORE.reduce((a,s)=>a+e.max[s],0)*100}function nvals(e,s){return book.students.map(st=>score(e,st.id,s)).filter(v=>typeof v==='number')}
function button(label,action,cls=''){return `<button type="button" data-action="${action}" class="${cls}">${label}</button>`}function badge(t){return `<span class="badge">${t}</span>`}function card(content,cls=''){return `<section class="card ${cls}">${content}</section>`}function head(title,side=''){return `<div class="sectionhead"><h3>${title}</h3>${side}</div>`}function metric(label,val,detail){return `<article class="metric"><span>${label}</span><strong>${val}</strong><small>${detail}</small></article>`}
function lineChart(points){if(!points.some(p=>p.value!==null))return '<div class="chartempty">录入成绩后，这里将出现成长曲线</div>';const x=i=>45+i*575/Math.max(points.length-1,1),y=v=>190-v*1.55;let lines='';for(let i=1;i<points.length;i++)if(points[i].value!==null&&points[i-1].value!==null)lines+=`<line x1="${x(i-1)}" y1="${y(points[i-1].value)}" x2="${x(i)}" y2="${y(points[i].value)}" stroke="#278674" stroke-width="3"/>`;return `<div class="chart"><svg viewBox="0 0 660 245" role="img" aria-label="三科得分率折线图">${[0,25,50,75,100].map(v=>`<line x1="37" y1="${y(v)}" x2="635" y2="${y(v)}" stroke="#e4ece7" stroke-dasharray="4 5"/><text x="3" y="${y(v)+4}" font-size="10" fill="#82978c">${v}%</text>`).join('')}${lines}${points.map((p,i)=>`<g><title>${esc(p.label)} ${esc(p.date||'')}：${p.value==null?'无完整三科成绩':fmt(p.value)+'%'}</title>${p.value!==null?`<circle cx="${x(i)}" cy="${y(p.value)}" r="5" fill="white" stroke="#278674" stroke-width="3"/><text x="${x(i)}" y="${y(p.value)-11}" text-anchor="middle" font-size="10" fill="#278674">${fmt(p.value)}%</text>`:''}<text x="${x(i)}" y="212" text-anchor="${i===0?'start':i===points.length-1?'end':'middle'}" font-size="10" fill="#81938a">${esc((p.date||'').slice(5))}</text><text x="${x(i)}" y="230" text-anchor="${i===0?'start':i===points.length-1?'end':'middle'}" font-size="10" fill="#81938a">${esc(p.label.slice(0,8))}</text></g>`).join('')}</svg></div>`}
function overview(e) {
 if (!e) return emptyState();
 const totals = book.students.map(student => total(e,student.id)).filter(Number.isFinite);
 const maximum = CORE.reduce((sum,subject) => sum + e.max[subject],0);
 const missing = book.students.length - totals.length;
 const average = avg(totals);
 const summary = card(`<div class="exam-summary-title"><div><h2>${esc(e.name)}</h2><time datetime="${esc(e.date)}">${esc(e.date)}</time></div><div class="actions">${button('查看成绩总表','view-scores','primary')}${button('导入成绩','open-import')}</div></div>
  <div class="exam-summary-metrics">${metric('三科成绩齐全',totals.length+' / '+book.students.length,missing ? missing+' 人成绩未齐' : '名册成绩齐全')}${metric('三科平均分',fmt(average),'满分 '+maximum)}${metric('三科平均得分率',average===null?'—':fmt(average/maximum*100)+'%','按三科齐全成绩统计')}</div>`,'exam-summary');
 const changes = CORE.map(subject => {
   const earlier = previousExam(e,[subject]);
   const comparison = progress(e,earlier,[subject]);
   const count = comparison?.rows.length || 0;
   const down = comparison?.rows.filter(row => row.change < -1e-8).length || 0;
   const values = nvals(e,subject);
   return `<button type="button" class="overview-subject" data-action="detail:${subject}">
    <span><strong>${subject}</strong><small>均分 ${fmt(avg(values))} / ${e.max[subject]} · ${values.length} 份</small></span>
    <span class="overview-change">${count?`<small>${count} 人可比</small><strong>${comparison.improved} 人上升</strong><strong class="detail-down">${down} 人下降</strong>`:'<small>暂无可比成绩</small>'}</span></button>`;
 });
 const trend = card(head('三科平均得分率趋势')+lineChart(sorted().map(item => ({
   label:item.name,date:item.date,value:avg(book.students.map(student => rate(item,student.id)).filter(Number.isFinite))
 }))));
 return summary + card(head('本次学科变化')+'<p class="muted">与上一场同科考试比较得分率。点击科目可查进步、退步和历次成绩。</p><div class="overview-subjects">'+changes.join('')+'</div>') +
  trend + progressCard('三科总成绩',progress(e,previousExam(e,CORE),CORE));
}
function studyAdviceDialog() {
 return `<dialog id="study-advice" class="dialog study-dialog" aria-labelledby="study-advice-title">
  <div class="sectionhead"><div><p id="advice-exam"></p><h2 id="study-advice-title"></h2></div>
   <button type="button" autofocus data-action="close-advice">关闭</button></div>
  <p class="advice-method">按本场语数英总分取最接近的5位同学，边界上距离相同者一并计入。</p>
  <dl><dt>同分段对比</dt><dd class="advice-comparison" data-advice="comparison"></dd>
   <dd id="advice-peer-table" hidden></dd>
   <dt>优势</dt><dd data-advice="strength"></dd>
   <dt>薄弱与不足</dt><dd data-advice="weakness"></dd>
   <dt>学习建议</dt><dd data-advice="next"></dd><dd id="advice-question-link" hidden></dd></dl>
 </dialog>`;
}
function showStudyAdvice(id) {
 const person = book.students.find(st => st.id === id);
 const currentExam = exam();
 const dialog = $('#study-advice');
 if (!person || !currentExam || !dialog) return;
 const advice = buildStudyAdvice(book, currentExam, person);
 dialog.querySelector('#advice-exam').textContent = currentExam.name;
 dialog.querySelector('#study-advice-title').textContent = person.name + '的学习建议';
 for (const field of dialog.querySelectorAll('[data-advice]')) {
  const key = field.dataset.advice;
  field.textContent = key === 'comparison' && advice.peerRows ? advice.comparison.split('\n').slice(0,2).join('\n') : advice[key];
 }
 const comparison = dialog.querySelector('#advice-peer-table');
 comparison.hidden = !advice.peerRows;
 if (advice.peerRows) {
  const rows = advice.peerRows.map(({subject,value,average,gap}) => [
   subject,value,adviceNumber(average),
   `<strong class="${gap<0?'detail-down':gap>0?'detail-up':''}">${gap>0?'+':''}${gap}</strong>`
  ]);
  comparison.innerHTML = subjectTable(['科目','本人','同组均分','分差'],rows,'同分段各科分数对比');
 } else comparison.replaceChildren();
 const question = dialog.querySelector('#advice-question-link');
 question.hidden = !advice.question;
 if (advice.question) {
  const {subject,index,label} = advice.question;
  question.innerHTML = button('查看'+esc(subject+label)+'得分','advice-item:'+esc(encodeURIComponent(id))+':'+subject+':'+index,'textbutton');
 } else question.replaceChildren();
 dialog.showModal();
}
function scoreMark(exam, student, subject) {
 const value = score(exam,student.id,subject);
 const grade = gradeFor(exam,subject,value);
 return `${value ?? '—'}${grade !== '—' ? `<small class="grade-label">${grade}</small>` : ''}`;
}

function scoreAdviceButton(student) {
 return `<button type="button" class="linkbutton advice-link" aria-label="查看${esc(student.name)}的学习建议" aria-haspopup="dialog" data-action="advice:${esc(encodeURIComponent(student.id))}">查看建议</button>`;
}

function scores(exam) {
 if (!exam) return emptyState();
 const subjects = subj(exam);
 const sortBy = subjects.includes(scoreOrder) ? scoreOrder : 'total';
 const ranked = sortedStudents().map(student => ({student, sum: total(exam,student.id)}))
   .sort((a,b) => (b.sum ?? -Infinity) - (a.sum ?? -Infinity));
 let lastTotal = null, rank = 0;
 const rows = ranked.map(({student,sum},i) => {
   if (sum!==null && sum!==lastTotal) {rank=i+1;lastTotal=sum;}
   return {student,sum,rank:sum===null?'—':rank};
 }).filter(({student}) => (student.name+student.id).includes(search.trim()));
 if (sortBy !== 'total') {
   rows.sort((a,b) => (score(exam,b.student.id,sortBy) ?? -1) - (score(exam,a.student.id,sortBy) ?? -1));
 }
 const sortOptions = [['total','三科总分'],...subjects.map(subject=>[subject,subject])];
 const sortedColumn = key => key===sortBy?' aria-sort="descending"':'';
 const nameButton = student => button(esc(student.name),'student:'+esc(encodeURIComponent(student.id)),'linkbutton');
 const finals = exam.kind==='期末';
 const desktop = `<div class="tablewrap score-desktop"><table><thead><tr><th>总排名</th><th>学号</th><th>姓名</th>
  ${subjects.map(subject => `<th${sortedColumn(subject)}>${button(subject,'detail:'+subject,'linkbutton')}<small> / ${exam.max[subject]}</small></th>`).join('')}
  <th${sortedColumn('total')}>三科总分</th>${finals?'<th>七科总分</th>':''}<th>学习建议</th></tr></thead><tbody>
  ${rows.map(({student,sum,rank}) => `<tr><td>${rank}</td><td>${esc(student.id)}</td><td>${nameButton(student)}</td>
    ${subjects.map(subject=>'<td>'+scoreMark(exam,student,subject)+'</td>').join('')}<td><b>${fmt(sum)}</b></td>
    ${finals?`<td>${fmt(total(exam,student.id,ALL))}</td>`:''}<td>${scoreAdviceButton(student)}</td></tr>`).join('')}</tbody></table></div>`;
 const mobile = `<ul class="score-mobile" aria-label="学生成绩">${rows.map(({student,sum,rank}) => `<li>
   <div class="score-person"><span class="score-rank" aria-label="${rank==='—'?'三科成绩未齐':('总排名第'+rank+'名')}">${sortBy==='total'?'':'总排 '}${rank}</span>${nameButton(student)}
   <span class="score-total"><small>三科总分</small> <b>${fmt(sum)}</b></span></div>
   <div class="score-subjects">${CORE.map(subject=>`<span${sortBy===subject?' class="score-sorted"':''}><small>${subject}</small><strong>${scoreMark(exam,student,subject)}</strong></span>`).join('')}</div>
   ${finals?`<details class="score-extras" ${EXTRA.includes(sortBy)?'open':''}><summary>小四门 · 七科总分 ${fmt(total(exam,student.id,ALL))}</summary><div class="score-subjects">${EXTRA.map(subject=>`<span${sortBy===subject?' class="score-sorted"':''}><small>${subject}</small><strong>${scoreMark(exam,student,subject)}</strong></span>`).join('')}</div></details>`:''}
   <div class="score-row-actions"><details><summary>学号</summary><small>${esc(student.id)}</small></details>${scoreAdviceButton(student)}</div>
 </li>`).join('')}</ul>`;
 return card(`<div class="score-toolbar"><div class="score-filters"><input id="search" type="search" aria-label="查找学生" placeholder="搜索姓名或学号…" value="${esc(search)}">
  <label>排序<select id="score-order" aria-label="按成绩从高到低排序">${sortOptions.map(([key,label])=>`<option value="${key}" ${key===sortBy?'selected':''}>${label}</option>`).join('')}</select></label></div>
  <div class="actions">${button('导入成绩','open-import')}${button('编辑成绩','open-scores')}${button('等第设置','grade-exam:'+esc(encodeURIComponent(exam.id)))}</div></div>
  <details class="score-rules"><summary>排序、总排名与等第说明</summary><p>按所选列从高到低排列，空白排在该列末尾。总排名按三科总分计算，同分并列，三科未齐显示“—”。实际 0 分照常计入。</p><p>${gradeSummary(exam)}</p></details>
  ${rows.length?desktop+mobile:'<p class="muted">没有匹配的学生。</p>'}`,'scores-panel') + studyAdviceDialog();
}
function previousExam(e,subjects){const list=sorted(),index=list.findIndex(item=>item.id===e.id);return index<1?null:list.slice(0,index).reverse().find(item=>subjects.every(subject=>subj(item).includes(subject)))||null}
function progress(e,previous,subjects){if(!e||!previous)return null;const maximum=exam=>subjects.reduce((sum,subject)=>sum+exam.max[subject],0),rows=book.students.map(student=>{const now=subjects.map(subject=>score(e,student.id,subject)),before=subjects.map(subject=>score(previous,student.id,subject));if([...now,...before].some(value=>value===null))return null;const currentRate=now.reduce((a,b)=>a+b,0)/maximum(e)*100,previousRate=before.reduce((a,b)=>a+b,0)/maximum(previous)*100;return {student,currentRate,previousRate,change:currentRate-previousRate}}).filter(Boolean),gain=rows.filter(row=>row.change>1e-8).sort((a,b)=>b.change-a.change||a.previousRate-b.previousRate||a.student.id.localeCompare(b.student.id,'zh-CN',{numeric:true}));return {previous,rows,improved:gain.length,average:avg(rows.map(row=>row.change)),stars:gain.slice(0,10)}}
function progressCard(title,result){if(!result)return card(head(title,badge('进步之星 · 最多10人'))+'<p class="muted">暂无可比较的上一场同科考试。</p>','star-card');if(!result.rows.length)return card(head(title,badge('进步之星 · 最多10人'))+`<p class="muted">与“${esc(result.previous.name)}”相比，暂无两次成绩均完整的学生。</p>`,'star-card');return card(head(title,badge('进步之星 · 最多10人'))+`<p class="muted">对比：${esc(result.previous.name)} → 本次 · 有效对比 ${result.rows.length} 人</p>${result.stars.length?`<div class="star-list">${result.stars.map(row=>`<span class="star-chip"><b>${esc(row.student.name)}</b><small>+${fmt(row.change)} 个百分点</small></span>`).join('')}</div>`:'<p class="star-empty">本次暂无得分率提高的学生</p>'}<div class="star-summary">进步 ${result.improved} / ${result.rows.length} 人 · 进步之星 ${result.stars.length} 人 · 可比学生平均变化 ${signed(result.average,' 个百分点')}</div>`,'star-card')}

function normalCdf(z){const x=Math.abs(z)/Math.SQRT2,t=1/(1+0.3275911*x),erf=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-0.284496736)*t+0.254829592)*t*Math.exp(-x*x);return (1+(z<0?-erf:erf))/2}
function distributionChart(maximum,bins,mean,sd,normal,domain,sampleSize){const left=46,right=566,bottom=194,top=20,width=right-left,height=bottom-top,x=value=>left+value/maximum*width,curve=normal&&domain>1e-9?Array.from({length:81},(_,i)=>{const center=maximum*i/80,lower=Math.max(0,center-10),upper=Math.min(maximum,center+10);return {center,count:sampleSize*(normalCdf((upper-mean)/sd)-normalCdf((lower-mean)/sd))/domain}}):[],peak=Math.max(1,...bins.map(bin=>bin.observed),...curve.map(point=>point.count)),y=count=>bottom-Math.max(0,count)/peak*height,tickStep=maximum<=200?20:Math.ceil(maximum/5/20)*20,ticks=[];for(let value=0;value<maximum;value+=tickStep)ticks.push(value);ticks.push(maximum);return `<div class="distribution-chart"><svg viewBox="0 0 600 245" role="img" aria-label="20分区间实际人数柱状图${curve.length?'与正态参考曲线':''}"><title>成绩分布：每20分一档</title><line x1="${left}" y1="${bottom}" x2="${right}" y2="${bottom}" stroke="#9aac9e"/>${bins.map((bin,i)=>{const start=x(i*20),end=x(Math.min(maximum,(i+1)*20)),gap=Math.min(4,(end-start)*.15);return `<rect x="${start+gap/2}" y="${y(bin.observed)}" width="${Math.max(1,end-start-gap)}" height="${bottom-y(bin.observed)}" fill="#78ad96" rx="3"><title>${esc(bin.label)}：${bin.observed} 人</title></rect>`}).join('')}${curve.length?`<path d="${curve.map((point,i)=>`${i?'L':'M'}${x(point.center).toFixed(1)},${y(point.count).toFixed(1)}`).join(' ')}" fill="none" stroke="#d58d55" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`:''}${ticks.map(value=>`<g><line x1="${x(value)}" y1="${bottom}" x2="${x(value)}" y2="${bottom+5}" stroke="#9aac9e"/><text x="${x(value)}" y="${bottom+21}" text-anchor="${value===0?'start':value===maximum?'end':'middle'}" font-size="10" fill="#718477">${value}</text></g>`).join('')}<text x="${left}" y="12" font-size="10" fill="#718477">人数</text><text x="${right}" y="${bottom+38}" text-anchor="end" font-size="10" fill="#718477">分数</text></svg><div class="distribution-legend"><span><i class="observed-key"></i>实际人数</span>${curve.length?'<span><i class="normal-key"></i>正态参考</span>':''}</div></div>`}
function distributionTable(maximum,values){const count=Math.ceil(maximum/20),mean=avg(values),sd=mean===null?null:Math.sqrt(avg(values.map(value=>(value-mean)**2))),normal=values.length>=10&&sd>1e-9,domain=normal?normalCdf((maximum-mean)/sd)-normalCdf(-mean/sd):0,bins=Array.from({length:count},(_,i)=>{const lower=i*20,upper=Math.min(maximum,lower+20),observed=values.filter(value=>value>=lower&&(i===count-1?value<=upper:value<upper)).length,expected=normal&&domain>1e-9?values.length*(normalCdf((upper-mean)/sd)-normalCdf((lower-mean)/sd))/domain:null;return {label:`${lower}–${i===count-1?'':'<'}${upper}`,observed,expected}});return `<h4>成绩分布（每20分一档）</h4>${distributionChart(maximum,bins,mean,sd,normal,domain,values.length)}<div class="tablewrap distribution-wrap"><table class="distribution-table"><caption>20分区间明细</caption><thead><tr><th>分数区间</th><th>实际人数</th><th>占比</th><th>正态参考人数</th></tr></thead><tbody>${bins.map(bin=>`<tr><td>${bin.label.replace('<','&lt;')}</td><td>${bin.observed} 人</td><td>${values.length?fmt(bin.observed/values.length*100)+'%':'—'}</td><td>${bin.expected===null?'—':fmt(Math.max(0,bin.expected))}</td></tr>`).join('')}</tbody></table></div><p class="muted">有效 ${values.length} 人 · 未录入/缺考 ${book.students.length-values.length} 人 · 均分 ${fmt(mean)} · 标准差 ${fmt(sd)}。区间左闭右开，末档包含满分。${normal?'正态参考人数按本次均分和标准差估算，仅供对照，不代表成绩服从正态分布。':'有效成绩少于 10 份或标准差为 0 时，不显示正态参考人数。'}</p>`}
function subjectCard(e,s){const vals=nvals(e,s),average=avg(vals),comp=progress(e,previousExam(e,[s]),[s]),excellent=CORE.includes(s)?vals.filter(v=>gradeFor(e,s,v)==='优秀'):vals.filter(v=>v/e.max[s]>=.85);return card(head(s,badge('满分 '+e.max[s]))+`<div class="big">${fmt(average)}<small> 平均分</small></div><div class="mini"><span>及格率 <b>${vals.length?fmt(vals.filter(v=>v/e.max[s]>=.6).length/vals.length*100)+'%':'—'}</b></span><span>优秀率 <b>${vals.length?fmt(excellent.length/vals.length*100)+'%':'—'}</b></span></div>${CORE.includes(s)?gradeDistribution(e,s,vals):distributionTable(e.max[s],vals)}${progressCard(s,comp)}`)}
function subjectsView(e){if(!e)return emptyState();const totalProgress=progress(e,previousExam(e,CORE),CORE);return `${subjectMenu(subj(e))}<div class="notice">${gradeSummary(e)} 进步与退步按前后两次得分率比较。及格参考线为 60%。</div><div class="star-grid">${progressCard('三科总成绩',totalProgress)}${e.kind==='期末'?progressCard('七科总成绩',progress(e,previousExam(e,ALL),ALL)):''}</div><div class="core-subject-scroll" role="region" aria-label="语文数学英语三科分析" tabindex="0"><div class="subjectgrid core-subjectgrid">${CORE.map(s=>subjectCard(e,s)).join('')}</div></div>${e.kind==='期末'?`<h3 class="extra-subject-heading">期末小四门</h3><div class="subjectgrid extra-subjectgrid">${EXTRA.map(s=>subjectCard(e,s)).join('')}</div>`:''}`}
function signed(v,suffix='%'){return v===null?'—':(v>0?'+':'')+fmt(v)+suffix}

function studentHistory(selected, person, exams) {
 const rows = [...exams].reverse().map(item => {
  const current = selected?.id === item.id;
  const title = current ? `<strong class="history-current">${esc(item.name)}</strong>` :
   button(esc(item.name),'student-exam:'+esc(encodeURIComponent(item.id)),'linkbutton');
  const sum = total(item,person.id), percentage = rate(item,person.id);
  return [title+`<small>${esc(item.date)}</small>`,...CORE.map(subject=>{
   const value = score(item,person.id,subject);
   return value===null?'—':`${value}<small>/ ${item.max[subject]}</small>`;
  }),sum===null?'—':`<b>${fmt(sum)}</b><small>${fmt(percentage)}%</small>`];
 });
 const content = rows.length ? '<p class="muted">点击考试名称，可切换下方的个人分析。</p>' +
  subjectTable(['考试','语文','数学','英语','三科总分'],rows,'个人历次成绩')
  : '<p>暂无考试记录。</p>';
 return card(head('历次成绩',selected?button('看个人分析','jump-student-analysis','textbutton'):'')+content,'student-history');
}

function studentAnalysis(selected, person, exams) {
 if (!selected) return '';
 const earlier = exams.slice(0,exams.findIndex(item => item.id === selected.id)).reverse();
 const data = subj(selected).map(subject => {
  const value = score(selected,person.id,subject);
  const previous = earlier.find(item => subj(item).includes(subject) && score(item,person.id,subject)!==null);
  const priorValue = previous ? score(previous,person.id,subject) : null;
  const percentage = value===null ? null : value/selected.max[subject]*100;
  const change = percentage===null || priorValue===null ? null : percentage-priorValue/previous.max[subject]*100;
  return {subject,value,previous,priorValue,percentage,change};
 });
 const changes = data.filter(row=>row.change!==null && Math.abs(row.change)>=.05).sort((a,b)=>b.change-a.change);
 const first = changes[0], last = changes.at(-1);
 const summary = [
  first?.change>0 ? `${first.subject}上升最多（+${fmt(first.change)} 个百分点）` : '',
  last?.change<0 ? `${last.subject}下降最多（−${fmt(-last.change)} 个百分点）` : ''
 ].filter(Boolean).join('，');
 const tiles = data.map(({subject,value,previous,priorValue,percentage,change}) => {
  const grade = gradeFor(selected,subject,value);
  const comparable = change===null ? (value===null?'本场暂无该科成绩。':'暂无更早的同科成绩可比较。')
   : `较${esc(previous.name)} <strong class="${change<-.05?'detail-down':change>=.05?'detail-up':''}">${Math.abs(change)<.05?'持平':signed(change,' 个百分点')}</strong><small>上次 ${priorValue} / ${previous.max[subject]} 分</small>`;
  const canOpen = value!==null && Array.isArray(selected.items?.[subject]?.scores?.[person.id]);
  return `<article class="personal-subject"><h4>${subject}</h4>
   <p><strong>${value??'—'}</strong> / ${selected.max[subject]} 分${grade==='—'?'':` <span class="grade-label">${grade}</span>`}</p>
   ${percentage===null?'':`<p>得分率 ${fmt(percentage)}%</p>`}<p class="student-comparison">${comparable}</p>
   ${canOpen?button('查看试题得分','student-items:'+subject+':'+esc(encodeURIComponent(person.id)),'linkbutton'):''}</article>`;
 });
 return `<section class="card" id="student-analysis" tabindex="-1">${head('个人分析',esc(selected.name))}
  <p class="muted">每科与本人最近一次有该科成绩的考试比较，变化按得分率计算。</p>
  ${summary?`<p class="student-change-summary">${summary}。</p>`:''}<div class="personal-subjects">${tiles.join('')}</div></section>`;
}

function studentsView(selected) {
 const person = student();
 if (!person) return emptyState('暂无学生档案','先在数据管理中导入学号名册，再导入成绩。');
 const exams = sorted();
 const options = sortedStudents().map(item=>`<option value="${esc(item.id)}" ${person.id===item.id?'selected':''}>${esc(item.id)} · ${esc(item.name)}</option>`).join('');
 const trend = exams.length ? card(head('历次三科得分率趋势') + lineChart(exams.map(item=>({
  label:item.name,date:item.date,value:rate(item,person.id)
 })))) : '';
 return `<div class="student-screen"><div class="student-header">
   <div><h2 id="student-profile" tabindex="-1">${esc(person.name)}</h2><small>学号 ${esc(person.id)}</small></div>
   <select id="student-select" aria-label="切换学生">${options}</select>
   <div class="actions">${button('打印当前学生','print')}${button('批量打印全班（'+book.students.length+'人）','print-all')}</div>
  </div>${studentHistory(selected,person,exams)}${studentAnalysis(selected,person,exams)}${trend}</div>${growthReport(selected,person)}`;
}

function personalReview(e,st){
 if(!e)return '<p class="letter-paragraph">待成绩记录齐备，再回看本次学习中的收获与不足。</p>';
 const list=sorted(),ix=list.findIndex(x=>x.id===e.id),previous=ix>0?list[ix-1]:null;
 const changes=previous?CORE.map(subject=>{const now=score(e,st.id,subject),old=score(previous,st.id,subject);return {subject,change:now===null||old===null?null:now/e.max[subject]*100-old/previous.max[subject]*100}}).filter(d=>d.change!==null):[];
 const drop=changes.filter(d=>d.change<0).sort((a,b)=>a.change-b.change)[0];
 const note=drop?`与“${previous.name}”相比，你的${drop.subject}得分率下降了 ${fmt(-drop.change)} 个百分点。请结合两次试卷的题型与难度，回看这一科的失分原因。`:'请从本次试卷中选出几道值得重做的题，写清失分原因，完成订正，再用同类题检验是否真正掌握。';
 return `<p class="letter-paragraph">${esc(note)}</p><p class="letter-paragraph">接下来，请给自己定下一个具体目标，写明准备怎样做、何时完成。把这封信留好，下一次回顾时，看看哪些行动已经落实。</p>`;
}

function printStudents(all=false){
 document.querySelector('#print-batch')?.remove();
 if(!book.students.length)throw Error('请先导入学生名册。');
 if(all){const batch=document.createElement('div');batch.id='print-batch';batch.innerHTML=sortedStudents().map(st=>growthReport(exam(),st)).join('');document.body.appendChild(batch)}
 try{window.print()}catch(err){document.querySelector('#print-batch')?.remove();throw err}
}
window.addEventListener('afterprint',()=>document.querySelector('#print-batch')?.remove());

function growthReport(e,st){
 const exams=sorted(),chunks=[];if(exams.length)chunks.push(exams.slice(0,5));for(let i=5;i<exams.length;i+=8)chunks.push(exams.slice(i,i+8));if(!chunks.length)chunks.push([]);
 const pages=chunks.length+1;
 const title=name=>`<div class="report-heading"><div class="report-class">2604班 · 明德笃志，博学笃行。</div><h1>${name}</h1><div class="report-identity"><span>姓名：${esc(st.name)}</span><span>学号：${esc(st.id)}</span></div></div>`;
 const foot=page=>`<div class="report-footer"><span>2604，胸怀壮志，青春正炽，无可复制。</span><span>${page} / ${pages}</span></div>`;
 const lines=n=>`<div class="writing-lines" aria-label="手写区域">${'<div></div>'.repeat(n)}</div>`;
 const signature=who=>`<div class="report-signature"><span>${who}签名：________________</span><span>日期：______年____月____日</span></div>`;
 const current=e?`<p class="letter-paragraph">这封信记录了你在“${esc(e.name)}”中的学习情况。请带着试卷读一读，看看已经掌握了什么，还有哪些地方需要再下功夫。</p><table><caption>本次学习记录</caption><thead><tr><th>学科</th><th>成绩 / 满分</th><th>${gradeRule(e).mode==='rate'?'参考等第':'等第'}</th><th>得分率</th></tr></thead><tbody>${CORE.map(subject=>{const v=score(e,st.id,subject);return `<tr><th>${subject}</th><td>${v??'—'} / ${e.max[subject]}</td><td>${gradeFor(e,subject,v)}</td><td>${v===null?'—':fmt(v/e.max[subject]*100)+'%'}</td></tr>`}).join('')}</tbody></table><p class="report-summary">三科总分：${fmt(total(e,st.id))} / ${CORE.reduce((a,subject)=>a+e.max[subject],0)}</p>`:'<p class="letter-paragraph">这封信为你留下一份成长记录。待考试成绩录入后，再一同回顾学习中的收获与不足。</p>';
 const history=group=>`<table class="report-history"><caption>历次学习记录</caption><thead><tr><th>考试</th>${CORE.map(subject=>`<th>${subject}</th>`).join('')}<th>三科总分</th><th>得分率</th></tr></thead><tbody>${group.map(ex=>{const v=rate(ex,st.id);return `<tr><td>${esc(ex.name)}</td>${CORE.map(subject=>`<td>${score(ex,st.id,subject)??'—'}</td>`).join('')}<td>${fmt(total(ex,st.id))}</td><td>${v===null?'—':fmt(v)+'%'}</td></tr>`}).join('')||'<tr><td colspan="6">暂无考试记录</td></tr>'}</tbody></table>`;
 return `<div class="growth-report letter-report" aria-label="成长信打印稿">${chunks.map((group,i)=>`<section class="report-sheet">${title(i?'成长信 · 学习记录续页':'致同学的一封成长信')}${i?'':`<p class="letter-salutation">${esc(st.name)}同学：</p>${current}`}<p class="letter-paragraph">${i?'以下接续你的历次学习记录。':'把这次的记录与自己的过往放在一起，也是一种回顾。'}</p>${history(group)}<p class="report-note">— 表示缺考、未录入或总分不完整。</p>${i===0?personalReview(e,st)+`<p class="letter-paragraph">愿你在每一次认真思考与踏实行动中，逐渐找到适合自己的学习方法。</p><div class="letter-signoff">2604班</div>`:''}${foot(i+1)}</section>`).join('')}<section class="report-sheet reflection-sheet">${title('成长信 · 回信')}<p class="letter-salutation">亲爱的自己：</p><p class="letter-paragraph">回看这次学习，我想记下自己的收获与不足，以及下一阶段愿意付诸行动的目标。</p><div class="reflection-block"><h3>学生反思 · 本次收获与不足</h3>${lines(4)}<h3>写给自己的目标与行动</h3>${lines(4)}${signature('学生')}</div><p class="letter-salutation">尊敬的家长：</p><p class="letter-paragraph">请与孩子一起读完这封信，听听孩子的想法，也写下您的期待与愿意给予的支持。</p><div class="reflection-block"><h3>家长留言</h3>${lines(4)}${signature('家长')}</div>${foot(pages)}</section></div>`;
}

function settings(){return `<div class="two">${card(head('学生名册')+'<p>导入 Excel 名册后，自动读取“作业编号”作为学号、“姓名”作为学生姓名；无需逐个录入。也支持同样列名的 CSV。</p><label class="upload">选择名册 Excel / CSV<input id="roster-file" type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"></label><p class="muted">当前已保存 '+book.students.length+' 位学生。导入只在这个浏览器内处理，不会上传到 GitHub。</p><hr>'+head('备份与恢复')+'<p>换设备、浏览器或网站地址时，用 JSON 备份迁移成绩与作业记录。</p>'+(document.getElementById('published-book')&&!demo?button('载入网站已发布的数据','restore-published'):'')+button('下载完整 JSON 备份','backup')+'<label class="upload">选择 JSON 备份恢复<input id="restore-file" type="file" accept=".json,application/json"></label><p class="muted">恢复会替换当前浏览器的全部成绩与作业记录，请先下载现有备份。</p>')}${card(head('考试顺序')+'<p>按下方顺序显示考试、图表和个人报告。新建考试时按日期插入；同一天或特殊安排可用箭头调整。可在这里统一修改考试名称，不影响成绩。</p><div class="order-list">'+sorted().map((ex,i)=>`<div class="order-row"><span class="order-num">${i+1}</span><span><b>${esc(ex.name)}</b><small>${esc(ex.date)} · ${esc(ex.kind)}</small></span><span class="order-controls">${button('改名','rename-exam:'+encodeURIComponent(ex.id))}${button('等第','grade-exam:'+encodeURIComponent(ex.id))}${button('↑','move-exam:'+encodeURIComponent(ex.id)+':up')}${button('↓','move-exam:'+encodeURIComponent(ex.id)+':down')}</span></div>`).join('')+'</div><hr>'+head('统计规则')+'<p>平时/期中：语文、数学、英语；期末增加道德与法治、历史、地理、生物。</p><p>得分率均按该次试卷满分换算；缺考不作为零分，也不计入平均。</p>'+button('体验虚构示例','demo'))}</div>`}
function emptyState(title='还没有考试',msg='新建考试后即可开始录入与分析。'){return card(`<div class="empty"><div class="emptyicon">✧</div><h3>${title}</h3><p>${msg}</p>${button('新建考试','open-exam','primary')} ${button('导入学号名册','view-settings')} ${button('体验虚构示例','demo')}</div>`)}
function render(){const e=exam();if(view==='subjectDetail'&&e&&!subj(e).includes(detailSubject))detailSubject=subj(e)[0];const names={overview:'学习概览',scores:'成绩总表',subjects:'学科分析',subjectDetail:detailSubject+'分数详情',students:'成长档案',homework:'作业记录',settings:'数据管理'};$('#app').innerHTML=`<div class="shell view-${view} ${['subjects','subjectDetail'].includes(view)?'subject-view':''}"><aside><div class="brand"><img src="data:image/png;base64,${EMBLEM}" alt="2604班金日版班徽"><span>明 · 成长<small>2604 班学情管理</small></span></div><div class="side-label">学习与成长</div><nav>${[['overview','◫'],['scores','▦'],['subjects','◩'],['students','♙'],['homework','▤'],['settings','⚙']].map(([k,icon])=>button(`<span class="navicon">${icon}</span>${names[k]}`,'view-'+k,(view===k||k==='subjects'&&view==='subjectDetail')?'active':'')).join('')}</nav><div class="side-bottom">✦<strong>明德笃志，博学笃行。</strong><p>每一次记录，<br>都是下一步成长的起点。</p>${badge('初一 · 教师管理空间')}</div></aside><main><header><span>2604 班 <em>/</em> ${names[view]}</span><span class="sync">◯ ${demo?'演示模式 · 不写入存储':storageOK?(document.getElementById('published-book')?'已发布班级数据 · 修改仅存本机':'仅保存在当前浏览器'):'本地存储不可用'}</span></header><div class="content"><div class="heading"><div><h1>${names[view]}</h1></div><div class="actions" ${view==='homework'?'hidden':''}><select id="exam-select" ${view==='settings'?'hidden':''} aria-label="选择考试"><option value="" disabled ${!e?'selected':''}>选择考试</option>${sorted().map(ex=>`<option value="${esc(ex.id)}" ${ex.id===e?.id?'selected':''}>${ex.order} · ${esc(ex.name)}（${esc(ex.date)}）</option>`).join('')}</select>${view==='settings'?button('新建考试','open-exam','primary'):''}</div></div>${notice?`<div class="${storageOK?'notice':'error'}" role="status">${esc(notice)}</div>`:''}${demo?`<div class="notice">当前是虚构示例，刷新即消失，不会覆盖真实成绩。${button('返回真实数据','leave-demo')}</div>`:''}${view==='overview'?overview(e):view==='scores'?scores(e):view==='subjects'?subjectsView(e):view==='subjectDetail'?subjectDetailView(e):view==='students'?studentsView(e):view==='homework'?homeworkView():settings()}<footer>2604，胸怀壮志，青春正炽，无可复制。<span>明 · 成长 / 记录每一步</span></footer></div></main></div>${modal?modalView(e):''}`;}
function modalView(e){const titles={exam:'新建考试',grading:'设置本场等第',rename:'修改考试名称',student:'添加学生',scores:'编辑本次成绩',import:'导入考试成绩',restore:'恢复备份','homework-mark':'修改作业记录','homework-assignment':'编辑作业项目','homework-import':'导入逐次记录'};let content='';if(modal==='exam')content=`<form id="exam-form"><label>考试名称<input name="name" required maxlength="80" placeholder="例如：七年级上学期期中检测" value="${esc(draft.name)}"></label><div class="form-two"><label>考试日期<input name="date" required type="date" value="${esc(draft.date)}"></label><label>考试类型<select name="kind" id="kind">${['平时','期中','期末'].map(k=>`<option ${draft.kind===k?'selected':''}>${k}</option>`).join('')}</select></label></div><h4>各科满分（请按实际试卷修改）</h4><div class="maxgrid" id="maxgrid">${maxFields()}</div><button class="primary">创建并保存</button></form>`;
else if(modal==='grading')content=gradeForm();
else if(modal==='rename')content=`<form id="rename-form"><p>只修改名称；考试日期、顺序与已有成绩保持不变。</p><label>考试名称<input name="name" required maxlength="80" value="${esc(draft.name)}" autocomplete="off"></label><p class="muted">建议使用统一格式，例如“2026—2027学年第一学期·9月学情检测”。</p><button class="primary">保存名称</button></form>`;
else if(modal==='student')content=`<form id="student-form"><label>学号<input name="id" required maxlength="80"></label><label>姓名<input name="name" required maxlength="80"></label><button class="primary">保存学生</button></form>`;
else if(modal==='scores')content=`<p>空白表示缺考或未录入；0 分表示实际得 0 分。可输入小数。</p><div class="tablewrap edit"><table><thead><tr><th>学生</th>${subj(e).map(s=>`<th>${s}<small> / ${e.max[s]}</small></th>`).join('')}</tr></thead><tbody>${sortedStudents().map(st=>`<tr><td>${esc(st.name)}<small>${esc(st.id)}</small></td>${subj(e).map(s=>`<td><input type="number" step="any" min="0" max="${e.max[s]}" data-sid="${esc(st.id)}" data-sub="${s}" aria-label="${esc(st.name+s)}" value="${draft[st.id]?.[s]??''}"></td>`).join('')}</tr>`).join('')}</tbody></table></div><button data-action="save-scores" class="primary" ${!book.students.length?'disabled':''}>保存全部成绩</button>${!book.students.length?'<p>请先在数据管理中导入学号名册，或直接导入带编号和姓名的成绩表。</p>':''}`;
else if(modal==='import')content=`<p>可直接选择 Excel（.xlsx）或 CSV。网站会识别“学号/作业编号”“姓名”及语数外等科目列；只更新识别出的科目，其他成绩保持原样。</p>${button('↓ 下载当前考试 CSV 模板','template')}<label class="upload">选择成绩 Excel / CSV<input type="file" id="score-file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"></label><p id="file-summary" class="notice">选择文件后会显示识别到的工作表和科目，再点击导入。</p><label>也可粘贴 CSV 内容<textarea id="csv-text" rows="8" placeholder="学号,姓名,${subj(e).join(',')}"></textarea></label><p class="muted">如果表格只有姓名，会用已导入名册匹配；重名、编号冲突或超出满分时整批拒绝。</p>${button('校验并导入本次考试','import-file','primary')}`;
else if(modal.startsWith('homework-'))content=homeworkModal();
else if(modal==='restore')content=`<p>将以备份中的 ${draft.students.length} 名学生、${draft.exams.length} 场考试、${draft.homework?.assignments?.length||0} 次作业替换当前全部记录。建议先下载当前备份。</p>${button('确认恢复并保存','confirm-restore','primary')}`;
return `<div class="overlay" id="overlay"><section role="dialog" aria-modal="true" aria-label="${titles[modal]}" class="dialog ${modal==='scores'?'wide':''}"><div class="sectionhead"><h2>${titles[modal]}</h2>${button('✕','close')}</div><div id="modal-error" role="alert"></div>${content}</section></div>`}
function maxFields(){return subj(draft).map(s=>`<label>${s}<input type="number" required min="1" max="1000" step="any" data-max="${s}" value="${draft.max[s]}"></label>`).join('')}
function fail(err){const el=$('#modal-error');if(el){el.className='error';el.textContent=err instanceof Error?err.message:String(err)}else{notice=err instanceof Error?err.message:String(err);render()}}
function open(type){notice='';modal=type;draft=type==='exam'?{id:uid(),name:'',date:new Date().toLocaleDateString('en-CA'),kind:'平时',max:Object.fromEntries(ALL.map(s=>[s,100]))}:type==='scores'?deep(book.scores[exam().id]||{}):{};render();$('#overlay')?.focus()}
function parseCSV(text){const rows=[];let row=[],cell='',q=false;for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(q&&text[i+1]==='"'){cell+='"';i++}else q=!q}else if(c===','&&!q){row.push(cell);cell=''}else if((c==='\n'||c==='\r')&&!q){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(v=>v.trim()))rows.push(row);row=[];cell=''}else cell+=c}if(q)throw Error('CSV 引号未闭合');row.push(cell);if(row.some(v=>v.trim()))rows.push(row);return rows}
function importRosterTable(table){const {id,name}=table.columns;if(id<0||name<0)throw Error('名册需要编号和姓名两列；“作业编号”会自动作为学号');const next=deep(book),seen=new Set(),items=[];for(const row of table.rows){const sid=MingExcel.idOf(row[id]),person=MingExcel.nameOf(row[name]);if(!sid&&!person)continue;if(!sid||!person)throw Error('名册中有编号或姓名为空的记录');if(seen.has(sid))throw Error('名册中存在重复编号 '+sid);seen.add(sid);items.push({id:sid,name:person})}if(!items.length)throw Error('名册没有有效学生记录');for(const item of items){const existing=next.students.find(s=>s.id===item.id);if(existing){if(existing.name!==item.name)throw Error(`编号 ${item.id} 的姓名与现有记录不一致，请先核对`)}else if(next.students.some(s=>s.name===item.name))throw Error(`姓名 ${item.name} 已在其他编号下，请先核对`);else next.students.push(item)}persist(next);notice=`已从“${table.sheet}”识别作业编号/学号与姓名，导入 ${items.length} 位学生；当前共 ${book.students.length} 位。`;render()}
async function importRosterFile(file){if(!file)return;const tables=file.name.toLowerCase().endsWith('.csv')?[{name:'CSV',rows:parseCSV((await file.text()).replace(/^\uFEFF/,''))}]:MingExcel.readWorkbook(await file.arrayBuffer());importRosterTable(MingExcel.detect(tables,false))}
function importScoreTable(table){const e=exam();if(!e)throw Error('请先新建考试');const cols=table.columns,ss=Object.entries(cols.subjects).filter(([s])=>subj(e).includes(s));if(!ss.length)throw Error('文件中没有本场考试需要的科目列');const next=deep(book),seen=new Set();next.scores[e.id]||={};let count=0;for(const row of table.rows){let sid=cols.id>=0?MingExcel.idOf(row[cols.id]):'',name=cols.name>=0?MingExcel.nameOf(row[cols.name]):'';if(!sid&&!name)continue;let person=sid?next.students.find(s=>s.id===sid):null;if(!person&&name){const matches=next.students.filter(s=>s.name===name);if(matches.length>1)throw Error(`姓名 ${name} 对应多人，请提供编号`);if(matches.length===1){person=matches[0];if(sid&&sid!==person.id)throw Error(`姓名 ${name} 的编号与名册不一致`);sid=person.id}}
 if(!person){if(!sid||!name)throw Error('新学生需要编号和姓名；可先导入学号名册');person={id:sid,name};next.students.push(person)}else if(name&&name!==person.name)throw Error(`编号 ${sid} 的姓名与名册不一致`);if(seen.has(sid))throw Error(`成绩表中的编号 ${sid} 重复`);seen.add(sid);const values={...(next.scores[e.id][sid]||{})};for(const [subject,index] of ss){const raw=MingExcel.nameOf(row[index]);if(raw===''||raw==='缺考'){values[subject]=null;continue}if(!/^\d+(\.\d+)?$/.test(raw))throw Error(`${person.name} 的${subject}不是有效数字`);values[subject]=Number(raw)}next.scores[e.id][sid]=values;count++}if(!count)throw Error('没有可导入的成绩记录');persist(next);notice=`从“${table.sheet}”识别 ${count} 位学生、${ss.map(([s])=>s).join('、')} 成绩，已保存到当前考试。`;render()}
function importCSV(text){const rows=parseCSV(text.replace(/^\uFEFF/,''));importScoreTable(MingExcel.detect([{name:'CSV',rows}],true))}
async function readScoreFile(file){if(!file)return;if(file.name.toLowerCase().endsWith('.csv')){draft.scoreTable=MingExcel.detect([{name:'CSV',rows:parseCSV((await file.text()).replace(/^\uFEFF/,''))}],true)}else draft.scoreTable=MingExcel.detect(MingExcel.readWorkbook(await file.arrayBuffer()),true);const t=draft.scoreTable;$('#file-summary').textContent=`已识别工作表“${t.sheet}”，表头第 ${t.headerRow} 行；科目：${Object.keys(t.columns.subjects).join('、')}。确认后导入本次考试。`}
function moveExam(id,direction){const list=sorted(),index=list.findIndex(e=>e.id===id),other=index+(direction==='up'?-1:1);if(index<0||other<0||other>=list.length)return;[list[index],list[other]]=[list[other],list[index]];list.forEach((e,i)=>e.order=i+1);persist({...book,exams:list})}
function saveScores(){try{const e=exam(),next=deep(book);next.scores[e.id]||={};document.querySelectorAll('[data-sid][data-sub]').forEach(input=>{const id=input.dataset.sid,s=input.dataset.sub;next.scores[e.id][id]||={};const value=input.value.trim();if(value!==''&&!/^\d+(\.\d+)?$/.test(value))throw Error(`${id} 的${s}分数无效`);next.scores[e.id][id][s]=value===''?null:Number(value)});persist(next)}catch(err){fail(err)}}
function download(filename,content,type){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function example(){const es=['2026-09-20','2026-10-20','2026-11-01'].map((date,i)=>({id:'demo'+i,name:['九月练习（示例）','十月练习（示例）','期中检测（示例）'][i],date,order:i+1,kind:i===2?'期中':'平时',max:Object.fromEntries(CORE.map(s=>[s,100]))})),ss=Array.from({length:12},(_,i)=>({id:'D'+String(i+1).padStart(2,'0'),name:'示例同学'+(i+1)})),scores={};es.forEach((e,j)=>{scores[e.id]={};ss.forEach((s,i)=>scores[e.id][s.id]=Object.fromEntries(CORE.map((sub,k)=>[sub,Math.min(100,48+(i*13+k*9)%44+j*3)])))});book={students:ss,exams:es,scores,homework:{assignments:[],marks:{}}};examId=es.at(-1).id;studentId=ss[0].id;demo=true;notice='';view='overview';render()}
function action(a){try{
 if(a==='jump-student-analysis'){
  const panel=$('#student-analysis');
  panel?.focus({preventScroll:true});
  panel?.scrollIntoView({block:'start'});
  return;
 }
 if(a.startsWith('student:')){
  studentId=decodeURIComponent(a.slice(8));
  view='students';
  render();
  $('#student-profile')?.focus({preventScroll:true});
  window.scrollTo(0,0);
  return;
 }
 if(a.startsWith('student-exam:')){
  examId=decodeURIComponent(a.slice(13));
  render();
  $('#student-analysis')?.focus();
  return;
 }
 if(a.startsWith('student-items:')){
  const [,subject,id]=a.split(':');
  detailSubject=subject;
  view='subjectDetail';
  showSubjectPerson(decodeURIComponent(id));
  const details=$('.detail-items');
  if(details){
   details.open=true;
   details.querySelector('summary')?.focus();
  }
  return;
 }
 if(a.startsWith('advice-item:')){
  const [,id,subject,index]=a.split(':');
  $('#study-advice')?.close();
  detailSubject=subject;
  view='subjectDetail';
  showSubjectPerson(decodeURIComponent(id),Number(index));
  return;
 }
 if(a.startsWith('advice:')){showStudyAdvice(decodeURIComponent(a.slice(7)));return}
 if(a.startsWith('grade-exam:')){editExamGrades(decodeURIComponent(a.slice(11)));return}
 if(a==='close-advice'){$('#study-advice')?.close();return}
 if(a.startsWith('detail:')){
  detailSubject=a.slice(7);view='subjectDetail';render();window.scrollTo(0,0);return
}if(a.startsWith('detail-person:')){showSubjectPerson(decodeURIComponent(a.slice(14)));return}if(a.startsWith('hw-')){homeworkAction(a);return}if(a.startsWith('view-')){view=a.slice(5);render();window.scrollTo(0,0)}else if(a==='view-subjects'){view='subjects';render()}else if(a.startsWith('rename-exam:')){const id=decodeURIComponent(a.slice(12)),item=book.exams.find(ex=>ex.id===id);if(!item)throw Error('找不到这场考试');draft={id,name:item.name};modal='rename';render()}else if(a.startsWith('open-'))open(a.slice(5));else if(a==='close'){modal='';render()}else if(a==='save-scores')saveScores();else if(a==='template'){const e=exam();download('2604-'+e.name.replace(/[\\/:*?"<>|]/g,'_')+'-成绩模板.csv','\uFEFF学号,姓名,'+subj(e).join(',')+'\r\n','text/csv;charset=utf-8')}else if(a==='import-file'){const pasted=$('#csv-text').value.trim();if(pasted)importCSV(pasted);else if(draft.scoreTable)importScoreTable(draft.scoreTable);else throw Error('请先选择 Excel / CSV 文件，或粘贴 CSV 内容')}else if(a.startsWith('move-exam:')){const [,encoded,direction]=a.split(':');moveExam(decodeURIComponent(encoded),direction)}else if(a==='backup')download('2604学情完整备份-'+new Date().toLocaleDateString('en-CA')+'.json',JSON.stringify(book,null,2),'application/json');else if(a==='restore-published'){draft=publishedBook();validate(draft);validateHomework(draft);modal='restore';render()}else if(a==='confirm-restore'){persist(draft);examId=sorted().at(-1)?.id||'';studentId=book.students[0]?.id||'';render()}else if(a==='demo')example();else if(a==='leave-demo'){demo=false;book=EMPTY();notice='';init()}else if(a==='print')printStudents();else if(a==='print-all')printStudents(true)}catch(err){fail(err)}}
document.addEventListener('click',ev=>{const target=ev.target.closest('[data-action]');if(target)action(target.dataset.action);else if(ev.target.id==='overlay'){modal='';render()}});
document.addEventListener('change',async ev=>{const t=ev.target;try{if(t.id==='score-order'){scoreOrder=t.value;render();$('#score-order').focus()}else if(t.id==='grading-mode'){const fields=$('#grading-thresholds');fields.hidden=fields.disabled=t.value==='legacy'}else if(t.id==='detail-person'){showSubjectPerson(t.value)}else if(t.id==='exam-select'){examId=t.value;render()}else if(t.id==='student-select'){studentId=t.value;render();$('#student-select').focus()}else if(t.id==='homework-month'){homeworkMonth=t.value;render();$('#homework-month').focus()}else if(t.id==='homework-subject'){homeworkSubject=t.value;render();$('#homework-subject').focus()}else if(t.id==='homework-status'){homeworkStatus=t.value;render();$('#homework-status').focus()}else if(t.id==='homework-file'){const f=t.files?.[0];if(!f)return;const parsed=JSON.parse(await f.text());const incoming={students:parsed.students,exams:[],scores:{},homework:parsed.homework};if(parsed.format!=='ming-homework-2604-v1')throw Error('作业导入文件格式不正确');validate(incoming);validateHomework(incoming);draft.importData=parsed;$('#homework-file-summary').textContent=`已识别 ${parsed.students.length} 位学生、${parsed.homework.assignments.length} 个作业项目。确认后导入。`}else if(t.id==='kind'){draft.kind=t.value;$('#maxgrid').innerHTML=maxFields()}else if(t.id==='score-file'){await readScoreFile(t.files?.[0])}else if(t.id==='roster-file'){await importRosterFile(t.files?.[0])}else if(t.id==='restore-file'){const f=t.files?.[0];if(!f)return;const parsed=JSON.parse(await f.text());validate(parsed);draft=parsed;modal='restore';render()}}catch(err){fail(err)}});
document.addEventListener('input',ev=>{if(ev.target.id==='search'||ev.target.id==='homework-search'){const hw=ev.target.id==='homework-search',pos=ev.target.selectionStart;if(hw)homeworkSearch=ev.target.value;else search=ev.target.value;render();const input=$(hw?'#homework-search':'#search');input.focus();input.setSelectionRange(pos,pos)}});
document.addEventListener('submit',ev=>{ev.preventDefault();try{if(homeworkSubmit(ev.target))return;if(ev.target.id==='grading-form'){saveExamGrades(ev.target)}else if(ev.target.id==='rename-form'){const name=String(new FormData(ev.target).get('name')||'').trim();if(!name)throw Error('考试名称不能为空');if(book.exams.some(ex=>ex.id!==draft.id&&ex.name===name))throw Error('已有同名考试，请使用不同名称');const next=deep(book),item=next.exams.find(ex=>ex.id===draft.id);if(!item)throw Error('找不到这场考试');item.name=name;persist(next)}else if(ev.target.id==='exam-form'){const f=new FormData(ev.target),max={...draft.max};document.querySelectorAll('[data-max]').forEach(i=>max[i.dataset.max]=Number(i.value));const e={id:draft.id,name:String(f.get('name')).trim(),date:String(f.get('date')),kind:String(f.get('kind')),max,grading:{mode:'rate',thresholds:[...DEFAULT_GRADE_RATES]}};const ordered=sorted();const pos=ordered.filter(x=>x.date<=e.date).length;ordered.splice(pos,0,e);ordered.forEach((x,i)=>x.order=i+1);persist({...book,exams:ordered});examId=e.id;render()}else if(ev.target.id==='student-form'){const f=new FormData(ev.target),st={id:String(f.get('id')).trim(),name:String(f.get('name')).trim()};persist({...book,students:[...book.students,st]});studentId=st.id;render()}}catch(err){fail(err)}});
window.MingGrades={getBook:()=>deep(book),validate,parseCSV,total,rate};init();
})();
