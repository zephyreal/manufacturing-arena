// 一行一条 JSON，从标准输入读、往标准输出写
const enc=new TextEncoder(),dec=new TextDecoder(),chunk=new Uint8Array(65536);let held='';
export function read(){for(;;){const i=held.indexOf('\n');if(i>=0){const s=held.slice(0,i);held=held.slice(i+1);return JSON.parse(s)}const n=Deno.stdin.readSync(chunk);if(n===null)Deno.exit(0);held+=dec.decode(chunk.subarray(0,n),{stream:true})}}
export function write(o){let b=enc.encode(JSON.stringify(o)+'\n');while(b.length)b=b.subarray(Deno.stdout.writeSync(b))}
export function engine(names,last){const at=new URL('../web/engine/',import.meta.url);return new Function(names.map(n=>Deno.readTextFileSync(new URL(n+'.js',at))).join('\n;\n')+'\n;return '+last)()}
