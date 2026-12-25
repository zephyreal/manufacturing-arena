// 在 Node 里把引擎、裁判和学生代码的运行壳拼起来，测试用
const fs=require('fs'),path=require('path'),W=path.join(__dirname,'../web/engine/');
const src=['data','gcode','core','referee','player'].map(n=>fs.readFileSync(W+n+'.js','utf8')).join('\n;\n')+'\n;return {DATA,Car,Gomoku,Plc,Arm,SCORE,tidy,clamp,Referee,makePlayer}';
const E=new Function(src)();E.kit=fs.readFileSync(W+'kit.py','utf8');
E.player=async()=>{const {loadPyodide}=await import(process.env.PYODIDE||path.join(__dirname,'../web/py-0.29.4/pyodide.mjs'));return E.makePlayer(loadPyodide,{},E.kit)};
module.exports=E;
