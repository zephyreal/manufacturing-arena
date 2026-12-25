// ===== 页面：四个项目共用同一个模板 =====

// ---- 这个标签页里的草稿：关掉就没了，登录后代码会存到服务器 ----
const KEY='arena-1';let my={vals:{},code:{},mode:{},best:{},last:{}};
try{my={...my,...JSON.parse(sessionStorage.getItem(KEY))}}catch{}
const save=()=>{try{sessionStorage.setItem(KEY,JSON.stringify(my))}catch{}};
const one=v=>tidy(v).toFixed(1);

// ---- 模板 ----
function codeLine(p,line,i){
 const holes=Object.fromEntries(p.holes.map(h=>[h.id,h]));let html=esc(line).replace(/\b(def|return|if|else|IF|THEN|ELSIF|ELSE|END_IF|AND)\b/g,'<span class="kw">$1</span>').replace(p.lang==='Python'?/#(?!39;).*$/:p.lang==='SCL'?/\/\/.*$/:/;.*$/,m=>`<span class="cm">${m}</span>`);
 html=html.replace(/\{(\w+)\}/g,(_,k)=>{const h=holes[k],id=`${p.id}-${k}`,v=my.vals[p.id]?.[k]??h.v;
  return h.options?`<select class="hole" id="${id}" aria-label="${h.label}">${h.options.map(([o,t])=>`<option value="${o}"${o===v?' selected':''}>${t}</option>`).join('')}</select>`:`<input class="hole" id="${id}" value="${esc(v)}" style="width:${h.size+1.5}ch" aria-label="${h.label}" autocomplete="off" autocapitalize="off" spellcheck="false">`}).replace('[z]',`<span id="${p.id}-mirror"></span>`);
 return `<div class="ln"><i aria-hidden="true">${i+1}</i><code>${html||' '}</code></div>`}
const rowsOf=list=>list.map(([k,t])=>`<dt>${esc(k)}</dt><dd>${esc(t)}</dd>`).join('');
function projectView(p){const f=p.fn;return `<div class="head"><div><h1>${p.name}</h1><p id="${p.id}-task">${p.task}</p></div><p class="where" id="${p.id}-where"></p></div>
<div class="work" id="${p.id}-work" data-mode="fill"><section class="card bench"><header class="top"><h2>工作台</h2><span id="${p.id}-state">待命</span></header>
<div class="stage" id="${p.id}-stage"><p class="wait">正在搭场景…</p><div class="tags" aria-hidden="true"></div><div class="cam" role="group" aria-label="视角"><button type="button" data-view="perspective" aria-pressed="true">立体</button><button type="button" data-view="top" aria-pressed="false">俯视</button><button type="button" data-view="close" aria-pressed="false">特写</button></div><p class="flag" id="${p.id}-flag" hidden></p><p class="done" id="${p.id}-done" hidden></p></div>
<div class="read">${p.read.map(([k,t,v])=>`<span>${t} <b id="${p.id}-r-${k}">${v}</b></span>`).join('')}</div>
<div class="cases" id="${p.id}-cases" role="group" aria-label="每一题的结果，点一下就回放" hidden></div></section>
<section class="card prog"><div class="modes" role="tablist" aria-label="玩法"><button type="button" role="tab" id="${p.id}-tab-fill" aria-controls="${p.id}-pane-fill" data-mode="fill">填空<small>最多 60 分</small></button><button type="button" role="tab" id="${p.id}-tab-code" aria-controls="${p.id}-pane-code" data-mode="code">写函数<small>能上 100 分</small></button></div>
<div class="body" id="${p.id}-pane-fill" role="tabpanel" aria-labelledby="${p.id}-tab-fill"><div class="editor"><div class="bar"><b>${p.file}</b><span>${p.lang}</span></div><div class="code">${p.code.map((l,i)=>codeLine(p,l,i)).join('')}</div></div>
<details><summary>给我一点提示</summary><p>${p.hint}</p></details><div class="acts"><button type="button" class="go" id="${p.id}-run">运行</button><button type="button" id="${p.id}-reset">恢复示例</button></div><p class="say" id="${p.id}-say" role="status">先原样运行一次，看看能拿几分。</p></div>
<div class="body" id="${p.id}-pane-code" role="tabpanel" aria-labelledby="${p.id}-tab-code" hidden></div></section>
<section class="card kit" id="${p.id}-kit" hidden><h2>能用的东西</h2><dl>${rowsOf(f.given)}</dl><h3>要返回</h3><dl>${rowsOf([f.back])}</dl><h3>${p.id==='plc'?'要知道的事':'现成的工具'}</h3><dl>${rowsOf(f.tools)}</dl></section></div>
<div class="below"><section class="card"><h2>成绩</h2><p class="big" id="${p.id}-score">—</p><p id="${p.id}-best">还没有成绩</p></section><section class="card"><h2>前后几名</h2><ol class="near" id="${p.id}-near"></ol></section><section class="card word"><h2>学一个词</h2><p class="term">${p.word[0]}</p><p>${p.word[1]}</p></section></div>`}
function render(){
 for(const id of IDS)$('#v-'+id).innerHTML=projectView(PROJECTS[id]);
 $('#doors').innerHTML=IDS.map(id=>{const p=PROJECTS[id];return `<a class="card door" href="#${id}"><div class="pic"><img src="img/pic-${id}.jpg" width="880" height="560" alt="${p.name}的三维场景"><b>${p.ability}</b></div><div><h2>${p.name}</h2><em id="door-${id}"></em><small>${p.door}</small></div></a>`}).join('')}

// ---- 榜 ----
// 没登录时，自己在这台电脑上填空的成绩也排进去看看，但别人看不到
function board(){
 const rows=(S.board||[]).map(r=>({...r}));
 if(!S.me&&IDS.some(i=>my.best[i])){const scores={};for(const i of IDS)if(my.best[i])scores[i]=[my.best[i].score,'fill'];rows.push({name:'你',me:true,guest:true,scores,total:tidy(Object.values(scores).reduce((a,[v])=>a+v,0))})}
 return rows.sort((a,b)=>b.total-a.total||(b.guest?-1:a.guest?1:0))}
function ranks(id){return board().filter(r=>r.scores[id]).map(r=>({n:r.name,v:r.scores[id][0],fn:r.scores[id][1]==='code',me:r.me,ref:r.ref})).sort((a,b)=>b.v-a.v)}
// 名次不把参考程序算进去
const placed=list=>{let n=0;return list.map(r=>({...r,place:r.ref?0:++n}))};
const mine=id=>S.me?S.mine?.[id]?.best:my.best[id]&&[my.best[id].score,'fill'];
function paintBoards(){
 const all=placed(board()),me=all.find(r=>r.me),above=me&&all.slice(0,all.indexOf(me)).filter(r=>!r.ref).at(-1);
 $('#rows').innerHTML=all.map(r=>`<tr class="${r.me?'me':r.ref?'ref':''}"><td>${r.ref?'':`<i class="n${r.place}">${r.place}</i>`}</td><td>${esc(r.name)}</td>${IDS.map(k=>r.scores[k]?`<td>${r.scores[k][1]==='code'&&!r.ref?'<b class="fn" title="写函数得的分">ƒ</b>':''}${one(r.scores[k][0])}</td>`:'<td>—</td>').join('')}<td>${one(r.total)}</td></tr>`).join('');
 $('#bots-note').hidden=!all.some(r=>r.bot);
 $('#board-where').textContent=!S.board?'':!me?S.me?.role==='teacher'?'老师的成绩不上榜':'随便挑一个项目，跑一次就能上榜':`${me.guest?'登录的话，你会在':'你在'}第 ${me.place} 名，${one(me.total)} 分${above?`，再多 ${one(above.total-me.total+.1)} 分就超过 ${above.name}`:''}`;
 for(const id of IDS){paintTask(id);const list=placed(ranks(id)),at=list.findIndex(r=>r.me),m=list[at],b=mine(id);
  $('#door-'+id).textContent=b?`最好 ${one(b[0])} 分`:'去试试';
  const from=at<0?Math.max(0,list.length-5):clamp(at-2,0,Math.max(0,list.length-5));
  $(`#${id}-near`).innerHTML=list.slice(from,from+5).map(r=>`<li class="${r.me?'me':r.ref?'ref':''}"><span>${r.place||''}</span><b>${esc(r.n)}</b><span>${r.fn&&!r.ref?'<b class="fn">ƒ</b>':''}${one(r.v)}</span></li>`).join('');
  $(`#${id}-where`).textContent=m?`第 ${m.place} 名 / ${list.at(-1).place||list.at(-2)?.place||m.place}`:'';
  const up=m&&list.slice(0,at).filter(r=>!r.ref).at(-1);
  $(`#${id}-best`).textContent=!b?S.me?.role==='teacher'?'老师的成绩不上榜。':my.last[id]?.t==='试跑'?'试跑不上榜，提交以后才算。':'还没有成绩':`${S.me?'榜上':'最好'} ${one(b[0])} 分，${b[1]==='code'?'写函数':'填空'}得的。`+(up?`离 ${up.n} 还差 ${one(up.v-m.v)} 分。`:m?'现在你是第一。':'');
  const l=my.last[id];$(`#${id}-score`).innerHTML=l?`${one(l.v)}<small>${l.t}</small>`:'—'}
}

// ---- 演示 ----
const UI={},say=(id,t,kind='',more='')=>{const e=$(`#${id}-say`);e.className='say '+kind;e.textContent=t;if(more)e.insertAdjacentHTML('beforeend',more)},set=(id,k,v)=>$(`#${id}-r-${k}`).textContent=v,stateText=(id,t)=>$(`#${id}-state`).textContent=t;
function flag(id,t){const e=$(`#${id}-flag`);e.hidden=!t;e.textContent=t||''}
// 每次演示有自己的 live()，换了新的演示，旧的就停
function animate(ui,live,ms,fn){return new Promise(ok=>{if(!live()){ok();return}if(ui.skip||calm()||!ui.stage){fn(1);ok();return}const t0=performance.now(),tick=n=>{if(!live()){ok();return}const t=ui.skip?1:clamp((n-t0)/ms,0,1);fn(t);t<1?requestAnimationFrame(tick):ok()};requestAnimationFrame(tick)})}

// 连成五子的位置，用来在棋盘上圈出来
function fiveCells(mv){const n=mv.length-1,b=new Map(mv.map((m,i)=>[m,i%2])),r=mv[n]/15|0,c=mv[n]%15,who=n%2;
 for(const [y,x] of [[0,1],[1,0],[1,1],[1,-1]]){const s=[[r,c]];for(const g of [1,-1])for(let k=1;k<5;k++){const q=r+g*k*y,w=c+g*k*x;if(q<0||w<0||q>14||w>14||b.get(q*15+w)!==who)break;g>0?s.push([q,w]):s.unshift([q,w])}if(s.length>=5){const i=clamp(s.findIndex(p=>p[0]===r&&p[1]===c)-4,0,s.length-5);return s.slice(i,i+5)}}
 return []}
// 20 盘里挑一盘有代表性的
const pickGame=games=>[...games].sort((a,b)=>(b.color-a.color)*10+(b.res===1)*4-(a.res===1)*4+(a.res===.5)*2-(b.res===.5)*2+(a.moves.length-b.moves.length)/500)[0];
const PLAY={
 async gomoku(g,ui,{foe,why}){
  const live=ui.live,mv=g.moves,who=g.color===1?0:1,last=mv.length%2===1-who?mv.length-1:mv.length-2,s=ui.stage;
  set('gomoku','foe',foe);set('gomoku','role',g.color===1?'黑':'白');stateText('gomoku',why);if(s){s.rest();s.focus=[0,.6,1.1];s.lay(mv,0)}
  await animate(ui,live,clamp(last*85,900,5600),t=>{const x=t*last,k=Math.min(Math.floor(x),last-1);set('gomoku','hand',Math.round(x));if(s){t<1?s.lay(mv,k+1,1-(x-k)):s.lay(mv,last);redraw(s)}});
  if(!live())return;const row=mv[last]/15|0,col=mv[last]%15;
  // 机械臂手里拿的是黑子，执黑时演示最后一手
  if(!ui.skip&&s&&!calm()&&g.color===1){stateText('gomoku','机械臂落你的最后一手');await animate(ui,live,4600,t=>{s.lay(mv,s.place(row,col,t)?last+1:last);redraw(s)});if(!live())return}
  if(s){const end=mv.at(-1);s.rest();s.lay(mv,mv.length);s.focus=[(end%15-7)*.86,1.1,((end/15|0)-7)*.86+1.1];s.five(g.res===.5?[]:fiveCells(mv));redraw(s)}
  set('gomoku','hand',mv.length);stateText('gomoku',g.res===1?'这一盘你赢了':g.res===0?'这一盘输了':'这一盘平局')},
 async car(r,ui,{rival,look}){
  const live=ui.live,s=ui.stage;flag('car',rival?`影子车：${rival.name}`:'');stateText('car','行驶中');s?.start(r,rival?.trace||null,look||0);
  const T=r.done?Math.max(r.time,Math.min(rival?rival.trace.time:0,r.time+3)):r.time;
  await animate(ui,live,clamp(T*265,2800,10500),t=>{const now=t*T,i=clamp(Math.floor(Math.min(now,r.time)/.15),0,r.frames.length-1),f=r.frames[i];set('car','v',f.v.toFixed(1)+' 米/秒');set('car','t',Math.min(now,r.time).toFixed(1)+' 秒');set('car','p',Math.round((t===1?r.progress:Math.min(1,f.p))*100)+'%');if(s){s.set(now);redraw(s)}});
  if(live())stateText('car',r.done?'跑完一圈':r.reason)},
 async plc(r,ui){
  const live=ui.live,s=ui.stage;let prev=0;stateText('plc','运行中');if(s)s.belt=0;
  await animate(ui,live,clamp(r.time*300,6500,15000),t=>{const now=t*r.time,i=clamp(Math.floor(now/.2+1e-6),0,r.frames.length-1),f=r.frames[i],v=f.v??(f.motor?1.2:0);set('plc','t',now.toFixed(1)+' 秒');set('plc','ok',f.right+' / 12');set('plc','m',v?(f.v===undefined?'转':v.toFixed(1)):'停');set('plc','u',f.unsafe+' 次');flag('plc',f.stop?'急停按下':'');if(s){s.belt+=(now-prev)*v;s.set(r,now);redraw(s)}prev=now});
  if(live()){flag('plc','');stateText('plc','一轮结束')}},
 async arm(r,ui,{layout,names}){
  const live=ui.live,s=ui.stage,all=names.length;stateText('arm','运行中');s?.layout(layout);
  await animate(ui,live,clamp(r.time*360,3800,11500),t=>{const now=t*r.time;let i=r.steps.findIndex(q=>now<q.t0+q.duration/1000*q.part);if(i<0)i=r.steps.length-1;const q=r.steps[i],k=clamp((now-q.t0)/(q.duration/1000),0,q.part),pos=q.from.map((v,j)=>v+(q.to[j]-v)*k);
   const done=[];for(let j=0;j<=i;j++)if(j<i||k>=.999){const st=r.steps[j],n=st.press??(r.touched!==undefined&&st.to[2]===10&&names.find(n=>Math.hypot(layout.points[n][0]-st.to[0],layout.points[n][1]-st.to[1])<.6));if(n&&!done.includes(n))done.push(n)}
   set('arm','x',pos.map(v=>v.toFixed(0)).join(', '));set('arm','t',now.toFixed(1)+' 秒');set('arm','n',`${done.length} / ${all}`);if(s){s.set({run:r,i,pos,done:done.join(''),crash:t===1&&r.hit?pos:null});redraw(s)}});
  if(live())stateText('arm',r.hit?'撞到夹具，已停机':'回到原点')}
};

// ---- 填空：读空格 → 算 → 演示 → 记分 ----
const GO=' <button type="button" class="link" data-to="code">去写函数</button>';
const TALK={
 gomoku(r,v){const s=`20 盘：赢 ${r.win}，平 ${r.draw}，输 ${r.lose}。`;return [s+(v.three<400||v.rush<200?'活三或冲四给得太便宜，对手快连成了你还不急着堵。':r.lose>r.win+2?'输得偏多，把防守系数调高一点试试。':r.draw>r.win?'平局偏多，把防守系数调低一点，多去进攻。':r.score>=80?'填空差不多到头了，再往上要会往后看几步。':'不错，再微调一个数看看。'),r.win>r.lose,r.score>=80]},
 car(r,v,score){return r.done?[`${r.time.toFixed(1)} 秒跑完。`+(v.straight<9?'直道还可以更快。':v.corner<5.5?'弯道可以再大胆一点点。':score>=56?'只有两档车速，差不多就这么快了。':'已经很快了，试试前视距离。'),true,score>=56]:[`跑到 ${Math.round(r.progress*100)}% 时${r.reason}，当时车速 ${r.frames.at(-1).v.toFixed(1)} 米/秒。`+(v.corner>5.5||v.straight>14?'弯道速度降一点再试。':'前视距离调一调，让车早点打方向。'),false]},
 plc(r,v,score){const n=[];if(v.kind!=='red')n.push(v.kind==='all'?'绿件也被推走了':'推反了，红件放行、绿件被剔除');if(v.motor==='run')n.push(`推杆还没收回就开了输送带，违规 ${r.unsafe} 次`);if(v.hold<.6)n.push('推杆没伸到底，工件推不下去');return n.length?[n.join('；')+'。',false]:[`12 个全部分对，用时 ${r.time.toFixed(1)} 秒。`+(score>=60?'填空满分了。皮带还能更快，也还有更难的工况。':'推杆伸出时间还能再短一点。'),true,score>=60]},
 arm(r,v,score){return r.hit?[`点到第 ${r.touched} 个点之后，撞上高 ${r.hit.f.h} 的夹具，当时抬到 Z${v.z}。抬高一点，或者换个顺序绕开它。`,false]:[`用时 ${r.time.toFixed(1)} 秒。`+(v.go==='1'?'平移还在用 G1 慢走，换成 G0 试试。':v.z>52?'抬得比夹具还高，每次上下都在浪费时间。':v.z===52?'能不能换个顺序，绕开那个高夹具？':v.z>28?'高夹具绕开了，矮的那个能不能也绕开？':score<60?'两个夹具都不挡路了，再抬低一点试试。':'填空满分了。换一张图纸，还能自动找到好路线吗？'),true,score>=60]}
};
function values(id){const out={};let bad=null;for(const h of PROJECTS[id].holes){const e=$(`#${id}-${h.id}`);e.removeAttribute('aria-invalid');try{out[h.id]=h.read(e.value)}catch(err){e.setAttribute('aria-invalid','true');bad??=[e,err.message]}}if(bad){say(id,bad[1],'bad');bad[0].focus();return null}return out}
const placeOf=id=>placed(ranks(id)).find(r=>r.me)?.place||0;
// 影子车：每一帧是 [时间, x, y, 朝向, 车速, 进度]
async function ghost(score){try{const g=await api('ghost?score='+score);g.trace.frames=g.trace.frames.map(([t,x,y,yaw,v,p])=>({t,x,y,yaw,v,p}));return g}catch{return null}}
const shown=(id,b,t)=>{const d=$(`#${id}-done`);d.innerHTML=`<b>${b}</b><span>${esc(t)}</span>`;d.hidden=false};
// 分数变化怎么说
function rise(id,was,old,score){const now=placeOf(id);return !was&&now?`上榜了，第 ${now} 名`:now&&now<was?`升了 ${was-now} 名，现在第 ${now} 名`:old===undefined?'记下了':score>old?`比上次最好多 ${one(score-old)} 分`:score===old?'和你的最好成绩一样':`没超过你的最好成绩 ${one(old)} 分`}

async function launch(id){
 const ui=UI[id],go=$(`#${id}-run`);if(ui.busy){ui.skip=true;return}
 const v=values(id);if(!v)return;
 ui.busy=true;ui.skip=false;begin(id);const live=ui.live;go.textContent='直接看结果';say(id,'运行中，看工作台。');$(`#${id}-score`).textContent='…';
 await wait(30);
 const {run:r,score}=Referee.fill(id,v),old=mine(id)?.[0],was=placeOf(id),sent=S.me?api('fill',{module:id,values:v}).catch(e=>e):null,extra={};let show=r;
 if(id==='gomoku'){show=pickGame(r.games);Object.assign(extra,{foe:'陪练 '+show.foe,why:'20 盘里挑一盘回放'})}
 if(id==='car')Object.assign(extra,{rival:await ghost(score),look:v.look});
 if(id==='arm')Object.assign(extra,{layout:FILL_SHEET,names:Object.keys(FILL_SHEET.points)});
 await PLAY[id](show,ui,extra);
 let trouble='';my.last[id]={v:score,t:'/ 60，填空'};
 if(sent){const got=await sent;if(got instanceof Error)trouble=got.message;await refresh()}
 else if(!(old>=score)){my.best[id]={score,values:v}}
 save();paintBoards();
 const [text,good,full]=TALK[id](r,v,score);
 if(live())shown(id,one(score)+' 分',trouble?'这次没记上':S.me?.role==='teacher'?'老师的成绩不上榜':rise(id,was,old,score));
 say(id,(trouble?trouble+' ':'')+text+(!S.me&&S.board&&!trouble?' 登录后才会真的上榜。':''),good&&!trouble?'good':'bad',full?GO:'');
 go.textContent='再运行一次';ui.busy=false}

// 新的一次演示开始：停掉旧的，藏起旧结果，窄屏时滚到工作台
function begin(id,scroll=true){const ui=UI[id];ui.show=(ui.show||0)+1;const n=ui.show;ui.live=()=>ui.show===n;$(`#${id}-done`).hidden=true;flag(id,'');if(scroll)seen(id)}
function seen(id){const r=$(`#${id}-stage`).getBoundingClientRect();if(r.top<-40||r.bottom>innerHeight+120)$(`#${id}-stage`).scrollIntoView({block:'center',behavior:calm()?'auto':'smooth'})}

// ---- 三维：先显示页面，图形库随后加载；每个场景在第一次打开时才搭 ----
const FILL_SHEET={points:Arm.PTS,blocks:Arm.FIX};
const loaded=new Promise(ok=>document.readyState==='complete'?ok():addEventListener('load',ok,{once:true}));let studio=null,open='';
const redraw=s=>{if(studio?.sc===s)studio.draw()};
async function stage(id){
 const ui=UI[id],host=$(`#${id}-stage`);open=id;await loaded;await wait(20);if(open!==id||ui.stage===false)return;
 try{studio??=new Studio();ui.stage??={gomoku:gomokuScene,car:carScene,plc:plcScene,arm:armScene}[id]();studio.onview=v=>host.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===v)));studio.attach(host,ui.stage);$('.wait',host)?.remove()}
 catch(err){console.warn('三维画面不可用',err);ui.stage=false;const w=$('.wait',host);if(w)w.textContent='这台设备打不开三维画面，运行和计分不受影响。'}}

