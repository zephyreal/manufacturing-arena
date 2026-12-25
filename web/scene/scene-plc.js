// ===== PLC 分拣工站：输送带、颜色检测、推料气缸、料箱、三色灯和控制柜 =====
function plcScene(){
 const {paint,matte,metal,glow,acrylic,rbox,drum,lathe,add,rod,bake,canvas,FONT}=Kit,root=new T.Scene(),Q=Math.PI/2,FY=-1.75,set=new T.Group();root.add(set);floor(root,FY-.6,15);
 const alu=metal('#cdd4d8',.36),dark=matte('#2b353a',.55),black=matte('#1b2023',.7),cream=paint('#f4f1e8',.45,.4),teal=paint('#1f7a70',.4,.6),blue=matte('#2f7fd0',.45);
 add(set,rbox(14.6,.6,8.8,.28),paint('#cfcbbf',.62,.2),4.3,FY-.3,.3);add(set,rbox(14.7,.16,8.9,.07),paint('#c8641c',.5,.3),4.3,FY-.44,.3);
 // 地面安全线
 const tape=matte('#f0b429',.7);for(const [w,d,x,z] of [[13.5,.12,4.3,4.2],[.12,2.6,-2.45,2.9],[.12,7.8,11.05,.35]]){const m=add(set,new T.BoxGeometry(w,.012,d),tape,x,FY+.007,z);m.castShadow=false}
 // 机架
 for(const x of [.15,2.75,6.35,7.85])for(const z of [-.74,.74]){add(set,rbox(.24,1.5,.24,.03),alu,x,FY+.85,z);add(set,drum(.2,.1,.03,24),black,x,FY+.05,z)}
 for(const x of [.15,2.75,6.35,7.85])add(set,rbox(.16,.16,1.3,.03),alu,x,FY+.55,0);for(const z of [-.74,.74]){add(set,rbox(2.4,.16,.16,.03),alu,1.45,FY+.55,z);add(set,rbox(1.3,.16,.16,.03),alu,7.1,FY+.55,z)}
 // 输送带
 const loop=new T.Shape();loop.absarc(8.35,0,.21,-Q,Q,false);loop.absarc(-.35,0,.21,Q,Q*3,false);add(set,Kit.slab(loop,1.66,.02,1),black,0,-.1,0);
 const beltTex=canvas(256,256,(g,w)=>{g.fillStyle='#46535a';g.fillRect(0,0,w,w);const R=rng(2);for(let i=0;i<1500;i++){g.fillStyle=R()<.5?'#55646c':'#3a464c';g.globalAlpha=.5;g.fillRect(R()*w,R()*w,3,2)}g.globalAlpha=1;g.strokeStyle='#8ea2ab';g.lineWidth=13;g.beginPath();g.moveTo(96,40);g.lineTo(136,128);g.lineTo(96,216);g.stroke()},{repeat:true});beltTex.repeat.set(7,1);
 const belt=add(set,new T.PlaneGeometry(8.7,1.62),new T.MeshStandardMaterial({map:beltTex,roughness:.8,envMapIntensity:.6}),4,.137,0,-Q);belt.castShadow=false;belt.userData.keep=true;
 // 前侧护栏在推料口断开，工件从这里滑出去
 for(const [x,w,z] of [[4,9.3,-.95],[1.83,4.96,.95],[7.1,3.1,.95]]){add(set,rbox(w,.46,.17,.05),alu,x,-.02,z);add(set,rbox(w-.2,.07,.02,.009),dark,x,-.02,z+Math.sign(z)*.086)}add(set,rbox(1.3,.24,.15,.04),alu,4.93,-.09,.94);
 for(const z of [-.95,.95]){for(const x of [-.35,8.35]){add(set,drum(.27,.12,.03,32),dark,x,-.1,z+Math.sign(z)*.1,Q);add(set,drum(.1,.16,.02,6),alu,x,-.1,z+Math.sign(z)*.13,Q)}}
 for(let x=1;x<8;x+=1)if(Math.abs(x-5)>.6)add(set,rbox(.09,.2,.05,.02),alu,x,.24,-.95);
 // 电机
 add(set,rbox(.86,.72,.62,.1),teal,-.35,-.16,1.42);add(set,drum(.36,1.15,.06),teal,-.35,-.16,2.28,Q);for(let i=0;i<8;i++)add(set,drum(.42,.045,.015),teal,-.35,-.16,1.92+i*.11,Q);add(set,drum(.38,.16,.05),dark,-.35,-.16,2.86,Q);add(set,rbox(.4,.22,.44,.05),dark,-.35,.3,2.25);
 // 颜色检测架
 for(const z of [-1.16,1.16])add(set,rbox(.16,2,.16,.03),alu,3.72,.78,z);add(set,rbox(.16,.16,2.48,.03),alu,3.72,1.82,0);add(set,rbox(.5,.62,.46,.08),dark,3.86,1.5,0);add(set,drum(.17,.24,.03,32),black,3.86,1.12,0);const eye=add(set,drum(.24,.06,.02,32),glow('#fff4cf',1.6),3.86,1.03,0);eye.castShadow=false;eye.userData.keep=true;
 const cone=add(root,new T.CylinderGeometry(.16,.52,.86,32,1,true),new T.MeshBasicMaterial({color:'#fff3c4',transparent:true,opacity:.2,side:T.DoubleSide,depthWrite:false}),3.92,.56,0);cone.receiveShadow=false;
 // 到位光电
 for(const z of [-1,1]){add(set,rbox(.14,.42,.1,.03),alu,4.32,.4,z*1.06);add(set,rbox(.24,.28,.22,.05),paint('#f5a623',.45,.4),4.32,.42,z*1.16)}
 // 提前量光电：工件快到了
 for(const z of [-1,1]){add(set,rbox(.12,.36,.1,.03),alu,3.02,.37,z*1.06);add(set,rbox(.2,.24,.2,.05),paint('#2f7fd0',.45,.4),3.02,.4,z*1.15)}
 const soon=glow('#3aa0ff',2);rod(root,V(3.02,.4,-1.04),V(3.02,.4,1.04),.016,soon,8).castShadow=false;
 const ray=glow('#ff3b2e',2),beam=rod(root,V(4.32,.42,-1.04),V(4.32,.42,1.04),.018,ray,8);beam.castShadow=false;
 // 推料气缸
 add(set,rbox(.9,.12,2.5,.04),alu,4.95,-.02,-2.42);for(const z of [-1.6,-3.3])add(set,rbox(.2,1.55,.2,.03),alu,4.95,FY+.83,z);
 add(set,rbox(.68,.66,1.55,.07),metal('#dfe4e7',.32),4.95,.4,-2.55);for(const z of [-1.72,-3.38])add(set,rbox(.76,.74,.2,.05),dark,4.95,.4,z);for(const x of [-.2,.2])add(set,rbox(.05,.02,1.4,.009),dark,4.95+x,.735,-2.55);
 for(const z of [-1.95,-3.15])add(set,drum(.09,.2,.02,20),metal('#c9a24a',.3),4.95,.82,z);
 const push=new T.Group();push.userData.keep=true;root.add(push);add(push,drum(.1,2.1,.02,24),metal('#eef2f4',.12),0,0,-1.12,Q);add(push,drum(.17,.16,.03,6),alu,0,0,-.18,Q);add(push,rbox(.86,.5,.12,.04),paint('#f5a623',.4,.6),0,0,-.04);add(push,rbox(.8,.44,.06,.02),black,0,0,.04);
 // 阀岛和气管
 add(set,rbox(1.5,.42,.5,.06),dark,7.2,-.62,-1.28);for(let i=0;i<4;i++)add(set,rbox(.27,.3,.46,.05),cream,6.7+i*.33,-.32,-1.28);const air=matte('#3b8be0',.35),pipe=(p,r=.055)=>add(set,new T.TubeGeometry(new T.CatmullRomCurve3(p),48,r,8),air);
 pipe([V(4.95,.9,-1.95),V(5,1.45,-1.95),V(5.9,1.3,-1.9),V(6.6,.5,-1.6),V(6.7,-.15,-1.3)]);pipe([V(4.95,.9,-3.15),V(5,1.6,-3.15),V(6.2,1.5,-2.8),V(7,.5,-1.8),V(7.03,-.15,-1.3)]);
 // 滑道和两个料箱
 const chute=add(set,rbox(1.24,.06,1.05,.02),paint('#93a1a8',.42,.3),4.95,-.28,1.42,.62);for(const x of [-.62,.62])add(set,rbox(.05,.3,1.05,.02),alu,4.95+x,-.18,1.44,.62);
 const box=(x,z,w,d,c,rim)=>{const y=FY+.02,h=1.05,m=acrylic(c,.42);add(set,rbox(w,.09,d,.03),paint(rim,.45,.5),x,y+.05,z);for(const [a,b,e,f] of [[0,d/2,w,.06],[0,-d/2,w,.06],[w/2,0,.06,d],[-w/2,0,.06,d]]){const p=add(root,new T.BoxGeometry(e,h,f),m,x+a,y+h/2+.06,z+b);p.receiveShadow=false}
  for(const s of [-1,1]){add(set,rbox(w+.16,.12,.14,.05),paint(rim,.45,.5),x,y+h+.08,z+s*d/2);add(set,rbox(.14,.12,d+.16,.05),paint(rim,.45,.5),x+s*w/2,y+h+.08,z)}};
 const RB=[4.95,2.95,2.5,1.9],GB=[9.62,0,1.8,2.4];box(...RB,'#ff9a86','#dd4b33');box(...GB,'#7fe0b4','#1f9d6c');add(set,rbox(.9,.06,1.5,.02),paint('#93a1a8',.42,.3),8.75,-.33,0,0,0,-.5);
 // 三色灯
 add(set,drum(.24,.1,.03),dark,1.75,FY+.06,-2.55);add(set,drum(.07,2.9,.02,20),alu,1.75,FY+1.5,-2.55);const lamps=[['#ff3b2a','#7d2a22'],['#ffb01f','#80601f'],['#27d684','#1c6b4a']].map(([on,off],i)=>{const m=new T.MeshPhysicalMaterial({color:off,emissive:on,emissiveIntensity:0,roughness:.18,clearcoat:1,envMapIntensity:.9});const l=add(root,drum(.27,.42,.06),m,1.75,1.98-i*.45,-2.55);l.castShadow=true;return m});add(set,drum(.28,.1,.04),dark,1.75,2.25,-2.55);add(set,drum(.28,.08,.03),dark,1.75,.8,-2.55);
 // 控制柜：触摸屏实时显示，急停按钮会按下去
 const CX=-.65,CZ=-2.75;add(set,rbox(3.1,3.3,.95,.1),cream,CX,FY+1.72,CZ);add(set,rbox(2.86,3.06,.06,.04),paint('#dfe3e1',.5,.3),CX,FY+1.72,CZ+.48);add(set,rbox(3.2,.12,1.05,.04),teal,CX,FY+3.4,CZ);add(set,rbox(1.9,1.22,.1,.06),black,CX-.22,FY+2.42,CZ+.52);
 const screen=document.createElement('canvas');screen.width=640;screen.height=400;const st=new T.CanvasTexture(screen);st.colorSpace=T.SRGBColorSpace;st.anisotropy=8;const hmi=add(set,new T.PlaneGeometry(1.74,1.0875),new T.MeshStandardMaterial({color:'#000',emissive:'#fff',emissiveMap:st,emissiveIntensity:.95,roughness:.25}),CX-.22,FY+2.42,CZ+.575);hmi.castShadow=false;hmi.userData.keep=true;
 for(const [c,x] of [['#27a86b',-.95],['#d9483a',-.45],['#e9a52b',.05]]){add(set,drum(.17,.05,.02),alu,CX+x,FY+1.25,CZ+.53,Q);add(set,drum(.125,.1,.03),paint(c,.35,.7),CX+x,FY+1.25,CZ+.57,Q)}
 add(set,drum(.36,.05,.02),paint('#f5c21f',.45,.4),CX+.98,FY+1.25,CZ+.53,Q);const stop=add(root,drum(.24,.2,.07),paint('#e0331f',.3,.8),CX+.98,FY+1.25,CZ+.68,Q);
 add(set,rbox(.5,1.3,.12,.04),dark,CX+1.13,FY+2.4,CZ+.52);const io=[];for(let i=0;i<8;i++){const m=glow('#36e08c',0);io.push(m);const l=add(root,rbox(.09,.09,.04,.015),m,CX+1.02+(i%2)*.2,FY+2.88-(i>>1)*.27,CZ+.59);l.castShadow=false}
 bake(set);
 // 工件
 const R1=paint('#ea4f36',.34,.8),G1=paint('#26b27c',.34,.8),cube=rbox(.52,.52,.52,.085),pip=drum(.13,.02,.008,24),many=(g,m,n)=>{const o=new T.InstancedMesh(g,m,n);o.castShadow=o.receiveShadow=true;o.count=0;o.frustumCulled=false;root.add(o);return o},reds=many(cube,R1,12),greens=many(cube,G1,12),pips=many(pip,cream,12),M=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),one=V(1,1,1);
 // 每个工件最后落在箱里的位置
 const nest=(B,n)=>{const w=B[2]>B[3]?3:2,c=n%6,r=rng(n*7+B[0]|0);return V(B[0]+(c%w-(w-1)/2)*.68+(r()-.5)*.1,FY+.38+(n/6|0)*.54,B[1]+((c/w|0)-(6/w-1)/2)*.68+(r()-.5)*.1)};
 let last='';
 const S={label:'PLC 分拣的三维工作台，拖动可以旋转',root,bg:['#f7f1e7','#dbc9ae'],size:13,mid:[4.3,-.5,0],yaw:.36,pitch:.46,belt:0,tags:{},
  bounds:[[-3,FY-.6,-4.1],[11.6,FY-.6,-4.1],[-3,FY-.6,4.7],[11.6,FY-.6,4.7],[-2.3,1.9,-3.2],[1.75,2.6,-2.55]],top:[[-3.2,0,-4.4],[11.8,0,-4.4],[-3.2,0,5],[11.8,0,5]],
  close:()=>({at:V(5,.1,.35),r:3.1,pitch:.5,yaw:.55}),
  set(run,t){const F=run?.frames,i=F?clamp(Math.floor(t/.2+1e-6),0,F.length-1):0,a=F?F[i]:{cyl:0,boxes:[],motor:false,push:false,stop:false,bin:0,pass:0,right:0,wrong:0,unsafe:0,t:0},b=F?F[Math.min(i+1,F.length-1)]:a,k=F?clamp(t/.2-i,0,1):0;
   const cyl=lerp(a.cyl,b.cyl,k),pad=-.66+cyl*1.62;push.position.set(4.95,.4,pad);beltTex.offset.x=-(S.belt/8.7*7)%1;
   let r=0,g=0,n=0;const put=(c,p,rx=0,ry=0)=>{q.setFromEuler(e.set(rx,ry,0));M.compose(p,q,one);c==='R'?reds.setMatrixAt(r++,M):greens.setMatrixAt(g++,M);pips.setMatrixAt(n++,M.multiply(new T.Matrix4().makeTranslation(0,.262,0)))};
   for(const x of a.boxes){const m=b.boxes.find(o=>o.id===x.id),px=lerp(x.x,m?m.x:x.x,k),at=x.x>=4.6&&x.x<=5.4;put(x.color,V(px,.4,at?Math.max(0,pad+.34):0))}
   // 刚离开输送带的工件沿滑道落进箱里
   if(F)for(const [B,list,key,from] of [[RB,run.bin,'bin',V(4.95,.4,1.2)],[GB,run.pass,'pass',V(8.35,.4,0)]]){run.when??={};const w=run.when[key]??=list.map((_,n)=>F.findIndex(f=>f[key]>n)*.2);
     list.forEach((c,n)=>{if(n>=a[key])return;const to=nest(B,n),d=clamp((t-w[n])/.75,0,1),h=lerp(from.y,to.y,d*d);put(c,V(lerp(from.x,to.x,d),h,lerp(from.z,to.z,d)),key==='bin'?(1-d)*d*2.4:0,(n*1.7%.5-.25)*d)})}
   for(const [o,c] of [[reds,r],[greens,g],[pips,n]]){o.count=c;o.instanceMatrix.needsUpdate=true}
   const on=a.boxes.some(x=>x.x>=4.6&&x.x<=5.4),seen=a.boxes.some(x=>Math.abs(x.x-4.32)<.3),run3=[a.stop,!!F&&!a.stop&&!a.motor,a.motor];lamps.forEach((m,j)=>m.emissiveIntensity=run3[j]?1.5:0);ray.emissiveIntensity=seen?3.6:1.5;soon.emissiveIntensity=a.boxes.some(x=>x.x>=3.2&&x.x<4.6)?3.6:1.2;stop.position.z=CZ+(a.stop?.6:.68);
   [a.motor,a.push,on,a.stop,cyl<.01,cyl>.99,!!F,a.unsafe>0].forEach((v,j)=>io[j].emissiveIntensity=v?2.4:.06);
   const key=[a.motor,a.push,a.stop,a.right,a.wrong,a.unsafe,!!F].join();if(key!==last){last=key;const c=screen.getContext('2d'),f=Kit.FONT;c.fillStyle=a.stop?'#5a1712':'#0d2f35';c.fillRect(0,0,640,400);c.fillStyle='#ffffff';c.textBaseline='middle';c.textAlign='left';c.font=`700 44px ${f}`;c.fillText(a.stop?'急停':F?'自动运行':'待命',32,48);c.font=`800 128px ${f}`;c.fillText(a.right,32,170);const w=c.measureText(a.right).width;c.font=`600 44px ${f}`;c.fillStyle='#a9d6d0';c.fillText('/ 12 分对',52+w,196);
    [['电机',a.motor,'#2fe08d'],['推杆',a.push,'#ffb52e'],['违规 '+a.unsafe,a.unsafe>0,'#ff5a45']].forEach(([s,v,h],j)=>{c.fillStyle=v?h:'#28525a';c.beginPath();c.roundRect(32+j*196,286,180,78,16);c.fill();c.fillStyle=v?'#08252a':'#b9d9d6';c.font=`700 40px ${f}`;c.textAlign='center';c.fillText(s,122+j*196,327)});st.needsUpdate=true}}};
 S.set(null,0);return S}
