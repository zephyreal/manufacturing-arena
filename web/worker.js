// 学生的 Python 在这里运行：和页面隔开，卡住了可以整个关掉重来。
// 服务器给这个文件加了单独的安全策略，里面的代码连不上账号和提交接口。
const PY='py-0.29.4/',RAW=13.9e6,real=self.fetch.bind(self);let got=0;
// 数一数下载了多少，给页面画进度
self.fetch=async(u,o)=>{const r=await real(u,o);if(!r.ok||!r.body)return r;
 return new Response(r.body.pipeThrough(new TransformStream({transform(c,t){got+=c.byteLength;postMessage({kind:'load',part:Math.min(.98,got/RAW)});t.enqueue(c)}})),{status:r.status,headers:r.headers})};
importScripts(PY+'pyodide.js','engine/data.js','engine/gcode.js','engine/core.js','engine/referee.js','engine/player.js');
const ready=(async()=>{const kit=await(await self.fetch('engine/kit.py')).text(),p=await makePlayer(loadPyodide,{indexURL:new URL(PY,location.href).href},kit);postMessage({kind:'ready'});return p})();
ready.catch(e=>postMessage({kind:'broken',message:String(e?.message||e)}));
onmessage=async({data:{id,module,code,k}})=>{
 let player;try{player=await ready}catch{return}
 const say=m=>postMessage({...m,id});say({kind:'start'});
 try{
  player.load(module,code);let beat=performance.now(),spent=0,calls=0;
  const r=await Referee.play(module,q=>{const a=performance.now(),out=player.ask(q),b=performance.now();spent+=b-a;calls++;if(b-beat>250){beat=b;say({kind:'beat'})}return out},{...Referee.PRACTICE[module],k},(n,all)=>say({kind:'tell',n,all}));
  say({kind:'done',result:r,spent,calls,said:player.said.slice()})
 }catch(e){say({kind:'wrong',line:e.line??null,message:e.student?e.message:'运行中断了，可能是内存用完或者递归太深。',said:player.said.slice(),broken:!e.student})}};
