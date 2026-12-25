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
 $('#who').innerHTML=S.me?`<details class="menu"><summary>${esc(S.me.name)}</summary><div><button type="button" data-do="password">改密码</button><button type="button" data-do="logout">退出登录</button></div></details>`:S.board?'<button type="button" class="in" data-do="login">登录 / 注册</button>':'';
 for(const b of document.querySelectorAll('#who [data-do]'))b.onclick=()=>{b.closest('details')?.removeAttribute('open');({login:()=>signIn(),password:changePassword,logout:signOut})[b.dataset.do]()}}
addEventListener('click',e=>{const m=$('.menu[open]');if(m&&!m.contains(e.target))m.removeAttribute('open')});

const field=(id,label,type='text',more='')=>`<label for="${id}">${label}<input id="${id}" type="${type}" ${more}></label>`;
function popup(html){const d=$('#login');d.innerHTML=html;if(!d.open)d.showModal();$('input',d)?.focus();$('[data-close]',d).onclick=()=>d.close();return d}

// 登录或注册。成功返回 true，关掉窗口返回 false
function signIn(why='',tab='in'){return new Promise(done=>{
 let ok=false;const draw=(mode,keep={})=>{const up=mode==='up';
  const d=popup(`<form class="box" id="login-form"><div class="top"><h2 id="login-title">${up?'注册':'登录'}</h2><button type="button" class="x" data-close aria-label="关闭">×</button></div><div class="body">
  ${why?`<p class="why">${esc(why)}</p>`:''}
  ${field('l-no','学号','text',`autocomplete="username" autocapitalize="off" maxlength="30" value="${esc(keep.no||'')}"`)}
  ${up?field('l-name','姓名','text',`autocomplete="name" maxlength="20" value="${esc(keep.name||'')}"`):''}
  ${field('l-pass',up?'设一个密码（至少 8 位）':'密码','password',`autocomplete="${up?'new-password':'current-password'}" maxlength="128"`)}
  ${up?field('l-code','班级码（老师会告诉你）','text','autocomplete="off" autocapitalize="characters" maxlength="40"'):''}
  <p class="say bad" id="l-say" role="alert" hidden></p>
  <button type="submit" class="go" id="l-go">${up?'注册并登录':'登录'}</button>
  <p class="turn">${up?'已经注册过？':'第一次来？'}<button type="button" class="link" id="l-turn">${up?'去登录':'先注册'}</button></p>
  ${up?'':'<p class="tiny">忘了密码，请找老师重置。</p>'}</div></form>`);
  const read=()=>({no:$('#l-no').value.trim(),name:$('#l-name')?.value.trim()});
  $('#l-turn').onclick=()=>draw(up?'in':'up',read());
  $('#login-form').onsubmit=async e=>{e.preventDefault();const say=$('#l-say'),go=$('#l-go');say.hidden=true;go.disabled=true;
   try{await api(up?'register':'login',{...read(),password:$('#l-pass').value,...(up?{code:$('#l-code').value}:{})});ok=true;await signedIn();d.close()}
   catch(err){say.textContent=err.message;say.hidden=false}finally{go.disabled=false}};
  d.onclose=()=>done(ok)};
 draw(tab)})}
function changePassword(){
 const d=popup(`<form class="box" id="login-form"><div class="top"><h2 id="login-title">改密码</h2><button type="button" class="x" data-close aria-label="关闭">×</button></div><div class="body"><input hidden autocomplete="username" value="${esc(S.me.no)}">
 ${field('p-old','现在的密码','password','autocomplete="current-password" maxlength="128"')}${field('p-new','新密码（至少 8 位）','password','autocomplete="new-password" maxlength="128"')}
 <p class="say bad" id="l-say" role="alert" hidden></p><button type="submit" class="go" id="l-go">保存</button></div></form>`);d.onclose=null;$('#p-old').focus();
 $('#login-form').onsubmit=async e=>{e.preventDefault();const say=$('#l-say');say.hidden=true;try{await api('password',{old:$('#p-old').value,new:$('#p-new').value});$('.body',d).innerHTML='<p class="say good">改好了，下次用新密码登录。</p>'}catch(err){say.textContent=err.message;say.hidden=false}}}
async function signOut(){try{await api('logout',{})}catch{}
 // 机房电脑大家共用，退出时把这台电脑上的代码和数字一起清掉
 try{sessionStorage.clear()}catch{}location.hash='#board';location.reload()}
