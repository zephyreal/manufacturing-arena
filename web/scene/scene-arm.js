// ===== 机械臂：孔板工作台，按钮和夹具按图纸摆放，走过的路线会亮起来 =====
function armScene(){
 const {paint,matte,metal,glow,rbox,drum,add,bake,canvas,FONT}=Kit,root=new T.Scene(),PY=.55,BZ=1.1,RZ=-8.3,Q=Math.PI/2,world=([x,y,z])=>V((x-60)/10,PY+z/10,(60-y)/10+BZ);
 const set=new T.Group();root.add(set);floor(root,-.9);
 add(set,rbox(18.6,.9,20.2,.34),paint('#cfcbbf',.62,.2),0,-.45,-.7);add(set,rbox(18.7,.18,20.3,.08),paint('#35528f',.5,.3),0,-.66,-.7);
 add(set,rbox(13.9,PY,13.9,.14),metal('#aab4ba',.42),0,PY/2,BZ);
 // 台面：拉丝铝板、定位孔、坐标刻度
 const face=new T.MeshStandardMaterial({roughness:.45,metalness:.35,envMapIntensity:.9,map:canvas(2048,2048,(g,w)=>{const R=rng(4),u=w/13.56,X=x=>w/2+(x-60)/10*u,Y=y=>w/2-(y-60)/10*u;g.fillStyle='#bfc9ce';g.fillRect(0,0,w,w);
  for(let i=0;i<2600;i++){g.globalAlpha=.03+.06*R();g.fillStyle=R()<.5?'#ffffff':'#7f8d95';g.fillRect(R()*w-w*.2,R()*w,w*(.2+.6*R()),1.6)}g.globalAlpha=1;
  for(let a=5;a<120;a+=10)for(let b=5;b<120;b+=10){const x=X(a),y=Y(b),r=.105*u;g.fillStyle='#eef3f5';g.beginPath();g.arc(x+1.5,y+2.5,r+3,0,7);g.fill();g.fillStyle='#4d5a61';g.beginPath();g.arc(x,y,r,0,7);g.fill();g.fillStyle='#2c363c';g.beginPath();g.arc(x-1,y-2,r*.8,0,7);g.fill()}
  g.lineWidth=.05*u;g.strokeStyle='#33424a';g.strokeRect(X(0),Y(120),X(120)-X(0),Y(0)-Y(120));g.fillStyle='#22323a';g.font=`600 ${.4*u}px ${FONT}`;g.textAlign='center';g.textBaseline='middle';
  for(let v=0;v<=120;v+=20){g.fillRect(X(v)-.02*u,Y(0),.04*u,.2*u);g.fillRect(X(0)-.2*u,Y(v)-.02*u,.2*u,.04*u);if(v){g.fillText(v,X(v),Y(0)+.42*u);g.fillText(v,X(0)-.44*u,Y(v))}}
  g.fillStyle='#d8560c';g.font=`800 ${.5*u}px ${FONT}`;g.fillText('X',X(10),Y(0)+.42*u);g.fillText('Y',X(0)-.42*u,Y(10))})});
 const plate=add(set,new T.PlaneGeometry(13.56,13.56),face,0,PY+.004,BZ,-Q);plate.castShadow=false;plate.userData.keep=true;
 const home=world([0,0,0]);add(set,new T.TorusGeometry(.36,.05,10,40),paint('#ff8526'),home.x,PY+.03,home.z,Q);
 // 夹具和按钮：每换一张图纸就重新摆一次
 const stripes=new T.MeshStandardMaterial({roughness:.55,map:canvas(512,64,(g,w,h)=>{g.fillStyle='#f6a623';g.fillRect(0,0,w,h);g.fillStyle='#262c30';for(let x=-h;x<w+h;x+=64){g.beginPath();g.moveTo(x,h);g.lineTo(x+32,h);g.lineTo(x+32+h,0);g.lineTo(x+h,0);g.fill()}})}),block=paint('#6f8a9c',.45,.45),edge=matte('#2c373d',.5);
 const cap=(k,on)=>new T.MeshPhysicalMaterial({roughness:.35,clearcoat:.6,envMapIntensity:.8,emissive:on?'#1fb878':'#000',emissiveIntensity:on?.55:0,map:canvas(256,256,(g,w)=>{g.fillStyle=on?'#25b87c':'#f7f4ec';g.fillRect(0,0,w,w);g.fillStyle=on?'#ffffff':'#20343c';g.font=`800 190px ${FONT}`;g.textAlign='center';g.textBaseline='middle';g.fillText(k,w/2,w/2+10)})}),caps={},tags={},body=[paint('#f7f4ec',.38,.6),new T.MeshPhysicalMaterial({color:'#25b87c',roughness:.35,clearcoat:.6,emissive:'#1fb878',emissiveIntensity:.5,envMapIntensity:.8})];
 const tagOf=h=>tags[h]??=new T.MeshStandardMaterial({transparent:true,roughness:.5,map:canvas(256,256,(g,a)=>{g.fillStyle='#fffdf6';g.font=`800 150px ${FONT}`;g.textAlign='center';g.textBaseline='middle';g.fillText(h,a/2,a/2-24);g.font=`600 44px ${FONT}`;g.fillText('高度',a/2,a/2+76)})});
 let press={},P0=null,now=null,fixed=null,moving=[];
 function layout(L){
  if(now===L)return;now=L;P0=L.points;if(fixed){fixed.traverse(o=>o.isMesh&&!o.userData.keep&&o.geometry.dispose());fixed.removeFromParent()}for(const o of moving)o.removeFromParent();moving=[];press={};fixed=new T.Group();root.add(fixed);
  for(const f of L.blocks){const w=(f.x[1]-f.x[0])/10,d=(f.y[1]-f.y[0])/10,h=f.h/10,c=world([(f.x[0]+f.x[1])/2,(f.y[0]+f.y[1])/2,0]),size=Math.min(1.7,w-.1,h-.62);
   add(fixed,rbox(w+.36,.2,d+.36,.05),edge,c.x,PY+.1,c.z);add(fixed,rbox(w,h-.5,d,.1),block,c.x,PY+(h-.5)/2,c.z);add(fixed,rbox(w+.04,.3,d+.04,.04),stripes,c.x,PY+h-.36,c.z);add(fixed,rbox(w-.1,.22,d-.1,.07),metal('#d5dbde',.3),c.x,PY+h-.11,c.z);
   for(const a of [-1,1])for(const b of [-1,1]){add(fixed,drum(.13,.14,.03,6),metal(),c.x+a*(w/2-.3),PY+h+.03,c.z+b*(d/2-.3));add(fixed,drum(.1,.1,.02,6),metal(),c.x+a*(w/2+.08),PY+.24,c.z+b*(d/2-.2))}
   const l=add(fixed,new T.PlaneGeometry(size,size),tagOf(f.h),c.x,PY+(h-.52)/2,c.z+d/2+.012);l.userData.keep=true;l.castShadow=false}
  for(const k in P0){const c=world([...P0[k],0]);add(fixed,drum(.98,.5,.1),edge,c.x,PY+.25,c.z);add(fixed,drum(.86,.14,.04),metal(),c.x,PY+.56,c.z);
   const g=new T.Group();g.position.set(c.x,PY+.82,c.z);root.add(g);moving.push(g);const b=add(g,drum(.72,.56,.12),body[0]),m=caps[k]??=[cap(k,0),cap(k,1)],t=add(g,new T.CircleGeometry(.6,40),m[0],0,.283,0,-Q);t.castShadow=false;press[k]={g,b,t,m,y:PY+.82}}
  bake(fixed)}
 bake(set);
 const arm=makeRobot('grip');arm.root.position.set(0,0,RZ);root.add(arm.root);
 // 计划路线和走过的路线
 const unit=new T.CylinderGeometry(1,1,1,10),mk=(m,n)=>{const o=new T.InstancedMesh(unit,m,n);o.count=0;o.frustumCulled=false;root.add(o);return o},MAX=410,plan=mk(new T.MeshBasicMaterial({color:'#5b6f86',transparent:true,opacity:.42}),MAX),gone=mk(glow('#ff6a00',1),MAX),dots=new T.InstancedMesh(new T.SphereGeometry(1,14,10),glow('#ff6a00',1),2*MAX);dots.count=0;dots.frustumCulled=false;root.add(dots);
 const tmp=new T.Mesh(),seg=(o,i,a,b,r)=>{Kit.stretch(tmp,a,b,r);tmp.updateMatrix();o.setMatrixAt(i,tmp.matrix)},ball=(i,p,r)=>{tmp.position.copy(p);tmp.quaternion.identity();tmp.scale.setScalar(r);tmp.updateMatrix();dots.setMatrixAt(i,tmp.matrix)};
 const S={label:'机械臂运动控制的三维工作台，拖动可以旋转',root,bg:['#eef0f8','#b5bfdc'],size:17,mid:[0,1,-.6],yaw:-.46,pitch:.6,arm,world,tags:{},
  get bounds(){const e=arm.elbow;return [[-9.3,-.9,-10.8],[9.3,-.9,-10.8],[-9.3,-.9,9.4],[9.3,-.9,9.4],[-3,10.8,-8],[3,10.8,-6],[e.x-1,e.y,e.z],[e.x+1,e.y,e.z]]},top:[[-9.6,0,-11.2],[9.6,0,-11.2],[-9.6,0,9.8],[9.6,0,9.8]],
  close:()=>({at:arm.at.clone().add(V(0,-.5,0)),r:4.6,pitch:.46}),
  layout,
  set({run,i=0,pos=[0,0,20],done='',crash=null}){const p=world(pos);arm.at=p;arm.reach(p.x,p.y,p.z-RZ);
   for(const k in press){const q=press[k],on=done.includes(k),down=on||Math.hypot(pos[0]-P0[k][0],pos[1]-P0[k][1])<1&&pos[2]<11;q.b.material=body[+on];q.t.material=q.m[+on];q.g.position.y=q.y-(down?.1:0)}
   let a=0,b=0,c=0;if(run){run.steps.slice(0,MAX).forEach((s,n)=>{const u=world(s.from),v=n===i?p:world(s.to);if(n<=i){seg(gone,b++,u,v,.055);ball(c++,u,.055);ball(c++,v,.055)}if(n>=i)seg(plan,a++,n===i?p:u,world(s.to),.028)})}
   plan.count=a;gone.count=b;dots.count=c;for(const o of [plan,gone,dots])o.instanceMatrix.needsUpdate=true;
   arm.glow(crash?'#ff3a24':run&&i<run.steps.length-1?'#46e08a':'#4fe0c0',crash?3:2.2);S.tags=crash?{x:{text:'撞到夹具',at:p.clone().add(V(0,1.1,0)),cls:'bad'}}:{}}};
 layout({points:Arm.PTS,blocks:Arm.FIX});S.set({});return S}
