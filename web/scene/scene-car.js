// ===== 无人车：草地沙盘、柏油赛道、路肩、看台和一辆带激光雷达的小赛车 =====
// 车身在自己的坐标里建模：x 向前、y 向上，单位米（长 3.8，宽 1.6）
function makeCar(ghost){
 const {paint,matte,metal,glow,rbox,drum,add,bake,slab,canvas,FONT}=Kit,car=new T.Group(),body=new T.Group(),Q=Math.PI/2;car.add(body);
 const skin=ghost?matte('#58c4dc'):paint('#ff7a1a',.26,1),glass=ghost?skin:new T.MeshPhysicalMaterial({color:'#0d1a22',roughness:.07,clearcoat:1,clearcoatRoughness:.03,envMapIntensity:1.7}),black=ghost?skin:matte('#1c2226',.6),white=ghost?skin:paint('#fbf8f0',.3,.9),steel=ghost?skin:metal('#dfe5e8',.2),tyre=ghost?skin:matte('#191c1f',.88),disc=ghost?skin:metal('#8d979c',.35);
 // 下车身：带轮拱的侧面轮廓
 const low=(o=0)=>{const s=new T.Shape(),A=(x,r)=>s.absarc(x,.33,r,Math.PI*1.03,-Math.PI*.03,true);s.moveTo(-1.76,.25);s.lineTo(-1.66,.25);A(-1.18,.5);s.lineTo(.68,.24);A(1.2,.5);s.lineTo(1.78,.25);s.quadraticCurveTo(1.9,.27,1.93,.4);s.quadraticCurveTo(1.94,.54,1.78,.62+o);s.quadraticCurveTo(1.35,.79+o,.86,.84+o);s.lineTo(-1.2,.93+o);s.quadraticCurveTo(-1.78,.95+o,-1.9,.82+o);s.quadraticCurveTo(-1.98,.62,-1.88,.4);s.quadraticCurveTo(-1.84,.27,-1.76,.25);return s};
 const top=(o=0)=>{const s=new T.Shape();s.moveTo(-1.42,.86);s.quadraticCurveTo(-1.12,1.22+o,-.62,1.28+o);s.quadraticCurveTo(-.1,1.32+o,.22,1.22+o);s.quadraticCurveTo(.62,1.06+o,1,.8);s.lineTo(-1.42,.8);return s};
 add(body,slab(low(),1.6,.13,5),skin);add(body,slab(top(),1.18,.14,5),glass);
 // 车顶和白色飘带
 const lid=(o)=>{const s=new T.Shape();s.moveTo(-1.02,1.08);s.quadraticCurveTo(-.86,1.24,-.62,1.28);s.quadraticCurveTo(-.1,1.32,.1,1.25);s.lineTo(.08,1.16);s.lineTo(-.96,1.02);return s};add(body,slab(lid(),1.02,.152,4,.06),skin);
 if(!ghost){add(body,slab(low(),.34,.142,4,.015),white);add(body,slab(lid(),.34,.163,4,.015),white)}
 // 前唇、侧裙、扩散器、尾翼
 add(body,rbox(.5,.07,1.56,.03),black,1.68,.2,0);add(body,rbox(1.5,.1,1.66,.04),black,0,.2,0);add(body,rbox(.34,.2,1.3,.05),black,-1.8,.3,0);add(body,rbox(.4,.05,1.62,.02),black,-1.72,1.26,0,0,0,.12);for(const z of [-.55,.55])add(body,rbox(.12,.36,.05,.02),black,-1.68,1.08,z);for(const z of [-.81,.81])add(body,rbox(.46,.18,.04,.018),skin,-1.72,1.25,z);
 // 灯
 add(body,rbox(.1,.2,1.24,.045),black,-2,.4,0);add(body,rbox(.1,.15,1.16,.045),black,2.01,.4,0);
 if(!ghost){const front=glow('#fff3d6',1.5),rear=glow('#f0170f',1.15);add(body,rbox(.06,.085,1.34,.028),black,-2.045,.74,0);add(body,rbox(.05,.05,1.26,.02),rear,-2.065,.74,0);for(const z of [-.52,.52])add(body,rbox(.09,.075,.42,.03),front,1.955,.62,z,0,z>0?-.16:.16)}
 // 激光雷达、后视镜、车门号码
 add(body,drum(.2,.05,.02,32),black,-.28,1.35,0);add(body,drum(.165,.17,.03,32),ghost?skin:new T.MeshPhysicalMaterial({color:'#20323a',roughness:.12,clearcoat:1,envMapIntensity:1.4}),-.28,1.45,0);add(body,drum(.17,.035,.012,32),steel,-.28,1.545,0);for(const z of [-.86,.86])add(body,rbox(.14,.1,.16,.04),skin,.58,.98,z);
 if(!ghost){const no=new T.MeshStandardMaterial({transparent:true,roughness:.45,polygonOffset:true,polygonOffsetFactor:-2,map:canvas(128,128,(g,w)=>{g.fillStyle='#fffdf6';g.beginPath();g.arc(w/2,w/2,60,0,7);g.fill();g.fillStyle='#20282c';g.font=`800 78px ${FONT}`;g.textAlign='center';g.textBaseline='middle';g.fillText('1',w/2,w/2+5)})});for(const s of [-1,1]){const n=add(body,new T.CircleGeometry(.24,32),no,-.05,.6,s*.806,0,s>0?0:Math.PI);n.castShadow=false;n.userData.keep=true}}
 bake(body);
 // 轮子：前轮会转向，四个轮子都会滚
 const wheels=[];for(const x of [-1.18,1.2])for(const s of [-1,1]){const turn=new T.Group(),spin=new T.Group();turn.position.set(x,.33,s*.68);turn.add(spin);car.add(turn);add(spin,drum(.335,.27,.07,36),tyre,0,0,0,Q);add(spin,drum(.235,.275,.02,32),disc,0,0,0,Q);add(spin,drum(.07,.29,.02,16),steel,0,0,0,Q);for(let i=0;i<5;i++)add(spin,rbox(.055,.42,.28,.02),steel,0,0,0,0,0,i*Math.PI/5);bake(spin);wheels.push({turn,spin,front:x>0})}
 if(ghost){const see=new T.MeshPhysicalMaterial({color:'#4fc3de',emissive:'#1a7f97',emissiveIntensity:.35,transparent:true,opacity:.5,roughness:.25,clearcoat:.8,envMapIntensity:.9}),only=new T.MeshBasicMaterial({colorWrite:false}),list=[];car.traverse(o=>{if(o.isMesh)list.push(o)});for(const o of list){const d=new T.Mesh(o.geometry,only);d.renderOrder=1;o.parent.add(d);o.material=see;o.renderOrder=2;o.castShadow=false;o.receiveShadow=false}}
 return {car,body,wheels}}

