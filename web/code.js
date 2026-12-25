// ===== 写函数：编辑、试跑、逐题回放、提交上榜 =====
const Code=(()=>{
 const C={};                                   // 每个项目自己的编辑器和上一次试跑的结果
 let W=null,ready=false,part=0,job=null,editor=null;

 // ---- 运行环境：放在后台线程里，卡住了就关掉重开 ----
 function engine(){if(W)return;ready=false;part=0;const w=W=new Worker('worker.js');
  w.onmessage=({data:m})=>{if(W!==w)return;
   if(m.kind==='load'){part=m.part;job?.loading();return}
   if(m.kind==='ready'){ready=true;return}
   if(m.kind==='broken'){W=null;w.terminate();job?.end({kind:'wrong',line:null,message:'Python 没有准备好，可能是网络断了。再点一次试跑重新来。',said:[],broken:true});return}
   if(!job||m.id!==job.n)return;job.beat=performance.now();
   if(m.kind==='start'||m.kind==='beat')job.started=true;
   else if(m.kind==='tell')job.tell(m.n,m.all);
   else{if(m.broken)restart();job.end(m)}};
  w.onerror=e=>{if(W!==w)return;W=null;w.terminate();job?.end({kind:'wrong',line:null,message:'运行环境没有打开，刷新页面再试。',said:[],broken:true});console.warn(e.message)}}
 function restart(){W?.terminate();W=null;engine()}
 // 正式算分时每次最多 3 秒，这里放宽一点
 setInterval(()=>{if(job?.started&&performance.now()-job.beat>6000){restart();job.end({kind:'wrong',line:null,message:'有一次算了好几秒还没算完，可能是死循环，或者算得太多了。',said:[]})}},400);
 let count=0;
 function run(id,code,on){if(job)stop();engine();return new Promise(ok=>{const n=++count;job={n,id,beat:performance.now(),started:false,loading:()=>on.loading?.(part),tell:(a,b)=>on.tell?.(a,b),end:m=>{job=null;ok(m)}};if(!ready)on.loading?.(part);W.postMessage({id:n,module:id,code,k:S.k?.[id]||1})})}
 function stop(){const j=job;if(!j)return;if(ready)restart();j.end({kind:'stopped'})}

 // ---- 页面 ----
 // 老版本的记事本会存成 GBK，中文注释照样能读
 const decode=b=>{try{return new TextDecoder('utf-8',{fatal:true}).decode(b)}catch{return new TextDecoder('gb18030').decode(b)}};
 const tell=(id,t,kind='')=>{const e=$(`#${id}-tell`);e.className='say '+kind;e.textContent=t};
 const example=id=>{const vals={};for(const h of PROJECTS[id].holes){try{vals[h.id]=h.read(String(my.vals[id]?.[h.id]??h.v))}catch{vals[h.id]=h.read(h.v)}}return STARTER[id](vals)};
 const first=id=>my.code[id]??S.mine?.[id]?.draft??example(id);
 const pane=(id,p)=>`<div class="editor"><div class="bar"><b>${id}.py</b><span class="tools"><label class="up">上传 .py<input type="file" id="${id}-file" accept=".py,.txt,text/x-python,text/plain"></label><button type="button" id="${id}-example">恢复示例</button></span></div><div class="cm" id="${id}-editor"></div></div>
<div class="acts"><button type="button" class="go" id="${id}-try">试跑</button><button type="button" class="send" id="${id}-send">提交上榜</button></div><p class="say" id="${id}-tell" role="status">这段代码现在就能运行，先试跑一次。</p>
<ul class="official" id="${id}-official" hidden></ul>
<details class="out" id="${id}-out" hidden open><summary>print 打印的内容</summary><pre></pre></details>
<details class="out" id="${id}-gcode" hidden><summary>这条路线写成 G 代码</summary><pre></pre></details>
<details class="ideas" open><summary>想拿更高分，可以试试</summary><ol>${p.fn.ideas.map(([t,s,c])=>`<li><b>${esc(t)}</b><p>${esc(s)}</p>${c?`<pre>${esc(c)}</pre>`:''}</li>`).join('')}</ol></details>
<details class="old" id="${id}-old"><summary>以前提交过的</summary><div>登录后就能看到。</div></details>`;
 async function open(id){
  if(!C[id]){const c=C[id]={run:null,ed:null,timer:0,watching:0};$(`#${id}-pane-code`).innerHTML=pane(id,PROJECTS[id]);
   $(`#${id}-try`).onclick=()=>attempt(id);$(`#${id}-send`).onclick=()=>send(id);
   $(`#${id}-example`).onclick=()=>{if(c.ed&&c.ed.get()!==example(id)&&!confirm('换回示例代码？现在写的会被盖掉。'))return;put(id,example(id));tell(id,'已经换回示例代码。')};
   $(`#${id}-file`).onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;if(f.size>40000){tell(id,'文件太大了，最多 40 KB。','bad');return}put(id,decode(await f.arrayBuffer()).replace(/\r\n?/g,'\n'));tell(id,`已经读入 ${f.name}，点试跑看看。`)};
   $(`#${id}-old`).ontoggle=e=>e.target.open&&history(id)}
  engine();
  if(C[id].ed)return;
  // 编辑器稍大，第一次用到才下载
  try{editor??=new Promise((ok,no)=>{const s=document.createElement('script');s.src='vendor/editor.js';s.onload=()=>ok(window.Editor);s.onerror=()=>{editor=null;no(Error('编辑器没有下载下来，刷新页面再试。'))};document.head.append(s)});const E=await editor;if(C[id].ed)return;
   C[id].ed=E.make($(`#${id}-editor`),{doc:first(id),words:PROJECTS[id].fn.words.map(([name,say])=>({name,say})),label:PROJECTS[id].name+'的代码',change:t=>keep(id,t),run:()=>attempt(id)})}
  catch(e){tell(id,e.message,'bad')}
  resume(id)}
 function keep(id,text){const c=C[id];my.code[id]=text;save();clearTimeout(c.timer);if(S.me)c.timer=setTimeout(()=>api('draft',{module:id,code:text},'PUT').catch(()=>{}),2500)}
 function put(id,text){C[id].ed?.set(text);keep(id,text)}
 // 登录之后，把服务器上的草稿拿回来；这个标签页里写过的优先
 function arrive(){for(const id in C)if(C[id].ed&&my.code[id]===undefined&&S.mine?.[id]?.draft)C[id].ed.set(S.mine[id].draft);else if(C[id].ed&&my.code[id]!==undefined)keep(id,my.code[id]);for(const id in C)if(C[id].ed)resume(id)}

 // ---- 试跑 ----
 const chat={
  gomoku(m,r){const worst=[...r.cases].sort((a,b)=>a.ok-b.ok)[0],slow=m.spent/1000*1.5,each=m.spent/Math.max(1,m.calls);return `32 盘的胜率 ${r.metric}%。`+(r.note||(worst.ok<1?`${worst.name} 最难对付。`:'全赢了。'))+(slow>70?`平均一步想 ${(each/1000).toFixed(2)} 秒，正式算分可能会超时，算快一点。`:'')},
  car(m,r){const x=r.cases[0].run;return x.done?`${x.time.toFixed(2)} 秒跑完一圈。`:`跑到 ${Math.round(x.progress*100)}% 时${x.reason}，当时车速 ${x.frames.at(-1).v.toFixed(1)} 米/秒。`},
  plc(m,r){const bad=r.cases.filter(c=>!c.ok).map(c=>c.name);return `总用时 ${r.metric} 秒。${r.note}`+(bad.length?`没做好的是：${bad.join('、')}。`:'')},
  arm(m,r){const hit=r.cases.find(c=>c.run.hit);return (hit?`${hit.name}撞上了高 ${hit.run.hit.f.h} 的夹具。`:'')+`总用时 ${r.metric} 秒。${r.note}`}};
 async function attempt(id){
  const c=C[id],go=$(`#${id}-try`);if(!c?.ed)return;if(job?.id===id){stop();return}
  c.ed.error(null);$(`#${id}-official`).hidden=true;go.textContent='停止';tell(id,'正在运行…');const t0=performance.now();
  const m=await run(id,c.ed.get(),{loading:p=>tell(id,`正在准备 Python，${Math.round(p*100)}%。只有第一次要等，以后就快了。`),tell:(n,all)=>{if(performance.now()-t0>700)tell(id,`正在运行，${n} / ${all}`)}});
  if(job?.id!==id)go.textContent='试跑';
  const out=$(`#${id}-out`),said=m.said||[];out.hidden=!said.length;$('pre',out).textContent=said.join('\n')+(said.length>=60?'\n（只显示前 60 行）':'');
  if(m.kind==='stopped'){tell(id,'停下来了。');return}
  if(m.kind==='wrong'){tell(id,(m.line?`第 ${m.line} 行：`:'')+m.message,'bad');if(m.line)c.ed.error(m.line,m.message);return}
  const r=m.result;c.run=r;my.last[id]={v:r.score,t:'试跑'};save();paintBoards();
  const best=mine(id)?.[0]||0;tell(id,`试跑 ${one(r.score)} 分。${chat[id](m,r)}`+(r.score>best?S.me?'可以提交上榜了，正式题目不一样，分数会差一点。':'登录后就能提交上榜。':''),r.score>=60?'good':'');
  gcode(id,null);chips(id);
  let i=r.cases.findIndex(x=>!x.ok||x.ok<.5);if(i<0)i=id==='gomoku'?7:0;replay(id,i)}

 // ---- 每一题一个小按钮，点了就回放 ----
 const mark=x=>x.ok>=1?['ok','✓']:x.ok>0?['half','◐']:['bad','✕'];
 function chips(id){const c=C[id],box=$(`#${id}-cases`),list=c.run.cases;box.innerHTML=list.length<2?'':list.map((x,i)=>`<button type="button" class="${mark(x)[0]}" data-i="${i}"><b>${mark(x)[1]} ${esc(x.name)}</b><span>${esc(x.text)}</span></button>`).join('');box.hidden=my.mode[id]!=='code'||!box.childElementCount;box.onclick=e=>{const b=e.target.closest('[data-i]');if(b)replay(id,+b.dataset.i,true)}}
 async function replay(id,i,again=false){
  const ui=UI[id],c=C[id],r=c.run,x=r.cases[i];ui.skip=false;begin(id);const live=ui.live;for(const b of document.querySelectorAll(`#${id}-cases [data-i]`))b.setAttribute('aria-pressed',String(+b.dataset.i===i));
  if(id==='gomoku'){ // 同一个对手有两盘，再点一次换另一盘
   const g=x.games,worst=g.findIndex(q=>q.res<1),k=again&&c.at===i?(c.game+1)%g.length:Math.max(0,worst);c.at=i;c.game=k;await PLAY.gomoku(g[k],ui,{foe:x.name,why:`第 ${k+1} 盘，再点一下看另一盘`})}
  else if(id==='car'){const rival=await ghost(mine('car')?.[0]||0);if(!live())return;await PLAY.car(x.run,ui,{rival})}
  else if(id==='plc')await PLAY.plc(x.run,ui);
  else{gcode(id,x);await PLAY.arm(x.run,ui,{layout:x.sheet,names:Object.keys(x.sheet.points)})}
  if(live()&&my.mode[id]==='code')shown(id,id==='car'?one(r.score)+' 分':x.name,id==='car'?'试跑成绩':id==='gomoku'?['输了','平局','赢了'][x.games[c.game].res*2]:x.text)}
 function gcode(id,x){const d=$(`#${id}-gcode`);d.hidden=!x;if(x)$('pre',d).textContent=['G90            ; 绝对坐标',...x.run.steps.map(({to:[a,b,z],from:f})=>z<=10.001&&f[2]>10.001?`G1 Z${+z.toFixed(1)} F1200    ; 按下${a===f[0]&&b===f[1]?'':'（同时平移）'}`:a===f[0]&&b===f[1]?`G0 Z${+z.toFixed(1)}`:`G0 X${+a.toFixed(1)} Y${+b.toFixed(1)}${z===f[2]?'':` Z${+z.toFixed(1)}`}`)].join('\n')}
 // 刚切到写函数时，先摆出第一张试跑用的图纸
 function preview(){const ui=UI.arm;if(C.arm?.run||ui.busy)return;ui.show++;const L=Referee.sheet(Referee.mixSeed(Referee.PRACTICE.arm.seed,99,0));set('arm','n','0 / 8');const go=()=>{if(ui.stage&&my.mode.arm==='code'&&!C.arm.run){ui.stage.layout(L);ui.stage.set({});redraw(ui.stage)}};ui.stage?go():stageReady.arm=go}

 // ---- 提交上榜：服务器排队算分 ----
 async function send(id){
  const c=C[id],b=$(`#${id}-send`);if(!c?.ed||b.disabled)return;
  if(!S.me&&!await signIn('登录后才能提交上榜，写好的代码会留着。'))return;
  b.disabled=true;$(`#${id}-official`).hidden=true;
  try{const {id:sub}=await api('submit',{module:id,code:c.ed.get()});await watch(id,sub)}catch(e){tell(id,e.message,'bad')}finally{b.disabled=false}}
 async function watch(id,sub){
  const c=C[id],b=$(`#${id}-send`),old=mine(id)?.[0],was=placeOf(id);c.watching=sub;b.disabled=true;let s,fails=0;
  for(;;){
   try{s=await api('submission/'+sub);fails=0}catch(e){if(++fails>20||e.status)throw e;tell(id,'连不上服务器，正在重试。已经提交的不会丢。');await wait(3000);continue}
   if(s.status==='queued')tell(id,s.down?'算分服务正在重启，已经排上队了，不用重新提交。':s.ahead?`排队中，前面还有 ${s.ahead} 份。可以先去别的页面，回来再看。`:'马上轮到你。');
   else if(s.status==='running')tell(id,s.of?`正在用正式题目算分，${s.at} / ${s.of}`:'正在用正式题目算分…');
   else break;
   await wait(s.status==='queued'&&s.ahead>3?2500:900)}
  c.watching=0;b.disabled=false;await refresh();official(id,s,{old,was})}
 function official(id,s,{old,was}={}){
  const c=C[id],ul=$(`#${id}-official`);
  if(s.status!=='done'){tell(id,(s.line?`第 ${s.line} 行：`:'')+s.error+(s.status==='wrong'?'（正式题目里出的错，不算次数。）':''),'bad');if(s.line&&s.status==='wrong')c.ed?.error(s.line,s.error);return}
  my.last[id]={v:s.score,t:'正式'};save();paintBoards();
  tell(id,`正式成绩 ${one(s.score)} 分，${was===undefined?`${s.result.metric??'—'} ${s.result.unit}`:S.me?.role==='teacher'?'老师的成绩不上榜':rise(id,was,old,s.score)}。${s.result.note||''}${S.me?.role==='teacher'?'':`今天这个项目还能提交 ${s.left} 次。`}`,'good');
  ul.innerHTML=s.result.cases.map(x=>`<li class="${mark(x)[0]}">${mark(x)[1]} <b>${esc(x.name)}</b> ${esc(x.text)}</li>`).join('');ul.hidden=s.result.cases.length<2}
 // 刷新页面以后，接着看还没算完的那份
 function resume(id){const l=S.mine?.[id]?.last;if(l&&['queued','running'].includes(l.status)&&!C[id].watching)watch(id,l.id).catch(e=>tell(id,e.message,'bad'))}

 async function history(id){
  const box=$(`#${id}-old div`);if(!S.me){box.textContent='登录后就能看到。';return}
  try{const list=await api('history/'+id);box.innerHTML=list.length?`<ul>${list.map(s=>`<li><time>${s.created.slice(5,16).replace('T',' ')}</time><b>${s.status==='done'?one(s.score)+' 分':({wrong:'报错了',crash:'没算成',queued:'排队中',running:'在算'})[s.status]}</b><button type="button" data-id="${s.id}">放进编辑器</button></li>`).join('')}</ul>`:'还没有提交过。';
   box.onclick=async e=>{const n=e.target.dataset?.id;if(!n)return;try{put(id,(await api('code/'+n)).code);tell(id,'以前的代码已经放进编辑器。')}catch(err){tell(id,err.message,'bad')}}}
  catch(e){box.textContent=e.message}}
 return {open,arrive,preview,attempt}
})();
