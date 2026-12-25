// ===== 运行学生的 Python 函数 =====
// 浏览器里放在 Worker 中，服务器上放在隔离进程中，用的是同一份。
async function makePlayer(loadPyodide,options,kit){
 const py=await loadPyodide(options),said=[];const hear=s=>{if(said.length<60)said.push(String(s).slice(0,300))};py.setStdout({batched:hear});py.setStderr({batched:hear});
 let car=null;
 // 五子棋的“试下”棋盘：落子、悔棋、挑候选点、估分
 class Try{constructor(b){this.p=new Referee.Pos(b);this.who=1;this.past=[];this.over=false}
  best(n){return this.p.moves(this.who,.9,clamp(Math.round(n),1,60)).map(([,i])=>[i/15|0,i%15])}
  play(r,c){const i=r*15+c;if(!(r>=0&&r<15&&c>=0&&c<15)||this.p.b[i])return false;this.past.push([i,this.over]);this.p.put(i,this.who);if(Gomoku.five(this.p.b,i))this.over=true;this.who=-this.who;return true}
  undo(){if(!this.past.length)return false;const [i,o]=this.past.pop();this.p.pop(i);this.over=o;this.who=-this.who;return true}
  score(){if(this.over)return -1e7;const M=this.p.moves(this.who,.9,1);if(!M.length)return 0;return M[0][0]>=1e9?1e7:M[0][0]>=1e8?this.p.sum*this.who:this.p.sum*this.who+M[0][0]*.5}}
 let mark=null;const tools={game:b=>new Try(b.toJs?b.toJs():[...b]),aim(d,side){const [a,x,y]=Car.aim(car,+d,+side);mark=[x,y];return a},curve:(a,b)=>Car.curve(car,+a,+b),bend:d=>Car.curve(car,0,+d,true)};
 py.globals.set('_tools',tools);py.runPython(kit);const load=py.globals.get('safe_load'),ask=py.globals.get('safe_ask');let id='';
 const fail=(line,message)=>Object.assign(Error(message),{student:true,line:line??null});
 return {said,
  load(module,code){id=module;said.length=0;const e=load(module,code);if(e){const [line,text]=e.toJs();e.destroy();throw fail(line,text)}},
  ask(msg){if(id==='car'){car=msg;mark=null;const {speed,offset,heading,progress,time}=msg;msg={speed,offset,heading,progress,time}}
   const p=py.toPy(msg),r=ask(p),[ok,v]=r.toJs({depth:4});r.destroy();p.destroy();if(!ok)throw fail(v[0],v[1]);return id==='car'?[...v,...(mark||[])]:v}}}