function carScene(){
 const {paint,matte,metal,glow,rbox,drum,lathe,add,rod,bake,canvas,FONT}=Kit,root=new T.Scene(),K=.42,Q=Math.PI/2,at=(x,y,h=0)=>V((x-12.75)*K,h,-(y+18.3)*K),L=DATA.left,R=DATA.right,P=DATA.points,n=P.length,set=new T.Group();root.add(set);floor(root,-.97,19);
 // 沙盘底座
 add(set,rbox(28.2,.7,23,.3),paint('#cfcbbf',.62,.2),0,-.62,0);add(set,rbox(28.3,.17,23.1,.08),paint('#1c6f8f',.5,.3),0,-.82,0);
 const lawn=add(set,rbox(27.4,.3,22.2,.14),matte('#7fb069',.9),0,-.151,0),grass=new T.MeshStandardMaterial({roughness:.92,envMapIntensity:.5,map:canvas(1024,1024,(g,w)=>{const R=rng(9);g.fillStyle='#83b56c';g.fillRect(0,0,w,w);g.fillStyle='#8fbf76';for(let i=0;i<14;i+=2)g.fillRect(i*w/14,0,w/14,w);for(let i=0;i<16000;i++){g.fillStyle=R()<.5?'#6fa35b':'#a3cd88';g.globalAlpha=.22;g.fillRect(R()*w,R()*w,1.6,3.4)}g.globalAlpha=1})}),turf=add(set,new T.PlaneGeometry(27.1,21.9),grass,0,.002,0,-Q);turf.castShadow=false;turf.userData.keep=true;
 // 带状网格：两条边线之间铺面
 const cum=[0];for(let i=0;i<n;i++){const a=P[i],b=P[(i+1)%n];cum.push(cum[i]+Math.hypot(b[0]-a[0],b[1]-a[1]))}
 const strip=(A,B,h,mat,{len=5,shadow=true}={})=>{const p=[],uv=[],idx=[];for(let i=0;i<=n;i++){const a=at(...A[i%n],h),b=at(...B[i%n],h);p.push(a.x,a.y,a.z,b.x,b.y,b.z);uv.push(0,cum[i]/len,1,cum[i]/len);if(i<n)idx.push(2*i,2*i+1,2*i+3,2*i,2*i+3,2*i+2)}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(p.map((_,i)=>i%3===1?1:0),3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);const m=add(root,g,mat);m.castShadow=false;m.receiveShadow=shadow;return m};
 const mix=(A,B,k)=>A.map((a,i)=>[lerp(a[0],B[i][0],k),lerp(a[1],B[i][1],k)]);
 strip(mix(L,R,-.17),mix(L,R,1.17),.012,matte('#a5cc8a',.95));
 strip(L,R,.024,new T.MeshStandardMaterial({roughness:.92,envMapIntensity:.55,map:canvas(512,512,(g,w)=>{const R=rng(3);g.fillStyle='#5b656b';g.fillRect(0,0,w,w);for(let i=0;i<9000;i++){g.fillStyle=R()<.5?'#4d565c':'#6d787e';g.globalAlpha=.35;g.fillRect(R()*w,R()*w,2.4,2.4)}g.globalAlpha=.16;g.fillStyle='#30383d';for(const x of [.36,.56]){const q=g.createLinearGradient(w*(x-.06),0,w*(x+.12),0);q.addColorStop(0,'#30383d00');q.addColorStop(.5,'#30383d');q.addColorStop(1,'#30383d00');g.fillStyle=q;g.fillRect(w*(x-.06),0,w*.18,w)}g.globalAlpha=1},{repeat:true})}));
 const line=matte('#f7f7f2',.6);strip(mix(L,R,.018),mix(L,R,.045),.032,line);strip(mix(L,R,.955),mix(L,R,.982),.032,line);
 // 弯道内外侧的红白路肩
 const head=i=>{const a=P[(i+n)%n],b=P[(i+1+n)%n];return Math.atan2(b[1]-a[1],b[0]-a[0])},bend=Array.from({length:n},(_,i)=>{let d=head(i+1)-head(i-1);return Math.abs(Math.atan2(Math.sin(d),Math.cos(d)))/(cum[i+1]-cum[i]+1e-9)>.03}),kerbR=[],kerbW=[];
 for(const [E,O] of [[L,-1],[R,1]]){const M=mix(L,R,O<0?-.095:1.095);let run=[],dist=0;const flush=()=>{if(run.length>3){let acc=0,c=0,a=run[0];for(let i=1;i<run.length;i++){const p=run[i-1],q=run[i],l=Math.hypot(q[0][0]-p[0][0],q[0][1]-p[0][1]);acc+=l;if(acc>=1.15||i===run.length-1){(c++%2?kerbW:kerbR).push([a,q]);a=q;acc=0}}}run=[]};
  for(let i=0;i<=n;i++){const j=i%n;if(bend[j]||bend[(j+1)%n]||bend[(j-1+n)%n])run.push([E[j],M[j]]);else flush()}flush()}
 const kerb=(list,mat)=>{const p=[];for(const [[a,b],[c,d]] of list){const A=at(...a,.03),B=at(...b,.075),C=at(...c,.03),D=at(...d,.075),b0=at(...b,0),d0=at(...d,0);p.push(...[A,C,D,A,D,B,B,D,d0,B,d0,b0].flatMap(v=>[v.x,v.y,v.z]))}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.computeVertexNormals();const m=add(root,g,mat);m.castShadow=false;return m};
 const both=c=>new T.MeshPhysicalMaterial({color:c,roughness:.5,clearcoat:.3,side:T.DoubleSide,envMapIntensity:.7});kerb(kerbR,both('#e2452f'));kerb(kerbW,both('#fbfaf5'));
 // 起点：棋盘格和龙门架
 const chess=(c,r)=>canvas(c*32,r*32,g=>{for(let i=0;i<c;i++)for(let j=0;j<r;j++){g.fillStyle=(i+j)%2?'#1f272b':'#fbfaf5';g.fillRect(i*32,j*32,32,32)}}),s0=at(5,0),grid=add(set,new T.PlaneGeometry(1.1*K,6*K),new T.MeshStandardMaterial({map:chess(2,12),roughness:.7}),s0.x,.036,s0.z,-Q);grid.castShadow=false;grid.userData.keep=true;
 for(const z of [-1,1]){add(set,rbox(.42,.16,.42,.05),matte('#2b353a',.55),s0.x,.08,s0.z+z*1.62);add(set,rbox(.17,2.3,.17,.04),metal('#dfe5e8',.3),s0.x,1.15,s0.z+z*1.62)}
 add(set,rbox(.3,.62,3.6,.07),paint('#ff7a1a',.3,.8),s0.x,2.36,s0.z);const sign=new T.MeshStandardMaterial({roughness:.5,map:canvas(1024,176,(g,w,h)=>{g.fillStyle='#fffaf0';g.fillRect(0,0,w,h);for(let i=0;i<4;i++)for(let j=0;j<4;j++){g.fillStyle=(i+j)%2?'#1f272b':'#fbfaf5';g.fillRect(i*44,j*44,44,44);g.fillRect(w-176+i*44,j*44,44,44)}g.fillStyle='#1f272b';g.font=`800 118px ${FONT}`;g.textAlign='center';g.textBaseline='middle';g.fillText('起点 START',w/2,h/2+6)})});for(const s of [-1,1]){const p=add(set,new T.PlaneGeometry(3.1,.5),sign,s0.x+s*.156,2.36,s0.z,0,s*Q);p.castShadow=false;p.userData.keep=true}
 // 看台
 const stand=new T.Group();stand.position.set(4.2,0,-10.15);set.add(stand);for(let i=0;i<4;i++)add(stand,rbox(6.4,.26*(i+1),.42,.03),matte('#d9d5ca',.8),0,.13*(i+1),.55-i*.4);add(stand,rbox(6.8,.1,1.9,.04),paint('#fbf8f0',.4,.6),0,2.25,-.2,-.09);for(const x of [-3.1,-1,1,3.1])add(stand,rbox(.08,2.2,.08,.02),metal(),x,1.1,-1);
 const seats=new T.InstancedMesh(rbox(.24,.2,.2,.05),paint('#ffffff',.5,.3),112),M4=new T.Matrix4(),rs=rng(12),C=['#ff7a1a','#1c8fb5','#fbf8f0','#ffc247','#12816f'].map(c=>new T.Color(c));for(let i=0;i<112;i++){const r=i/28|0,c=i%28;seats.setMatrixAt(i,M4.makeTranslation(4.2-2.95+c*.2185,.26*(r+1)+.1,-10.15+.55-r*.4));seats.setColorAt(i,C[rs()*5|0])}seats.castShadow=seats.receiveShadow=true;root.add(seats);
 // 树
 const rt=rng(31),spots=[];for(let k=0;k<4000&&spots.length<74;k++){const x=-13.1+26.2*rt(),z=-10.5+21*rt(),r=.4+.42*rt();if(z<-8.6&&x>.4&&x<8.4)continue;if(Math.abs(x-s0.x)<1.1&&z<-6)continue;let ok=spots.every(s=>Math.hypot(s[0]-x,s[1]-z)>(s[2]+r)*.82);for(let i=0;i<n&&ok;i+=2){const p=at(...P[i]);if(Math.hypot(p.x-x,p.z-z)<1.26+.62+r*.95)ok=false}if(ok)spots.push([x,z,r,rt()])}
 // 一团团圆滑的树冠
 const blob=()=>{const g=[[0,0,0,.8],[.45,-.08,.16,.54],[-.42,-.02,.2,.56],[.1,.12,-.44,.55],[.02,.5,.04,.56],[-.2,-.1,.5,.5]].map(([x,y,z,r])=>{const q=new T.SphereGeometry(r,14,10).toNonIndexed();q.translate(x,y,z);return q}),o=new T.BufferGeometry();for(const k of ['position','normal'])o.setAttribute(k,new T.Float32BufferAttribute(g.flatMap(q=>[...q.attributes[k].array]),3));return o},leaf=new T.InstancedMesh(blob(),new T.MeshStandardMaterial({roughness:.85,envMapIntensity:.6}),spots.length),trunk=new T.InstancedMesh(new T.CylinderGeometry(.09,.13,1,10),matte('#8a5b3a',.85),spots.length),G=['#4f9d5c','#63b06a','#3f8a5a','#8bbf55','#f0a35e'].map(c=>new T.Color(c));
 spots.forEach(([x,z,r,h],i)=>{const H=r*(.75+.35*h);trunk.setMatrixAt(i,M4.compose(V(x,H*.5,z),new T.Quaternion(),V(r*1.2,H,r*1.2)));leaf.setMatrixAt(i,M4.compose(V(x,H+r*.72,z),new T.Quaternion().setFromEuler(new T.Euler(0,h*20,0)),V(r,r*(1+.25*h),r)));leaf.setColorAt(i,G[h>.93?4:h*4.2|0])});for(const o of [leaf,trunk]){o.castShadow=o.receiveShadow=true;root.add(o)}
 bake(set);
 // 车、影子车、轨迹、前视点
 const me=makeCar(false),gh=makeCar(true),SCALE=K*1.32;for(const c of [me,gh]){c.car.scale.setScalar(SCALE);root.add(c.car)}gh.car.visible=false;
 const trail=(c,h)=>{const m=new T.Mesh(new T.BufferGeometry(),new T.MeshBasicMaterial({color:c,transparent:true,opacity:.92}));m.position.y=h;m.frustumCulled=false;root.add(m);return m},tm=trail('#ff7a12',.046),tg=trail('#3fb6d3',.042);
 const path=(fr,w)=>{const p=[],idx=[];fr.forEach((f,i)=>{const a=at(f.x,f.y),s=V(Math.sin(f.yaw),0,Math.cos(f.yaw)).multiplyScalar(w);p.push(a.x+s.x,0,a.z+s.z,a.x-s.x,0,a.z-s.z);if(i)idx.push(2*i-2,2*i,2*i-1,2*i-1,2*i,2*i+1)});const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(idx);return g};
 const eye=new T.Group(),orange=glow('#ff6a00',1);add(eye,new T.TorusGeometry(.3,.05,10,40),orange,0,0,0,Q);add(eye,drum(.1,.04,.01,24),orange,0,0,0);eye.children.forEach(m=>m.castShadow=false);root.add(eye);eye.visible=false;const ray=rod(root,V(0,0,0),V(0,1,0),.02,orange,8);ray.visible=false;ray.castShadow=false;
 const cross=new T.Group(),red=glow('#f02213',1.1);for(const s of [-1,1])add(cross,rbox(1.9,.12,.26,.05),red,0,0,0,0,s*Math.PI/4);cross.visible=false;root.add(cross);
 const total=cum[n],ahead=(p,d)=>{let s=((p*total+P[0][0]*0+5-.5+d)%total+total)%total,i=0;while(i<n-1&&cum[i+1]<=s)i++;const a=P[i],b=P[(i+1)%n],k=(s-cum[i])/(cum[i+1]-cum[i]);return [lerp(a[0],b[0],k),lerp(a[1],b[1],k)]};
 const S={label:'无人车竞赛的三维沙盘，拖动可以旋转',root,bg:['#eaf5f8','#a3cadb'],size:19,mid:[0,0,0],yaw:-.2,pitch:.84,tags:{},
  bounds:[[-14.3,-1.1,-11.7],[14.3,-1.1,-11.7],[-14.3,-1.1,11.7],[14.3,-1.1,11.7],[s0.x,2.8,s0.z],[4,2.4,-10.6]],top:[[-14.4,0,-11.8],[14.4,0,-11.8],[-14.4,0,11.8],[14.4,0,11.8]],
  pose(fr,t){const i=clamp(Math.floor(t/.15),0,fr.length-1),a=fr[i],b=fr[Math.min(i+1,fr.length-1)],k=clamp(t/.15-i,0,1),dy=Math.atan2(Math.sin(b.yaw-a.yaw),Math.cos(b.yaw-a.yaw)),v=lerp(a.v,b.v,k);return {x:lerp(a.x,b.x,k),y:lerp(a.y,b.y,k),yaw:a.yaw+dy*k,v,p:lerp(a.p,b.p,k),i,steer:Math.atan(2.4*dy/.15/Math.max(v,1))}},
  put(c,p,t){const a=at(p.x,p.y,.03);c.car.position.copy(a);c.car.rotation.y=p.yaw;c.body.rotation.x=clamp((p.steer||0)*p.v*.02,-.05,.05);for(const w of c.wheels){w.spin.rotation.z=-(p.p||0)*total/.33;w.turn.rotation.y=w.front?p.steer||0:0}},
  now:{x:DATA.initial[0],y:DATA.initial[1],yaw:0,v:0,p:0},look:0,
  start(m,g,look){S.me=m;S.gh=g;S.look=look;for(const [o,r,w] of [[tm,m,.085],[tg,g,.075]]){o.geometry.dispose();o.geometry=r?path(r.frames,w):new T.BufferGeometry();o.visible=!!r}gh.car.visible=!!g;cross.visible=false},
  set(t){const m=S.me;if(!m){S.put(me,S.now,0);S.tags={};return}
   const over=t>=m.time-.01,p=S.pose(m.frames,t);S.now=p;S.put(me,p,t);tm.geometry.setDrawRange(0,p.i*6);if(S.gh){const q=S.pose(S.gh.frames,t);S.put(gh,q,t);tg.geometry.setDrawRange(0,q.i*6)}
   const f=m.frames[p.i],g=m.frames[Math.min(p.i+1,m.frames.length-1)],k=clamp(t/.15-p.i,0,1),q=S.look?ahead(p.p,S.look):f.ax==null?null:g.ax==null?[f.ax,f.ay]:[lerp(f.ax,g.ax,k),lerp(f.ay,g.ay,k)],run=!over&&t>0&&!!q;eye.visible=ray.visible=run;if(run){const e=at(...q,.075),a=at(p.x+1.9*Math.cos(p.yaw),p.y+1.9*Math.sin(p.yaw),.12);eye.position.copy(e);Kit.stretch(ray,a,e,.022)}
   const c=at(p.x,p.y,1.5);cross.visible=over&&!m.done;cross.position.copy(at(p.x,p.y,1.15));S.tags=over&&!m.done?{x:{text:m.reason,at:c.clone().add(V(0,.3,0)),cls:'bad'}}:{me:{text:'你',at:c,cls:'me'}}},
  close(){const p=S.now,f=V(Math.cos(p.yaw),0,-Math.sin(p.yaw));return {at:at(p.x,p.y,.5).addScaledVector(f,1.1),r:1.95,yaw:p.yaw-Q+.4,pitch:.46}}};
 S.set(0);return S}
