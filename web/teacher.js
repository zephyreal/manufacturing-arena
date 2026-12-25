// ===== 老师页 =====
window.Teacher=(()=>{
 let D=null,find='';const LEVEL={gomoku:k=>`胜率 ${(85*k).toFixed(0)}%`,car:k=>`${(17.3*k).toFixed(2)} 秒`,plc:k=>`${(134*k).toFixed(1)} 秒`,arm:k=>k===1?'参考路线的用时':`参考路线的 ${(k*100).toFixed(0)}%`};
 const page=()=>`<div class="head"><div><h1>老师</h1><p>开放注册、看成绩、定 100 分的标准。</p></div><p class="where" id="t-queue"></p></div>
<div class="desk"><section class="card pad"><h2>班级码</h2><p>学生用它注册。换了新的，旧的马上失效，已经注册的不受影响。</p><p class="code6" id="t-code"></p><div class="acts"><button type="button" class="go" id="t-new"></button><button type="button" id="t-copy">复制通知</button><button type="button" id="t-off">停止注册</button></div><p class="say" id="t-say" role="status" hidden></p></section>
<section class="card pad"><h2>设置</h2><label class="check"><input type="checkbox" id="t-open"><span>可以提交函数<small>关掉后，学生只能试跑和填空。</small></span></label><label class="check"><input type="checkbox" id="t-bots"><span>榜上放 8 个陪练<small>人多了可以去掉。</small></span></label><label class="check"><input type="checkbox" id="t-guest_names"><span>没登录也能看到全名<small>关掉时只显示姓。</small></span></label><label class="line">每个项目每天最多正式算 <input type="number" id="t-daily" min="1" max="100"> 次</label></section>
<section class="card pad wide"><h2>100 分的标准</h2><p>默认是平台的参考程序。您也可以用老师账号在项目里提交自己的函数，再点“用我的成绩”，全班的函数成绩会一起重新换算。</p><div class="scroll"><table class="plain"><thead><tr><th>项目</th><th>现在 100 分是</th><th>您最近一次</th><th></th></tr></thead><tbody id="t-marks"></tbody></table></div></section>
<section class="card pad wide"><div class="row"><h2 id="t-count"></h2><input type="search" id="t-find" placeholder="找学号、姓名或手机号" aria-label="找学号、姓名或手机号"><a class="button" href="api/teacher/scores.csv" download>导出成绩表</a></div><div class="scroll"><table class="plain list"><thead><tr><th>名次</th><th>学号</th><th>姓名</th>${IDS.map(i=>`<th>${PROJECTS[i].tab}</th>`).join('')}<th>总分</th><th>提交</th><th></th></tr></thead><tbody id="t-rows"></tbody></table></div></section></div>`;
 const say=(t,bad)=>{const e=$('#t-say');e.textContent=t;e.className='say '+(bad?'bad':'good');e.hidden=false};
 const act=fn=>async e=>{try{await fn(e)}catch(err){say(err.message,true)}};
 async function open(){if(!$('#t-code')){$('#v-teacher').innerHTML=page();wire()}try{await load()}catch(e){say(e.message,true)}}
 async function load(){D=await api('teacher/overview');paint()}
 function wire(){
  $('#t-new').onclick=act(async()=>{if(D.settings.class_code&&!confirm('换一个新的班级码？旧的马上不能用了。'))return;await api('teacher/class-code',{on:true});await load();say('新的班级码可以用了。')});
  $('#t-off').onclick=act(async()=>{await api('teacher/class-code',{on:false});await load();say('已经停止注册。')});
  $('#t-copy').onclick=act(async()=>{const t=`智能制造课程设计\n网址：${location.origin}${location.pathname}\n第一次来：点右上角“登录 / 注册”，再点“先注册”，填学号、姓名、手机号、密码和班级码。以后用学号登录，忘了密码可以用手机号找回。\n班级码：${D.settings.class_code}`;try{await navigator.clipboard.writeText(t);say('通知已经复制，可以直接发到班级群。')}catch{say(t)}});
  for(const k of ['open','bots','guest_names'])$('#t-'+k).onchange=act(async e=>{await api('teacher/settings',{[k]:e.target.checked});refresh()});
  $('#t-daily').onchange=act(async e=>{const n=Math.round(Number(e.target.value));if(!(n>=1&&n<=100)){e.target.value=D.settings.daily;throw Error('次数填 1 到 100。')}await api('teacher/settings',{daily:n});D.settings.daily=n;say(`改成每天 ${n} 次了。`)});
  $('#t-marks').onclick=act(async e=>{const b=e.target.closest('[data-mark]');if(!b)return;const id=b.dataset.mark,mine=b.dataset.how==='mine';if(!confirm(mine?`用您最近一次的成绩当${PROJECTS[id].tab}的 100 分？全班的函数成绩会重新换算。`:`${PROJECTS[id].tab}换回平台的参考程序？全班的函数成绩会重新换算。`))return;await api('teacher/mark',{module:id,mine});await load();refresh();say('换算好了。')});
  $('#t-find').oninput=e=>{find=e.target.value.trim().toLowerCase();rows()};
  $('#t-rows').onclick=e=>{const b=e.target.closest('[data-id]');if(b)detail(+b.dataset.id)}}
 function paint(){
  const s=D.settings,q=D.queue;$('#t-code').textContent=s.class_code||'还没有开放注册';$('#t-code').classList.toggle('none',!s.class_code);$('#t-new').textContent=s.class_code?'换一个':'开放注册';$('#t-off').hidden=$('#t-copy').hidden=!s.class_code;
  $('#t-open').checked=s.open==='1';$('#t-bots').checked=s.bots==='1';$('#t-guest_names').checked=s.guest_names==='1';$('#t-daily').value=s.daily;
  $('#t-queue').textContent=!q.alive?'算分服务没有响应，请在服务器上运行 systemctl restart manufacturing-arena-judge':q.waiting+q.running?`正在算 ${q.running} 份，排队 ${q.waiting} 份`:'算分服务正常，没有人排队';$('#t-queue').classList.toggle('warn',!q.alive);
  $('#t-marks').innerHTML=IDS.map(id=>{const m=D.marks[id];return `<tr><td>${PROJECTS[id].tab}</td><td>${LEVEL[id](m.k)}${m.k===1?'':'<small>您定的</small>'}</td><td>${m.mine?`${m.mine.metric??'没完成'}${m.mine.metric===null?'':' '+m.mine.unit}，${one(m.mine.score)} 分`:'还没提交过'}</td><td>${m.mine?`<button type="button" data-mark="${id}" data-how="mine">用我的成绩</button>`:''}${m.k===1?'':`<button type="button" data-mark="${id}" data-how="back">换回默认</button>`}</td></tr>`}).join('');
  $('#t-count').textContent=`学生成绩（${D.students.filter(s=>!s.disabled).length} 人）`;rows()}
 function rows(){
  const list=D.students.filter(s=>!find||s.no.toLowerCase().includes(find)||s.name.toLowerCase().includes(find)||s.phone.includes(find)).sort((a,b)=>a.disabled-b.disabled||(a.rank||1e9)-(b.rank||1e9)||a.no.localeCompare(b.no));
  $('#t-rows').innerHTML=list.map(s=>`<tr class="${s.disabled?'gone':''}"><td>${s.disabled?'停用':s.rank||'—'}</td><td>${esc(s.no)}</td><td>${esc(s.name)}</td>${IDS.map(k=>`<td>${s.scores[k]?(s.scores[k][1]==='code'?'<b class="fn">ƒ</b>':'')+one(s.scores[k][0]):'—'}</td>`).join('')}<td>${one(s.total)}</td><td>${s.subs}</td><td><button type="button" data-id="${s.id}">查看</button></td></tr>`).join('')||`<tr><td colspan="10">${D.students.length?'没有找到。':'还没有学生注册。开放注册，把通知发到班级群就行。'}</td></tr>`}
 async function detail(id){
  const d=$('#sheet');let s;try{s=await api('teacher/student/'+id)}catch(e){say(e.message,true);return}
  const V={three:'活三',rush:'冲四',defense:'防守系数',look:'前视距离',straight:'直道',corner:'弯道',kind:'推哪种',hold:'推杆时间',motor:'电机',z:'抬起高度',order:'顺序',go:'平移指令 G'},W={all:'任何工件',red:'红件',green:'绿件',stop:'停',run:'转'};
  d.innerHTML=`<div class="box big"><div class="top"><h2 id="sheet-title">${esc(s.name)}<small>${esc(s.no)}</small></h2><button type="button" class="x" data-close aria-label="关闭">×</button></div><div class="body">
<div class="edit"><label>学号<input id="s-no" value="${esc(s.no)}" maxlength="20"></label><label>姓名<input id="s-name" value="${esc(s.name)}" maxlength="20"></label><label>手机号<input id="s-phone" type="tel" value="${esc(s.phone)}" maxlength="20" placeholder="没有填"></label><button type="button" id="s-save">保存</button><button type="button" id="s-reset">重置密码</button><button type="button" id="s-off">${s.disabled?'恢复账号':'停用账号'}</button></div>${s.recovered?`<p class="tiny">${s.recovered.slice(5,16).replace('T',' ')} 用学号和手机号换过密码。</p>`:''}<p class="say" id="s-say" role="status" hidden></p>
<h3>填空的最好成绩</h3>${s.fills.length?`<ul class="plainlist">${s.fills.map(f=>`<li><b>${PROJECTS[f.module].tab} ${one(f.score)} 分</b>${Object.entries(f.values).map(([k,v])=>`${V[k]||k} ${esc(W[v]||v)}`).join('，')}（运行了 ${f.times} 次）</li>`).join('')}</ul>`:'<p>还没有填过。</p>'}
<h3>提交过的函数</h3>${s.subs.length?`<ul class="plainlist">${s.subs.map(x=>`<li><time>${x.created.slice(5,16).replace('T',' ')}</time><b>${PROJECTS[x.module].tab}</b>${x.status==='done'?`${one(x.score)} 分（${x.result.metric??'没完成'}${x.result.metric===null?'':' '+x.result.unit}）`:x.status==='wrong'?`报错：${x.line?`第 ${x.line} 行，`:''}${esc(x.error)}`:x.status==='crash'?'没算成':'排队中'}<button type="button" data-code="${x.id}">看代码</button></li>`).join('')}</ul>`:'<p>还没有提交过。</p>'}<pre class="view-code" id="s-code" hidden></pre></div></div>`;
  if(!d.open)d.showModal();const tell=(t,bad)=>{const e=$('#s-say');e.textContent=t;e.className='say '+(bad?'bad':'good');e.hidden=false},go=fn=>async e=>{try{await fn(e)}catch(err){tell(err.message,true)}};
  $('[data-close]',d).onclick=()=>d.close();
  const put=disabled=>api('teacher/student/'+id,{no:$('#s-no').value,name:$('#s-name').value,phone:$('#s-phone').value.trim(),disabled});
  $('#s-save').onclick=go(async()=>{await put(s.disabled);await load();tell('保存好了。')});
  $('#s-off').onclick=go(async()=>{if(!s.disabled&&!confirm(`停用 ${s.name} 的账号？他不能再登录，也不在榜上了。成绩会留着，可以随时恢复。`))return;await put(!s.disabled);await load();refresh();await detail(id)});
  $('#s-reset').onclick=go(async()=>{if(!confirm(`重置 ${s.name} 的密码？原来的密码马上不能用了。`))return;const {password}=await api('teacher/student/'+id+'/password',{});tell(`新密码是 ${password} ，请告诉他，登录后可以自己改。这个密码只显示这一次。`)});
  $('.body',d).onclick=go(async e=>{const n=e.target.dataset?.code;if(!n)return;const p=$('#s-code');p.textContent=(await api('code/'+n)).code;p.hidden=false;p.scrollIntoView({block:'nearest'})})}
 return {open}
})();
