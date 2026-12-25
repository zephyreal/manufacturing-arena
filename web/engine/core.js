// ===== 规则引擎：填空版的四个项目，以及无人车的函数版 =====
// 与课程原有的 Python 引擎逐项核对过；浏览器和服务器用的是同一份。
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

// ---- 无人车：移植自 gp_mpc_racing/engine.py（单轨车辆模型，Track02，最大转角 30°） ----
const Car=(()=>{
 const DT=.15,STEER=30*Math.PI/180,LEN=3.8,WID=1.6,P=DATA.points,N=P.length;
 const wrap=x=>{const t=2*Math.PI;return ((x+Math.PI)%t+t)%t-Math.PI};
 const len=[],dist=[0];
 for(let i=0;i<N;i++){const p=P[i],q=P[(i+1)%N],l=Math.hypot(q[0]-p[0],q[1]-p[1]);len.push(l);dist.push(dist[i]+l)}
 const total=dist[N];
 function point(s){s=((s%total)+total)%total;let a=0,b=N;while(a<b){const m=(a+b)>>1;if(dist[m]<=s)a=m+1;else b=m}
  const i=Math.min(N-1,a-1),p=P[i],q=P[(i+1)%N],t=(s-dist[i])/Math.max(len[i],1e-9);
  return [p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1]),Math.atan2(q[1]-p[1],q[0]-p[0])]}
 function project(x,y,prev){let best=null;
  for(let i=0;i<N;i++){
   if(prev!==null&&prev!==undefined){const g=(((dist[i]-prev+total/2)%total)+total)%total-total/2;if(Math.abs(g)>=18)continue}
   const p=P[i],q=P[(i+1)%N],dx=q[0]-p[0],dy=q[1]-p[1],t=clamp(((x-p[0])*dx+(y-p[1])*dy)/Math.max(len[i]**2,1e-9),0,1);
   const xx=p[0]+t*dx,yy=p[1]+t*dy,d=Math.hypot(x-xx,y-yy);
   if(!best||d<best[0])best=[d,(dist[i]+t*len[i])%total,Math.atan2(dy,dx)]}
  return best}
 function derivative(x,u,grip){
  const psi=x[2],vx=x[3],vy=x[4],r=x[5],delta=clamp(u[0],-STEER,STEER),pedal=clamp(u[1],-1,1),mass=500,inertia=600;
  const ar=Math.atan2(vy-1.5*r,Math.max(vx,.5)),af=Math.atan2(vy+.9*r,Math.max(vx,.5))-delta;
  const pace=(a,b,d)=>-grip*d*Math.sin(8*Math.atan(b*a+.5*(b*a-Math.atan(b*a))));
  const fyf=pace(af,.4,4560.4),fyr=pace(ar,.45,4000),force=pedal*(pedal>=0?4000:8000);
  const ax=(force*.5+force*.5*Math.cos(delta)-fyf*Math.sin(delta))/mass+vy*r-.012*vx*vx;
  const ay=(fyr+force*.5*Math.sin(delta)+fyf*Math.cos(delta))/mass-vx*r;
  const rr=(.9*(fyf*Math.cos(delta)+force*.5*Math.sin(delta))-1.5*fyr)/inertia;
  return [vx*Math.cos(psi)-vy*Math.sin(psi),vx*Math.sin(psi)+vy*Math.cos(psi),r,ax,ay,rr]}
 function step(x,u,grip){let y=x.slice();const h=DT/5;
  for(let k=0;k<5;k++){const a=derivative(y,u,grip),mid=y.map((v,i)=>v+h*.5*a[i]),b=derivative(mid,u,grip);y=y.map((v,i)=>v+h*b[i])}
  y[2]=wrap(y[2]);return y}
 const atan=(a)=>Math.atan2(Math.sin(a),Math.cos(a));
 // 三个数就是学生要填的：往前看几米、直道速度、弯道速度。其余与 student/agent.py 的示例相同。
 function run({look,straight,corner},laps=1,maxTime=300){
  const grip=1-.03*(1%3);let state=DATA.initial.slice(),s=project(state[0],state[1],null)[1],along=null,progress=0,t=0,last=0,gate=1;
  const lapTimes=[],frames=[{t:0,x:state[0],y:state[1],yaw:state[2],v:state[3],p:0}];let status='running',reason='';
  while(status==='running'){
   const pr=project(state[0],state[1],along);along=pr[1];
   const L=Math.max(1,look),target=point(along+L),alpha=atan(Math.atan2(target[1]-state[1],target[0]-state[0])-state[2]);
   const steer=clamp(Math.atan2(2*2.4*Math.sin(alpha),L)/STEER,-1,1);
   let turn=0,h0=point(along)[2];for(let i=1;i<=15;i++){const h=point(along+15*i/15)[2];turn+=Math.abs(atan(h-h0));h0=h}
   const want=turn*180/Math.PI>60?corner:straight,pedal=clamp(.25*(want-state[3])+.1,-1,1);
   state=step(state,[steer*STEER,pedal],grip);t=Math.round((t+DT)*1e8)/1e8;
   const q=project(state[0],state[1],s),ds=(((q[1]-s+total/2)%total)+total)%total-total/2;
   if(Math.abs(ds)>Math.max(5,DT*Math.hypot(state[3],state[4])*2)){status='failed';reason='沿程跳变';break}
   const before=progress;s=q[1];progress+=ds;
   while(progress>=gate*total/24)gate++;
   const fin=Math.floor(progress/total);
   if(fin>lapTimes.length&&gate>fin*24){const cross=t-DT+DT*(fin*total-before)/Math.max(ds,1e-9);lapTimes.push(cross-last);last=cross}
   let out=false;
   for(const f of [-LEN/2,LEN/2])for(const d of [-WID/2,WID/2]){
    const px=state[0]+f*Math.cos(state[2])-d*Math.sin(state[2]),py=state[1]+f*Math.sin(state[2])+d*Math.cos(state[2]);
    if(project(px,py,s)[0]>DATA.width/2)out=true}
   if(out){status='failed';reason='车身出界'}
   else if(state[3]<0||Math.abs(Math.atan2(state[4],Math.max(state[3],.01)))>80*Math.PI/180){status='failed';reason='侧滑失控'}
   else if(lapTimes.length>=laps)status='completed';
   else if(t>=maxTime){status='timeout';reason='超过最长时间'}
   frames.push({t,x:state[0],y:state[1],yaw:state[2],v:state[3],p:progress/(laps*total)})}
  return {done:status==='completed',reason,time:status==='completed'?last:t,progress:clamp(progress/(laps*total),0,1),frames}}
 // ---- 函数版：ask(状态) 返回 [前轮转角(度，左为正), 目标车速] ----
 const STATE=(st,along,prog,t)=>{const pc=point(along);return {x:st[0],y:st[1],yaw:st[2],speed:st[3],s:along,offset:-(st[0]-pc[0])*Math.sin(pc[2])+(st[1]-pc[1])*Math.cos(pc[2]),heading:atan(st[2]-pc[2])*180/Math.PI,progress:prog/total,time:t}};
 // 要开到前方 d 米（再往左偏 side 米）处，前轮该打多少度
 function aim(c,d,side=0){const L=Math.max(1,d),p=point(c.s+L),x=p[0]-side*Math.sin(p[2]),y=p[1]+side*Math.cos(p[2]),a=atan(Math.atan2(y-c.y,x-c.x)-c.yaw);return [Math.atan2(2*2.4*Math.sin(a),L)*180/Math.PI,x,y]}
 // 前方 a~b 米一共拐了多少度：左拐为正；both=true 时左右都算正
 function curve(c,a,b,both=false){let h0=point(c.s+a)[2],sum=0;const n=Math.max(1,Math.round(b-a));for(let i=1;i<=n;i++){const h=point(c.s+a+(b-a)*i/n)[2],d=atan(h-h0);sum+=both?Math.abs(d):d;h0=h}return sum*180/Math.PI}
 async function drive(ask,maxTime=90){
  const grip=1-.03*(1%3);let state=DATA.initial.slice(),s=project(state[0],state[1],null)[1],along=null,progress=0,t=0,gate=1,time=0,done=false,reason='';const frames=[{t:0,x:state[0],y:state[1],yaw:state[2],v:state[3],p:0}];
  while(!done&&!reason){
   along=project(state[0],state[1],along)[1];const [deg,want,ax,ay]=await ask(STATE(state,along,progress,t));
   const steer=clamp(deg*Math.PI/180/STEER,-1,1),pedal=clamp(.25*(want-state[3])+.1,-1,1);
   if(ax!=null){frames.at(-1).ax=ax;frames.at(-1).ay=ay}
   state=step(state,[steer*STEER,pedal],grip);t=Math.round((t+DT)*1e8)/1e8;
   const q=project(state[0],state[1],s),ds=(((q[1]-s+total/2)%total)+total)%total-total/2,before=progress;s=q[1];
   if(Math.abs(ds)>Math.max(5,DT*Math.hypot(state[3],state[4])*2)){reason='偏离赛道';break}
   progress+=ds;while(progress>=gate*total/24)gate++;
   if(progress>=total&&gate>24){done=true;time=t-DT+DT*(total-before)/Math.max(ds,1e-9)}
   for(const f of [-LEN/2,LEN/2])for(const d of [-WID/2,WID/2])if(!done&&!reason&&project(state[0]+f*Math.cos(state[2])-d*Math.sin(state[2]),state[1]+f*Math.sin(state[2])+d*Math.cos(state[2]),s)[0]>DATA.width/2)reason='车身出界';
   if(!done&&!reason&&(state[3]<0||Math.abs(Math.atan2(state[4],Math.max(state[3],.01)))>80*Math.PI/180))reason='侧滑失控';
   if(!done&&!reason&&t>=maxTime)reason='超过 '+maxTime+' 秒';
   frames.push({t,x:state[0],y:state[1],yaw:state[2],v:state[3],p:clamp(progress/total,0,1)})}
  return {done,reason,time:done?time:t,progress:done?1:clamp(progress/total,0,1),frames}}
 return {run,drive,aim,curve,point,total,LEN,WID}
})();

