// 引擎和页面上的示例代码。运行：node tests/test_engine.cjs
const assert=require('assert'),fs=require('fs'),path=require('path'),{execFileSync}=require('child_process'),E=require('./harness.cjs'),R=E.Referee;
const {PROJECTS,STARTER,IDS}=new Function(fs.readFileSync(path.join(__dirname,'../web/projects.js'),'utf8')+';return {PROJECTS,STARTER,IDS}')();
const start=id=>Object.fromEntries(PROJECTS[id].holes.map(h=>[h.id,h.read(h.v)])),near=(a,b,e=1e-6)=>assert(Math.abs(a-b)<e,`${a} 应该是 ${b}`);
const T=[];const test=(name,fn)=>T.push([name,fn]);let P;const play=(id,code,set={})=>{P.load(id,code);return R.play(id,m=>P.ask(m),{...R.PRACTICE[id],...set})};

test('填空最高分是 60',()=>{near(R.fill('plc',{kind:'red',motor:'stop',hold:.6}).score,60);near(R.fill('arm',{order:'ACEBD',z:15,go:'0'}).score,60);assert(R.fill('gomoku',{three:1884,rush:1927,defense:.9}).score===54);assert(R.fill('car',{look:7,straight:15,corner:7}).score===59.3)});
test('示例函数和填空的行为一样',async()=>{const v=start('car'),r=await play('car',STARTER.car(v));near(r.cases[0].run.time,R.fill('car',v).run.time);
 const g=start('gomoku');P.load('gomoku',STARTER.gomoku(g));let n=0;for(const m of R.fill('gomoku',g).run.games.slice(0,8)){const b=Array(225).fill(0);m.moves.forEach((q,i)=>{const w=i%2?-1:1;if(i>=m.open&&w===m.color){const [r,c]=P.ask({board:b.map(x=>x*w||0)}),z=r*15+c;const five=(k,who)=>{const d=b.slice();d[k]=who;return E.Gomoku.five(d,k)};
  // 能赢的位置不止一个，或者对手有两处能赢、只能堵一处时，选哪个都一样
  assert(z===q||five(z,w)&&five(q,w)||five(z,-w)&&five(q,-w),`第 ${i+1} 手 ${z} 和 ${q} 不一样`);n++}b[q]=w})}assert(n>100)});
test('每个项目的示例和第一条建议都能跑，建议比示例分高',async()=>{for(const id of IDS){const a=await play(id,STARTER[id](start(id))),b=await play(id,(id==='arm'?'Z = 70\n':'')+PROJECTS[id].fn.ideas[0][2]);console.log('   ',PROJECTS[id].tab,a.score,'→',b.score);assert(a.score>10&&a.score<60);assert(b.score>a.score)}});
test('同样的题，结果每次都一样；换了种子，题就不一样',async()=>{for(const id of ['plc','arm']){const c=STARTER[id](start(id)),a=await play(id,c),b=await play(id,c),d=await play(id,c,{seed:5});assert.equal(a.raw,b.raw);assert.notEqual(a.raw,d.raw)}});
test('分数换算：60 分和 100 分的水平，最多 120',()=>{for(const [id,A,B] of [['gomoku',.6,.85],['car',26.4,17.3],['plc',203,134]]){near(R.points(id,A,A,B),60);near(R.points(id,B,A,B),100);assert(R.points(id,id==='gomoku'?1:B*.5,A,B)<=120);assert(R.points(id,id==='gomoku'?0:A*9,A,B)>=0)}});
test('服务器上的换算和页面一样',()=>{const J=[];for(const [id,A,B] of [['gomoku',.6,.85],['car',26.4,17.3],['plc',203,134],['arm',90.1,43.3]])for(let i=0;i<60;i++)for(const k of [1,.93,1.07]){const raw=id==='gomoku'?i/59:B*(.7+i/20);J.push([id,raw,[A,B],k,E.tidy(R.points(id,raw,A,B*k))])}
 const py=`import ast,sys,json,math\nsrc=open(sys.argv[1],encoding='utf-8').read();t=ast.parse(src);f=[n for n in t.body if isinstance(n,ast.FunctionDef) and n.name=='points'];g={'math':math};exec(compile(ast.Module(f,[]),'app','exec'),g)\nbad=[x for x in json.load(sys.stdin) if abs(g['points'](*x[:4])-x[4])>1e-9]\nprint(len(bad),bad[:3])`;
 const out=execFileSync('python3',['-c',py,path.join(__dirname,'../app.py')],{input:JSON.stringify(J)}).toString();assert(out.startsWith('0 '),out)});
test('不合规矩会被指出来',async()=>{const bad=async(id,c,w)=>{let m='';try{await play(id,c)}catch(e){assert(e.student,e.stack);m=e.message}assert(m.includes(w),`${m} ← 应该提到 ${w}`)};
 await bad('gomoku','def choose_move(board):\n    return 7, 7\n','已经有棋子');await bad('gomoku','def choose_move(board):\n    return 15, 0\n','不在棋盘上');await bad('arm','def plan(p, b):\n    return [(1, 2, 5)]\n','太低');await bad('arm','def plan(p, b):\n    return [(1, 2, 500)]\n','超出');await bad('plc','def scan(io, m):\n    return 1\n','两个值');await bad('car','def control(car):\n    pass\n','return')});
test('撞夹具、漏按、出界、违规都会扣分',async()=>{const a=await play('arm','def plan(points, blocks):\n    return [(*points["A"], 20), (*points["A"], 10), (*points["A"], 20)]\n');assert(a.cases.every(c=>!c.ok)&&a.score<30);
 const c=await play('car','def control(car):\n    return 0, 20\n');assert(c.raw===null&&c.score<30);const p=await play('plc','def scan(io, m):\n    return 1.2, io.part\n');assert(p.cases.some(c=>c.run.unsafe)&&p.score<50)});
(async()=>{P=await E.player();for(const [n,f] of T){await f();console.log('通过',n)}})().catch(e=>{console.error(e);process.exit(1)});
