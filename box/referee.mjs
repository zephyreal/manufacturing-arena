// 裁判进程：只跑平台自己的代码。学生的答案一条条从外面递进来。
import {read,write,engine} from './line.mjs';
const {Referee,tidy}=engine(['data','gcode','core','referee'],'{Referee,tidy}');
const job=read(),round=v=>Math.round(v*1000)/1000,trace=r=>r.frames.map(f=>[f.t,f.x,f.y,f.yaw,f.v,f.p].map(round));
try{
 if(job.kind==='fill'){const {run,score}=Referee.fill(job.module,job.values);write({done:{score,trace:job.module==='car'?{done:run.done,time:run.time,frames:trace(run)}:null}})}
 else{const r=await Referee.play(job.module,m=>{write({ask:m});const a=read();if(a.stop)throw Object.assign(Error('stop'),{stop:true});return a.ok},job.set,(n,all)=>write({tell:[n,all]}));
  write({done:{score:r.score,raw:r.raw,level:r.level,metric:r.metric,unit:r.unit,note:r.note,cases:r.cases.map(c=>({name:c.name,text:c.text,ok:c.ok})),trace:job.module==='car'?{done:r.cases[0].run.done,time:r.cases[0].run.time,frames:trace(r.cases[0].run)}:null}})}
}catch(e){write(e.student?{wrong:{line:null,message:e.message}}:e.stop?{stopped:true}:{crash:String(e?.stack||e).slice(0,600)})}