// ---- 五子棋：移植自 arena_engine.rule_move / arena/agent.py（棋型打分，先赢后堵） ----
const Gomoku=(()=>{
 const S=15,DIR=[[0,1],[1,0],[1,1],[1,-1]],BASE={four:10000,rush:1000,three:1000,sleep3:100,two:100,sleep2:10,defense:1.1};
 // 返回某方在 (r,c) 落子后四个方向的棋型分；连五返回 Infinity。
 function value(b,r,c,who,w){let sum=0;
  for(const [dr,dc] of DIR){let n=1,open=0;
   for(const sg of [1,-1]){let y=r+sg*dr,x=c+sg*dc;while(y>=0&&y<S&&x>=0&&x<S&&b[y*S+x]===who){n++;y+=sg*dr;x+=sg*dc}
    if(y>=0&&y<S&&x>=0&&x<S&&b[y*S+x]===0)open++}
   if(n>=5)return Infinity;if(!open||n<2)continue;
   sum+=n===4?(open===2?w.four:w.rush):n===3?(open===2?w.three:w.sleep3):(open===2?w.two:w.sleep2)}
  return sum}
 function move(b,me,w){let best=-1,top=-Infinity,near=0,block=-1;
  for(let r=0;r<S;r++)for(let c=0;c<S;c++){const i=r*S+c;if(b[i])continue;let ok=false;
   for(let y=Math.max(0,r-2);y<=Math.min(S-1,r+2)&&!ok;y++)for(let x=Math.max(0,c-2);x<=Math.min(S-1,c+2);x++)if(b[y*S+x]){ok=true;break}
   if(!ok)continue;const a=value(b,r,c,me,w);if(a===Infinity)return i;const d=value(b,r,c,-me,w);if(d===Infinity){if(block<0)block=i;continue}
   const v=a+w.defense*d,k=-Math.abs(r-7)-Math.abs(c-7);if(v>top||v===top&&k>near){top=v;near=k;best=i}}
  if(block>=0)return block;if(best>=0)return best;return b[112]?b.indexOf(0):112}
 function five(b,i){const who=b[i],r=(i/S)|0,c=i%S;return DIR.some(([dr,dc])=>{let n=1;for(const sg of [1,-1]){let y=r+sg*dr,x=c+sg*dc;while(y>=0&&y<S&&x>=0&&x<S&&b[y*S+x]===who){n++;y+=sg*dr;x+=sg*dc}}return n>=5})}
 function game(open,black,white){const b=Array(S*S).fill(0),moves=open.slice();moves.forEach((m,i)=>b[m]=i%2?-1:1);
  while(moves.length<S*S){const who=moves.length%2?-1:1,m=move(b,who,who===1?black:white);b[m]=who;moves.push(m);if(five(b,m))return {moves,winner:who}}
  return {moves,winner:0}}
 // 五个陪练，每人 4 盘（两个开局，各执黑白一次），一共 20 盘。
 const PANEL=[[1500,200,.9,[0,5]],[200,200,1.3,[6,1]],[5000,200,.3,[0,5]],[1500,100,.6,[1,6]],[100,100,1.1,[4,9]]];
 function match({three,rush,defense}){const me={...BASE,three,rush,defense},games=[];let win=0,draw=0;
  PANEL.forEach(([a,b,d,open],k)=>{const foe={...BASE,three:a,rush:b,defense:d};
   for(const o of open)for(const color of [1,-1]){const g=color===1?game(DATA.openings[o],me,foe):game(DATA.openings[o],foe,me);
    const res=g.winner===color?1:g.winner===0?.5:0;win+=res===1;draw+=res===.5;games.push({...g,color,res,foe:k+1,open:DATA.openings[o].length})}});
  return {win,draw,lose:20-win-draw,score:(win+draw/2)*5,games}}
 return {BASE,game,move,five,match,value,PANEL}
})();

