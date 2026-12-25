// ===== 登录、注册，以及和服务器说话 =====
const $=(s,el=document)=>el.querySelector(s),calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const wait=ms=>new Promise(ok=>setTimeout(ok,ms));

async function api(path,body,method){
 let r;try{r=await fetch('api/'+path,body===undefined&&!method?{cache:'no-store'}:{method:method||'POST',headers:{'Content-Type':'application/json','X-App-Request':'1'},body:JSON.stringify(body??{})})}
 catch{throw Object.assign(Error('连不上服务器，看看网络是不是断了。'),{offline:true})}
 const data=await r.json().catch(()=>null);
 if(!r.ok)throw Object.assign(Error(data?.detail||(r.status===502||r.status===504?'网站正在更新，过一分钟再试。':'服务器没有正常回应，过一会儿再试。')),{status:r.status});
 return data}

// 服务器给的最新状态：me 我是谁，board 总榜，mine 我自己的成绩
let S={me:null,board:null,open:true,daily:10,k:{}};
async function refresh(){
 try{S=await api('state');$('#offline').hidden=true}
 catch(e){$('#offline').textContent=e.message+' 现在可以照常练习，但成绩存不下来。';$('#offline').hidden=false}
 paintWho();paintBoards()}

function paintWho(){
 $('#tab-teacher').hidden=S.me?.role!=='teacher';
 $('#who').innerHTML=S.me?`<details class="menu"><summary>${esc(S.me.name)}</summary><div>${S.me.role==='student'?'<button type="button" data-do="phone">手机号</button>':''}<button type="button" data-do="password">改密码</button><button type="button" data-do="logout">退出登录</button></div></details>`:S.board?'<button type="button" class="in" data-do="login">登录 / 注册</button>':'';
 for(const b of document.querySelectorAll('#who [data-do]'))b.onclick=()=>{b.closest('details')?.removeAttribute('open');({login:()=>signIn(),phone:()=>changePhone(),password:changePassword,logout:signOut})[b.dataset.do]()}}
addEventListener('click',e=>{const m=$('.menu[open]');if(m&&!m.contains(e.target))m.removeAttribute('open')});

const field=(id,label,type='text',more='')=>`<label for="${id}">${label}<input id="${id}" type="${type}" ${more}></label>`;
function popup(html){const d=$('#login');d.innerHTML=html;if(!d.open)d.showModal();$('input',d)?.focus();$('[data-close]',d).onclick=()=>d.close();return d}

const PHONE='autocomplete="tel" maxlength="20"',OLD='autocomplete="current-password" maxlength="128"',NEW='autocomplete="new-password" maxlength="128"';
const boxTop=t=>`<form class="box" id="login-form"><div class="top"><h2 id="login-title">${t}</h2><button type="button" class="x" data-close aria-label="关闭">×</button></div><div class="body">`;

// 登录 in、注册 up、找回密码 lost。成功返回 true，关掉窗口返回 false
function signIn(why='',tab='in'){return new Promise(done=>{
 let ok=false;const draw=(mode,keep={})=>{const up=mode==='up',lost=mode==='lost';
  const d=popup(`${boxTop({in:'登录',up:'注册',lost:'找回密码'}[mode])}
  ${lost?'<p class="why">填学号和注册时的手机号，都对就能换新密码。</p>':why?`<p class="why">${esc(why)}</p>`:''}
  ${field('l-no','学号','text',`autocomplete="username" autocapitalize="off" maxlength="30" value="${esc(keep.no||'')}"`)}
  ${up?field('l-name','姓名','text',`autocomplete="name" maxlength="20" value="${esc(keep.name||'')}"`):''}
  ${up||lost?field('l-phone',up?'手机号<small>忘了密码时用它找回，只有老师能看到</small>':'手机号','tel',`${PHONE} value="${esc(keep.phone||'')}"`):''}
  ${field('l-pass',up?'设一个密码（至少 8 位）':lost?'新密码（至少 8 位）':'密码','password',up||lost?NEW:OLD)}
  ${up?field('l-code','班级码（老师会告诉你）','text','autocomplete="off" autocapitalize="characters" maxlength="40"'):''}
  <p class="say bad" id="l-say" role="alert" hidden></p>
  <button type="submit" class="go" id="l-go">${{in:'登录',up:'注册并登录',lost:'换成新密码并登录'}[mode]}</button>
  <p class="turn">${{in:'第一次来？',up:'已经注册过？',lost:'想起来了？'}[mode]}<button type="button" class="link" data-turn="${mode==='in'?'up':'in'}">${mode==='in'?'先注册':'去登录'}</button>${mode==='in'?'<button type="button" class="link" data-turn="lost">忘了密码？</button>':''}</p>
  ${lost?'<p class="tiny">手机号记不清了，或者当时没填，请找老师重置密码。</p>':''}</div></form>`);
  const read=()=>({no:$('#l-no').value.trim(),...(up?{name:$('#l-name').value.trim()}:{}),...(up||lost?{phone:$('#l-phone').value.trim()}:{})});
  for(const b of d.querySelectorAll('[data-turn]'))b.onclick=()=>draw(b.dataset.turn,{...keep,...read()});
  $('#login-form').onsubmit=async e=>{e.preventDefault();const say=$('#l-say'),go=$('#l-go');say.hidden=true;go.disabled=true;
   try{await api({in:'login',up:'register',lost:'recover'}[mode],{...read(),password:$('#l-pass').value,...(up?{code:$('#l-code').value}:{})});ok=true;await signedIn();d.close()}
   catch(err){say.textContent=err.message;say.hidden=false}finally{go.disabled=false}};
  d.onclose=()=>{done(ok);if(ok&&S.me?.role==='student'&&!S.me.phone)changePhone('你的账号还没有手机号，补一个吧。')}};
 draw(tab)})}
// 登录以后改东西的小窗口：保存成功就换成一句话
function edit(title,html,send,good){
 const d=popup(`${boxTop(title)}<input hidden autocomplete="username" value="${esc(S.me.no)}">${html}
 <p class="say bad" id="l-say" role="alert" hidden></p><button type="submit" class="go" id="l-go">保存</button></div></form>`);d.onclose=null;$('input:not([hidden])',d).focus();
 $('#login-form').onsubmit=async e=>{e.preventDefault();const say=$('#l-say'),go=$('#l-go');say.hidden=true;go.disabled=true;
  try{await send();$('.body',d).innerHTML=`<p class="say good" role="status">${good}</p>`}catch(err){say.textContent=err.message;say.hidden=false}finally{go.disabled=false}}}
const changePassword=()=>edit('改密码',field('p-old','现在的密码','password',OLD)+field('p-new','新密码（至少 8 位）','password',NEW),()=>api('password',{old:$('#p-old').value,new:$('#p-new').value}),'改好了，下次用新密码登录。');
const changePhone=(why='')=>edit('手机号',`<p class="why">${why||(S.me.phone?`现在填的是 ${esc(S.me.phone)}。`:'还没有填手机号。')}忘了密码时用它找回，只有老师能看到。</p>`+field('p-phone',S.me.phone?'新的手机号':'手机号','tel',PHONE)+field('p-old','登录密码','password',OLD),
 async()=>{await api('phone',{phone:$('#p-phone').value,password:$('#p-old').value});await refresh()},'手机号存好了。');
async function signOut(){try{await api('logout',{})}catch{}
 // 机房电脑大家共用，退出时把这台电脑上的代码和数字一起清掉
 try{sessionStorage.clear()}catch{}location.hash='#board';location.reload()}
