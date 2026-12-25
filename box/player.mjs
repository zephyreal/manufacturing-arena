// 学生代码进程：没有联网、写文件、读环境变量、执行命令的权限，只能读平台给的几个文件
import {loadPyodide} from '../web/py-0.29.4/pyodide.mjs';
import {read,write,engine} from './line.mjs';
const make=engine(['data','gcode','core','referee','player'],'makePlayer'),kit=Deno.readTextFileSync(new URL('../web/engine/kit.py',import.meta.url));
const wrong=e=>({wrong:{line:e.line??null,message:String(e.message).slice(0,600)}});
const p=await make(loadPyodide,{indexURL:new URL('../web/py-0.29.4/',import.meta.url).pathname},kit);write({ready:true});
const job=read();let bad=null;try{p.load(job.module,job.code)}catch(e){bad=e.student?e:Error('代码没能载入：'+String(e.message).split('\n').slice(-2)[0])}
if(bad)write(wrong(bad));else{write({loaded:true});for(;;){const m=read();try{write({ok:p.ask(m)})}catch(e){write(e.student?wrong(e):{wrong:{line:null,message:'运行中断了，可能是内存用完或者递归太深。'}});break}}}