// ---- PLC 分拣：移植自 plc_lab/engine.py（5 Hz，12 件，第 18–21 秒急停，同一评分表） ----
const Plc=(()=>{
 const DT=.2,LIMIT=120;
 // 三个空：推哪种工件、推的时候电机停不停、推杆保持多少秒。
 function run({kind,motor,hold}){
  const s={t:0,step:0,queue:[...DATA.colors],boxes:[],id:0,feed:0,cyl:0,motor:false,push:false,right:0,wrong:0,unsafe:0,bad:false,done:false};
  const frames=[];let pushing=0,phase=0,note=[];const bin=[],pass=[];
  const snap=e=>frames.push({t:s.t,cyl:s.cyl,motor:s.motor,push:s.push,stop:e,boxes:s.boxes.map(b=>({...b})),right:s.right,wrong:s.wrong,unsafe:s.unsafe,bin:bin.length,pass:pass.length});
  snap(false);
  while(!s.done){
   const estop=s.t>=18&&s.t<21,at=s.boxes.find(b=>b.x>=4.6&&b.x<=5.4),home=s.cyl<=.001;
   const hit=!!at&&(kind==='all'||(kind==='red')===(at.color==='R'));
   // ---- 学生程序 ----
   let m=false,p=false;
   if(estop){phase=0;pushing=0}
   else{
    if(phase===0&&hit){phase=1;pushing=0}
    if(phase===1){if(pushing>=hold-1e-9){phase=2}else{p=true;pushing+=DT}}
    if(phase===2&&home)phase=0;
    if(phase===0){m=home;p=false}else m=motor==='run'}
   // ---- 设备与安全规则（与 engine.step 相同） ----
   const unsafe=(estop&&(m||p))||(m&&(p||!home));
   if(unsafe&&!s.bad){s.unsafe++;note.push([s.t,'违反互锁'])}s.bad=unsafe;
   s.push=p&&!estop;s.motor=m&&!estop&&!s.push&&home;
   const old=s.cyl;s.cyl=clamp(old+(s.push?DT*2:-DT*2),0,1);
   if(old<.99&&s.cyl>=.99&&at){s.boxes.splice(s.boxes.indexOf(at),1);bin.push(at.color);at.color==='R'?s.right++:s.wrong++;note.push([s.t,at.color==='R'?'推走红件':'误推绿件'])}
   if(s.motor){
    if(s.queue.length&&s.t>=s.feed&&s.boxes.every(b=>b.x>1.5)){s.boxes.push({id:++s.id,color:s.queue.shift(),x:0});s.feed=s.t+2.2}
    for(const b of s.boxes)b.x=Math.round((b.x+DT*1.2)*1e4)/1e4;
    for(const b of s.boxes.slice())if(b.x>=8){s.boxes.splice(s.boxes.indexOf(b),1);pass.push(b.color);b.color==='G'?s.right++:s.wrong++;if(b.color==='R')note.push([s.t,'漏掉红件'])}}
   s.step++;s.t=Math.round(s.step*DT*100)/100;
   if(!s.queue.length&&!s.boxes.length||s.t>=LIMIT)s.done=true;
   snap(estop)}
  const quality=60*s.right/12,safe=Math.max(0,20-5*s.unsafe),eff=s.right===12&&!s.wrong?20*Math.min(1,45/Math.max(45,s.t)):0;
  return {frames,bin,pass,time:s.t,right:s.right,wrong:s.wrong,unsafe:s.unsafe,note,score:Math.round((quality+safe+eff)*10)/10}}
 return {run}
})();

