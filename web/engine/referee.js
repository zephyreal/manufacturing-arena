// ===== 裁判：函数版的考题和计分 =====
// 浏览器试跑和服务器正式算分用的是同一份代码，只有考题的随机种子不同。
// ask(消息) 把一次局面交给学生的函数，返回它的答案；裁判只看答案，不接触学生代码。
const Referee=(()=>{
 const rng=seed=>()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296};
 const mixSeed=(...a)=>a.reduce((h,v)=>{h=Math.imul(h^v,0x9E3779B1);return h^h>>>15},0x51A3)>>>0;
 // 最好的填空 = 60 分，参考程序 = 100 分；每快百分之几，加的分一样多。超过参考程序最多加到 120。
 // 五子棋按胜率，其余按秒数。A 是 60 分的水平，B 是 100 分的水平；老师换参考程序时，k 是新旧 100 分水平的比值。
 const points=(id,raw,A,B)=>clamp(id==='gomoku'?raw<=A?60*raw/A:60+40*(raw-A)/(B-A):raw<=A?60+40*Math.log(A/raw)/Math.log(A/B):60*A/raw,0,120);
 const FILL=.6;

 // ---- 五子棋：8 个陪练，每人几个开局、各执黑白 ----
 const S=15,N=225,WIN=[],CW=Array.from({length:N},()=>[]),NEAR=[];
 for(let r=0;r<S;r++)for(let c=0;c<S;c++){for(const [y,x] of [[0,1],[1,0],[1,1],[1,-1]]){const e=r+4*y,f=c+4*x;if(e>14||f<0||f>14)continue;const w=[0,1,2,3,4].map(k=>(r+k*y)*S+c+k*x);w.forEach(i=>CW[i].push(WIN.length));WIN.push(w)}
  const o=[];for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)if((y||x)&&r+y>=0&&r+y<S&&c+x>=0&&c+x<S)o.push((r+y)*S+c+x);NEAR.push(o)}
 const VAL=[0,1,15,120,1400,1e6],mid=i=>Math.abs((i/S|0)-7)+Math.abs(i%S-7);
 // 棋盘加上“每五格一组”的计数，落子和悔棋都很快
 class Pos{constructor(b){this.b=b.map(v=>v>0?1:v<0?-1:0);this.a=new Uint8Array(WIN.length);this.o=new Uint8Array(WIN.length);this.near=new Uint8Array(N);this.sum=0;WIN.forEach((w,k)=>{for(const i of w)this.b[i]===1?this.a[k]++:this.b[i]===-1&&this.o[k]++;this.sum+=this.worth(k)});this.b.forEach((v,i)=>{if(v)for(const j of NEAR[i])this.near[j]++})}
  worth(k){return this.o[k]?this.a[k]?0:-VAL[this.o[k]]:VAL[this.a[k]]}
  put(i,w){this.b[i]=w;for(const k of CW[i]){this.sum-=this.worth(k);w===1?this.a[k]++:this.o[k]++;this.sum+=this.worth(k)}for(const j of NEAR[i])this.near[j]++}
  pop(i){const w=this.b[i];this.b[i]=0;for(const k of CW[i]){this.sum-=this.worth(k);w===1?this.a[k]--:this.o[k]--;this.sum+=this.worth(k)}for(const j of NEAR[i])this.near[j]--}
  moves(w,d,n){const o=[];for(let i=0;i<N;i++){if(this.b[i]||!this.near[i])continue;let s=0,win=false,must=false;for(const k of CW[i]){const m=w===1?this.a[k]:this.o[k],t=w===1?this.o[k]:this.a[k];if(!t){s+=VAL[m+1]-VAL[m];if(m===4)win=true}if(!m){s+=d*(VAL[t+1]-VAL[t]);if(t===4)must=true}}o.push([win?1e9:must?1e8:s,i])}
   if(!o.length){const i=this.b[112]?this.b.indexOf(0):112;return i<0?[]:[[0,i]]}o.sort((x,y)=>y[0]-x[0]||mid(x[1])-mid(y[1])||x[1]-y[1]);return o.slice(0,o[0][0]>=1e8?1:n)}}
 function dig(p,w,depth,A,Z,n,ext){const M=p.moves(w,.9,n);if(!M.length)return 0;if(M[0][0]>=1e9)return 1e7+depth;
  if(M[0][0]>=1e8){if(ext>10)return p.sum*w;const i=M[0][1];p.put(i,w);const v=-dig(p,-w,depth,-Z,-A,n,ext+1);p.pop(i);return v}
  if(depth<=0)return p.sum*w+M[0][0]*.5;for(const [,i] of M){p.put(i,w);const v=-dig(p,-w,depth-1,-Z,-A,n,ext);p.pop(i);if(v>A)A=v;if(A>=Z)break}return A}
 function think(b,me,depth,n=10){const p=new Pos(b),M=p.moves(me,depth?.9:.8,n);if(!depth||M.length<2||M[0][0]>=1e8)return M[0][1];let A=-1e18,m=M[0][1];for(const [,i] of M){p.put(i,me);const v=-dig(p,-me,depth-1,-1e18,-A,n,0);p.pop(i);if(v>A){A=v;m=i}}return m}
 const FOES=[...Gomoku.PANEL.map(([three,rush,defense])=>(b,w)=>Gomoku.move(b,w,{...Gomoku.BASE,three,rush,defense})),(b,w)=>think(b,w,0),(b,w)=>think(b,w,2),(b,w)=>think(b,w,4)];
 const FOE=['陪练 1','陪练 2','陪练 3','陪练 4','陪练 5','强陪练 6','强陪练 7','强陪练 8'];
 // 随机开局：中间 5×5 里交替放 4 颗子
 const opening=R=>{const c=[];for(let r=5;r<10;r++)for(let k=5;k<10;k++)c.push(r*S+k);for(let i=c.length-1;i>0;i--){const j=R()*(i+1)|0;[c[i],c[j]]=[c[j],c[i]]}return c.slice(0,4)};
 const LAST=180;                              // 下到 180 手还没分出胜负，算平局
 async function gomoku(ask,{seed,rounds,budget=1e9},tell){
  const cases=[];let got=0,n=0,spent=0,late=0;const all=FOES.length*rounds*2;
  for(let f=0;f<FOES.length;f++){const games=[];
   for(let k=0;k<rounds;k++){const open=opening(rng(mixSeed(seed,f,k)));
    for(const me of [1,-1]){const b=Array(N).fill(0),moves=open.slice();moves.forEach((m,i)=>b[m]=i%2?-1:1);let win=0;
     while(moves.length<LAST){const w=moves.length%2?-1:1;let m;
      if(w===me){if(spent>budget){win=-me;late++;break}const t=now();const [r,c]=await ask({board:b.map(v=>v*me||0)});spent+=now()-t;m=r*S+c;if(b[m]!==0)throw Object.assign(Error(`第 ${moves.length+1} 手下在第 ${r} 行第 ${c} 列，可是那里已经有棋子了。`),{student:true})}
      else m=FOES[f](b,w);
      b[m]=w;moves.push(m);if(Gomoku.five(b,m)){win=w;break}}
     const res=win===me?1:win?0:.5;got+=res;games.push({moves,color:me,res});tell?.(++n,all)}}
   const w=games.filter(g=>g.res===1).length,d=games.filter(g=>g.res===.5).length;cases.push({name:FOE[f],text:`${w} 胜 ${d} 平 ${games.length-w-d} 负`,ok:games.reduce((a,g)=>a+g.res,0)/games.length,games})}
  const rate=got/all;return {raw:rate,level:[.6,.85],metric:Math.round(rate*1000)/10,unit:'%',note:late?`算得太慢，有 ${late} 盘没下完，按输计算。`:'',cases}}

 // ---- 无人车：Track02 一圈 ----
 async function car(ask,_,tell){const r=await Car.drive(ask);tell?.(1,1);
  return {raw:r.done?r.time:null,part:30*r.progress,level:[26.4,17.3],metric:r.done?Math.round(r.time*100)/100:null,unit:'秒',note:r.done?'':`跑到 ${Math.round(r.progress*100)}% 时${r.reason}。`,cases:[{name:'Track02',text:r.done?r.time.toFixed(2)+' 秒':r.reason,ok:r.done?1:0,run:r}]}}

 // ---- PLC：同一个工站，连跑 5 种工况；皮带可以调速 ----
 const SHIFT=[{name:'正常'},{name:'气压低',air:.5},{name:'颜色抖动',flick:.5},{name:'来料乱',mess:true},{name:'急停三次',stops:3}],DT=.2;
 async function station(ask,c,seed){
  const R=rng(seed),q=[...'RRRRRRGGGGGG'];for(let i=11;i>0;i--){const j=R()*(i+1)|0;[q[i],q[j]]=[q[j],q[i]]}
  const wrong=q.map(()=>[R()<(c.flick||0),R()<(c.flick||0)]),gaps=q.map(()=>c.mess?1.1+R()*2.2:1.6),stops=c.stops?[0,1,2].map(k=>{const a=Math.round((3+k*8+R()*6)*5)/5;return [a,a+1.6]}):[[18,20]];
  const s={t:0,n:0,boxes:[],id:0,cyl:0,v:0,right:0,wrong:0,unsafe:0,bad:false},frames=[],bin=[],pass=[],seen={},air=c.air||1,LIMIT=80;let push=false,first=true;
  const snap=e=>frames.push({t:s.t,cyl:s.cyl,v:s.v,motor:s.v>0,push,stop:e,boxes:s.boxes.map(b=>({id:b.id,color:b.color,x:b.x})),right:s.right,wrong:s.wrong,unsafe:s.unsafe,bin:bin.length,pass:pass.length});
  const halted=()=>stops.some(([a,b])=>s.t>=a-1e-9&&s.t<b-1e-9);snap(false);
  for(;;){
   const estop=halted(),at=s.boxes.find(b=>b.x>=4.6&&b.x<=5.4);let red=false;if(at){const k=seen[at.id]=(seen[at.id]||0)+1;red=at.color==='R';if(k<=2&&wrong[at.id-1][k-1])red=!red}
   const home=s.cyl<=.001;let [want,p]=await ask({new:first,io:{t:s.t,estop,part:!!at,red,near:s.boxes.some(b=>b.x>=3.2&&b.x<4.6),home,out:s.cyl>=.999}});first=false;want=clamp(want,0,2.4);
   const unsafe=(estop&&(want>0||p))||(want>0&&(p||!home));if(unsafe&&!s.bad)s.unsafe++;s.bad=unsafe;
   push=p&&!estop;const go=estop||push||!home?0:want;s.v=go<s.v?Math.max(go,s.v-2.4):Math.min(go,s.v+1.2);
   const old=s.cyl;s.cyl=clamp(old+(push?DT*2*air:-DT*2*air),0,1);
   if(old<.99&&s.cyl>=.99&&at){s.boxes.splice(s.boxes.indexOf(at),1);bin.push(at.color);at.color==='R'?s.right++:s.wrong++}
   if(s.v>0){for(const b of s.boxes)b.x=Math.round((b.x+DT*s.v)*1e4)/1e4;if(s.id<12&&s.boxes.every(b=>b.x>gaps[s.id]))s.boxes.push({id:++s.id,color:q[s.id-1],x:0});
    for(const b of s.boxes.slice())if(b.x>=8){s.boxes.splice(s.boxes.indexOf(b),1);pass.push(b.color);b.color==='G'?s.right++:s.wrong++}}
   s.n++;s.t=Math.round(s.n*DT*100)/100;snap(halted());if(s.id===12&&!s.boxes.length||s.t>=LIMIT)break}
  const miss=12-s.right;return {frames,bin,pass,time:s.t,right:s.right,wrong:s.wrong,unsafe:s.unsafe,cost:s.t+5*miss+5*s.unsafe}}
 async function plc(ask,{seed},tell){const cases=[];let T=0;for(let i=0;i<SHIFT.length;i++){const r=await station(ask,SHIFT[i],mixSeed(seed,77,i));T+=r.cost;cases.push({name:SHIFT[i].name,text:`对 ${r.right}${r.unsafe?` 违规 ${r.unsafe}`:''}，${r.time.toFixed(1)} 秒`,ok:r.right===12&&!r.unsafe?1:0,run:r});tell?.(i+1,SHIFT.length)}
  const miss=cases.reduce((a,c)=>a+12-c.run.right,0),bad=cases.reduce((a,c)=>a+c.run.unsafe,0);return {raw:T,level:[203,134],metric:Math.round(T*10)/10,unit:'秒',note:miss||bad?`含罚时：分错或没分完 ${miss} 件，违规 ${bad} 次，每个加 5 秒。`:'60 件全部分对，没有违规。',cases}}

 // ---- 机械臂：5 张随机图纸，每张 8 个按钮、4 个夹具 ----
 const V0=80,VT=20,PAD=Arm.PAD,flat=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 function sheet(seed){const R=rng(seed),B=[],P=[];let g=0;while(B.length<4&&g++<6000){const w=Math.round(14+R()*16),d=Math.round(14+R()*16),x=Math.round(12+R()*(96-w)),y=Math.round(12+R()*(96-d)),b={x:[x,x+w],y:[y,y+d],h:Math.round(22+R()*42)};if(B.every(o=>b.x[1]+14<o.x[0]||x>o.x[1]+14||b.y[1]+14<o.y[0]||y>o.y[1]+14))B.push(b)}
  g=0;while(P.length<8&&g++<9000){const x=Math.round(8+R()*104),y=Math.round(8+R()*104);if(B.some(b=>x>b.x[0]-PAD-6&&x<b.x[1]+PAD+6&&y>b.y[0]-PAD-6&&y<b.y[1]+PAD+6))continue;if(P.some(p=>flat(p,[x,y])<16))continue;P.push([x,y])}
  return B.length<4||P.length<8?sheet(seed+1):{points:Object.fromEntries(P.map((p,i)=>['ABCDEFGH'[i],p])),blocks:B}}
 // 从 a 到 b 会不会撞上夹具 f：返回撞上的位置 0~1，不撞返回 null
 function crash(a,b,f){let lo=0,hi=1;for(const [i,r] of [[0,f.x],[1,f.y]]){const d=b[i]-a[i],p=r[0]-PAD,q=r[1]+PAD;if(Math.abs(d)<1e-9){if(a[i]<=p||a[i]>=q)return null;continue}let u=(p-a[i])/d,v=(q-a[i])/d;if(u>v)[u,v]=[v,u];lo=Math.max(lo,u);hi=Math.min(hi,v);if(lo>=hi)return null}
  const z=t=>a[2]+(b[2]-a[2])*t;if(Math.min(z(lo),z(hi))>=f.h-1e-9)return null;return z(lo)<f.h?lo:lo+(z(lo)-f.h)/(z(lo)-z(hi))*(hi-lo)}
 function walk(L,path){let p=[0,0,20],t=0,hit=null;const steps=[],done=[],names=Object.keys(L.points);
  const last=path.at(-1);if(last&&(Math.hypot(last[0],last[1])>1)){const z=Math.max(last[2],...L.blocks.map(b=>b.h));path=[...path,[last[0],last[1],z],[0,0,z]]}
  for(const q of path){const d=Math.hypot(q[0]-p[0],q[1]-p[1],q[2]-p[2]);if(d<1e-9)continue;const down=q[2]<=10.001&&p[2]>10.001,slow=down?Math.min(d,10,p[2]-q[2]):0,dur=(d-slow)/V0+slow/VT;let part=1;
   for(const f of L.blocks){const e=crash(p,q,f);if(e!==null&&e<part){part=e;hit={f,at:p.map((v,i)=>v+(q[i]-v)*e)}}}
   steps.push({from:p,to:q,t0:t,duration:dur*1000,part,line:0});t+=dur*part;if(hit)break;
   if(down&&p[2]>=19.999){const k=names.find(k=>flat(L.points[k],q)<.6);if(k&&!done.includes(k)){done.push(k);steps.at(-1).press=k}}p=q;if(t>200)break}
  return {steps,time:t,hit,done,ok:!hit&&done.length===names.length}}
 // 不看夹具时最短的总路程（动态规划），用来给每张图纸定 100 分的标准，不含任何绕行方法
 function ideal(L){const P=[[0,0],...Object.values(L.points)],n=P.length,F=1<<(n-1),leg=(a,b)=>2*Math.hypot(flat(P[a],P[b])/2,10)/V0,D=Array.from({length:F},()=>Array(n).fill(1e9));for(let j=1;j<n;j++)D[1<<(j-1)][j]=leg(0,j);
  for(let m=1;m<F;m++)for(let j=1;j<n;j++){if(!(m>>(j-1)&1)||D[m][j]>1e8)continue;for(let k=1;k<n;k++)if(!(m>>(k-1)&1)){const v=D[m][j]+leg(j,k),q=m|1<<(k-1);if(v<D[q][k])D[q][k]=v}}
  return Math.min(...D[F-1].slice(1).map((v,i)=>v+leg(i+1,0)))+(n-1)*(10/VT-10/V0)}
 const simple=L=>{const z=Math.max(...L.blocks.map(b=>b.h));return walk(L,[[0,0,z],...Object.values(L.points).flatMap(p=>[[...p,z],[...p,10],[...p,z]]),[0,0,z]]).time};
 async function arm(ask,{seed},tell){const cases=[];let T=0,A=0,B=0;for(let i=0;i<5;i++){const L=sheet(mixSeed(seed,99,i));const path=await ask({points:L.points,blocks:L.blocks.map(b=>({x1:b.x[0],x2:b.x[1],y1:b.y[0],y2:b.y[1],h:b.h}))}),r=walk(L,path),a=simple(L);A+=a;B+=ideal(L)*1.03;
   // 撞了或漏按：按最笨的走法计时，再每个没按到的加 5 秒
   const miss=Object.keys(L.points).length-r.done.length;T+=r.ok?r.time:Math.max(r.time,a)+5*miss+(r.hit?5:0);cases.push({name:'图纸 '+(i+1),text:r.ok?r.time.toFixed(1)+' 秒':r.hit?`撞夹具，按了 ${r.done.length} 个`:`漏按 ${miss} 个`,ok:r.ok?1:0,run:r,sheet:L});tell?.(i+1,5)}
  const bad=cases.filter(c=>!c.ok).length;return {raw:T,level:[A*.85,B],metric:Math.round(T*10)/10,unit:'秒',note:bad?`有 ${bad} 张图纸没完成，按最慢的走法计时，再加罚时。`:'5 张图纸全部完成。',cases}}

 // ---- 填空版：沿用原来的 100 分规则，乘 0.6 ----
 function fill(id,v){const r=id==='gomoku'?Gomoku.match(v):id==='car'?Car.run(v):id==='plc'?Plc.run(v):Arm.run({order:v.order,z:v.z,go:Number(v.go)});return {run:r,score:tidy(SCORE[id](r)*FILL)}}
 const now=()=>globalThis.performance?.now?.()??Date.now();
 const PLAY={gomoku,car,plc,arm},PRACTICE={gomoku:{seed:20306,rounds:2,budget:60000},car:{seed:0},plc:{seed:20262},arm:{seed:20263}};
 async function play(id,ask,set,tell){const r=await PLAY[id](ask,set,tell);r.score=tidy(r.raw===null?r.part:points(id,r.raw,r.level[0],r.level[1]*(set.k||1)));return r}
 return {fill,play,points,PRACTICE,Pos,crash,sheet,walk,ideal,simple,opening,think,FOES,FOE,mixSeed,rng,FILL}
})();
