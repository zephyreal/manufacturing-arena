// ===== 开始 =====
const stageReady={};                            // 三维场景搭好以后要补做的事
function show(){
 let id=location.hash.slice(1);if(!IDS.includes(id)&&!(id==='teacher'&&S.me?.role==='teacher'))id='board';
 for(const v of document.querySelectorAll('.view'))v.hidden=v.id!=='v-'+id;
 for(const a of document.querySelectorAll('.tabs a'))a.getAttribute('href')==='#'+id?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');
 open=id;$('.tabs [aria-current]')?.scrollIntoView({block:'nearest',inline:'nearest'});
 if(IDS.includes(id)){if(!UI[id])build(id);stage(id).then(()=>{stageReady[id]?.();delete stageReady[id]})}
 else{studio?.leave();if(id==='teacher')teacherPage()}
 scrollTo(0,0)}
// 上次填出最好成绩的数，放回空格里（这个标签页里已经动过的不管）
function restore(){for(const id of IDS)if(!my.vals[id]&&!UI[id]&&S.mine?.[id]?.fill){my.vals[id]=Object.fromEntries(Object.entries(S.mine[id].fill.values).map(([k,v])=>[k,String(v)]));$('#v-'+id).innerHTML=projectView(PROJECTS[id])}paintBoards()}
// 刚登录：把没登录时填空的最好成绩补交上去，再把服务器上的草稿拿回来
async function signedIn(){
 await refresh();const guest=my.best;my.best={};save();
 if(S.me?.role==='student')for(const id of IDS)if(guest[id])await api('fill',{module:id,values:guest[id].values}).catch(()=>{});
 if(Object.keys(guest).length)await refresh();
 restore();Code.arrive()}
function teacherPage(){if(window.Teacher){Teacher.open();return}const s=document.createElement('script');s.src='teacher.js';s.onload=()=>Teacher.open();document.head.append(s)}

render();paintBoards();
const first=refresh().then(restore);
Promise.race([first,wait(1500)]).then(()=>{document.body.classList.add('on');show();addEventListener('hashchange',show);first.then(()=>{Code.arrive();if(location.hash==='#teacher'&&open!=='teacher')show()})});
setInterval(()=>{if(!document.hidden&&!$('dialog[open]')&&!Object.values(UI).some(u=>u.busy))refresh()},45000);