// ---- 机械臂：沿用 gcode.js 的 G 代码规则；新增一个能比快慢的任务（点 5 个点，绕开 2 个夹具） ----
const Arm=(()=>{
 const PTS={A:[20,24],B:[100,22],C:[60,58],D:[20,98],E:[102,98]};
 const FIX=[{x:[50,70],y:[12,34],h:28},{x:[50,72],y:[88,108],h:52}],PAD=5;
 function code({order,z,go}){const L=['G90','G0 Z'+z];
  for(const k of order){const [x,y]=PTS[k];L.push(go===0?`G0 X${x} Y${y}`:`G1 X${x} Y${y} F1200`,'G1 Z10 F1200','G0 Z'+z)}
  L.push(go===0?'G0 X0 Y0':'G1 X0 Y0 F1200');return L.join('\n')}
 // 线段进入夹具（外扩夹爪半宽）时返回进入位置 0~1，否则 null
 function enter(a,b,f){let lo=0,hi=1;for(const [i,r] of [[0,f.x],[1,f.y]]){const d=b[i]-a[i],p=r[0]-PAD,q=r[1]+PAD;
   if(Math.abs(d)<1e-9){if(a[i]<=p||a[i]>=q)return null;continue}
   let u=(p-a[i])/d,v=(q-a[i])/d;if(u>v)[u,v]=[v,u];lo=Math.max(lo,u);hi=Math.min(hi,v);if(lo>=hi)return null}
  return lo}
 function run(v){const text=code(v),steps=MotionCode.compile(text);let t=0,hit=null,touched=0;const out=[];
  for(const s of steps){let part=1;
   for(const f of FIX){if(s.from[2]>=f.h&&s.to[2]>=f.h)continue;const e=enter(s.from,s.to,f);if(e!==null&&e<part){part=e;hit={f,at:s.from.map((n,i)=>n+(s.to[i]-n)*e),z:s.to[2]}}}
   out.push({...s,t0:t,part});t+=s.duration/1000*part;if(hit&&part<1)break;if(s.to[2]===10)touched++}
  return {steps:out,text,time:t,hit,touched,done:!hit}}
 return {run,code,enter,PTS,FIX,PAD}
})();

// ---- 统一成 100 分 ----
const SCORE={
 gomoku:r=>r.score,
 car:r=>r.done?60+40*clamp((40-r.time)/14,0,1):59*r.progress,
 plc:r=>r.score,
 arm:r=>r.done?60+40*clamp((42-r.time)/35,0,1):r.touched*10
};
const tidy=v=>Math.round(v*10)/10;