// ---- 填空 / 写函数 切换 ----
function paintTask(id){const p=PROJECTS[id];$(`#${id}-task`).textContent=my.mode[id]==='code'?p.fn.task(S.k?.[id]||1):p.task}
function mode(id,m,focus=false){
 if(my.mode[id]!==m&&!UI[id].busy)begin(id,false);my.mode[id]=m;save();const code=m==='code';$(`#${id}-work`).dataset.mode=m;paintTask(id);$(`#${id}-kit`).hidden=!code;
 for(const k of ['fill','code']){const t=$(`#${id}-tab-${k}`);t.setAttribute('aria-selected',String(k===m));t.tabIndex=k===m?0:-1;$(`#${id}-pane-${k}`).hidden=k!==m;if(focus&&k===m)t.focus()}
 $(`#${id}-cases`).hidden=!code||!$(`#${id}-cases`).childElementCount;
 if(code)Code.open(id);else if(id==='arm'&&UI[id].stage&&!UI[id].busy){UI[id].stage.layout(FILL_SHEET);UI[id].stage.set({});redraw(UI[id].stage);set('arm','n','0 / 5')}
 if(code&&id==='arm')Code.preview()}
function build(id){
 UI[id]={busy:false,skip:false,stage:null,show:0,live:()=>true};document.querySelectorAll(`#v-${id} [data-view]`).forEach(b=>b.onclick=()=>UI[id].stage&&studio.view(b.dataset.view));
 $(`#${id}-run`).onclick=()=>launch(id);
 $(`#${id}-pane-fill`).addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('input.hole')){e.preventDefault();if(!UI[id].busy)launch(id)}});
 $(`#${id}-pane-fill`).addEventListener('click',e=>{if(e.target.dataset?.to==='code')mode(id,'code',true)});
 const mirror=()=>{const m=$(`#${id}-mirror`);if(m)m.textContent=$(`#${id}-z`).value};mirror();
 const keep=()=>{my.vals[id]=Object.fromEntries(PROJECTS[id].holes.map(h=>[h.id,$(`#${id}-${h.id}`).value]));save();mirror()};
 $(`#${id}-pane-fill`).addEventListener('input',keep);
 $(`#${id}-reset`).onclick=()=>{for(const h of PROJECTS[id].holes){const e=$(`#${id}-${h.id}`);e.value=h.v;e.removeAttribute('aria-invalid')}keep();say(id,'已恢复示例。')};
 const tabs=$(`#v-${id} .modes`);tabs.onclick=e=>{const b=e.target.closest('[data-mode]');if(b)mode(id,b.dataset.mode)};
 tabs.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();mode(id,my.mode[id]==='code'?'fill':'code',true)}};
 mode(id,my.mode[id]||'fill')}
