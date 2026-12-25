// ===== 六轴机械臂：五子棋和机械臂两个项目共用 =====
// reach(x,y,z) 给出工具尖端的位置，三个关节角自动算出来，工具始终竖直向下。
function makeRobot(tool){
 const {paint,matte,metal,glow,rbox,drum,lathe,add,bake,canvas,FONT}=Kit,H=4.3,L1=9.7,L2=9.5,TL=3,Z=1.78,Q=Math.PI/2;
 const shell=paint('#ff8526',.36,.8),white=paint('#f7f5ef',.4,.6),dark=matte('#30393e',.55),seam=matte('#1e2529',.6),steel=metal(),rubber=matte('#17191b',.85),led=glow('#4fe0c0',2.2);
 const root=new T.Group(),turret=new T.Group(),up=new T.Group(),fore=new T.Group(),hand=new T.Group(),grip=new T.Group();
 root.add(turret);turret.add(up);up.position.y=H;up.add(fore);fore.position.x=L1;fore.add(hand);hand.position.x=L2;hand.add(grip);
 // 底座
 const base=new T.Group();root.add(base);
 add(base,rbox(4.3,.34,4.3,.16),steel,0,.17,0);for(const x of [-1.72,1.72])for(const z of [-1.72,1.72]){add(base,drum(.2,.12,.03,6),dark,x,.4,z);add(base,drum(.3,.04,.01,24),steel,x,.355,z)}
 add(base,lathe([[0,.34],[1.72,.34],[1.72,.5],[1.62,.66],[1.45,1],[1.36,1.45],[1.34,1.72],[0,1.72]]),dark);
 add(base,rbox(.9,.62,.5,.1),dark,0,.86,-1.55);add(base,drum(.17,.4,.03,20),steel,-.2,.86,-1.9,Q);add(base,drum(.12,.4,.03,20),rubber,.2,.86,-1.9,Q);
 const ring=add(base,drum(1.38,.09,.04),led,0,1.77,0);ring.castShadow=false;bake(base);
 // 转台和肩
 add(turret,lathe([[0,1.82],[1.32,1.82],[1.38,1.9],[1.38,H+.1],[1.34,H+.42],[1.2,H+.74],[.95,H+1],[.6,H+1.17],[0,H+1.23]]),shell);
 add(turret,drum(1.4,.1,.03),seam,0,2.5,0);add(turret,drum(1.2,1.1,.06),shell,0,H,.62,Q);bake(turret);
 // 关节端盖：白色圆盘加一圈凹槽
 const joint=(g,r,z0,z1,x,cap)=>{const h=z1-z0;add(g,drum(r,h,.13),shell,x,0,(z0+z1)/2,Q);if(cap){const s=Math.sign(cap),z=cap>0?z1:z0;add(g,drum(r*.8,.07,.03),seam,x,0,z+s*.01,Q);add(g,drum(r*.74,.12,.05),white,x,0,z+s*.03,Q);add(g,drum(r*.2,.06,.02,6),steel,x,0,z+s*.09,Q)}};
 const tube=(g,a,b,r0,r1,z)=>add(g,lathe([[0,a],[r0*1.12,a],[r0*1.04,a+.5],[r0,a+1.2],[(r0+r1)/2,(a+b)/2],[r1,b-1.1],[r1*1.05,b-.45],[r1*1.12,b],[0,b]]),shell,0,0,z,0,0,-Q);
 const band=(g,x,r,z,m=seam,w=.09)=>add(g,drum(r,w,.025),m,x,0,z,0,0,Q);
 // 大臂
 joint(up,1.16,Z-.72,Z+.86,0,1);joint(up,1,Z-.72,Z+.78,L1,1);add(up,drum(1.02,.1,.03),seam,L1,0,Z-.77,Q);add(up,drum(1.17,.1,.03),seam,0,0,Z-.76,Q);
 tube(up,.6,L1-.5,.8,.72,Z);band(up,1.5,.84,Z);band(up,L1-1.35,.76,Z);band(up,2.05,.815,Z,white,.5);
 // 小臂
 joint(fore,.97,-.74,Z-.82,0,-1);tube(fore,.45,L2-.35,.68,.54,0);band(fore,1.35,.72,0);band(fore,L2-1.1,.58,0);band(fore,L2-1.65,.56,0,white,.42);joint(fore,.66,-.68,.68,L2,1);joint(fore,.66,-.68,-.5,L2,-1);
 const word=new T.MeshStandardMaterial({transparent:true,roughness:.5,polygonOffset:true,polygonOffsetFactor:-2,map:canvas(256,1024,(c,a,b)=>{c.translate(a/2,b/2);c.rotate(Math.PI/2);c.fillStyle='#fffaf0';c.font=`800 172px ${FONT}`;c.textAlign='center';c.textBaseline='middle';['智','学','工','坊'].forEach((s,i)=>c.fillText(s,(i-1.5)*216,8))})});
 const dec=new T.Mesh(new T.CylinderGeometry(.775,.785,3.9,24,1,true,-.62,1.24),word);dec.rotation.set(0,0,Math.PI/2);dec.position.set(5.3,0,Z);dec.receiveShadow=true;dec.userData.keep=true;up.add(dec);
 fore.userData.keep=hand.userData.keep=true;bake(up);bake(fore);
 // 手腕和工具
 const w=new T.Group();hand.add(w);add(w,drum(.55,.95,.1),shell,0,-.92,0);add(w,drum(.565,.08,.03),seam,0,-.66,0);const eye=add(w,drum(.565,.07,.03),led,0,-1.22,0);eye.castShadow=false;add(w,drum(.44,.16,.04),steel,0,-1.46,0);bake(w);hand.add(grip);
 if(tool==='cup'){add(grip,drum(.27,.62,.05,32),dark,0,-1.82,0);for(let i=0;i<5;i++)add(grip,new T.TorusGeometry(.2,.035,8,28),steel,0,-2.17-i*.075,0,Q);add(grip,drum(.09,.6,.02,20),steel,0,-2.35,0);add(grip,lathe([[0,-2.52],[.2,-2.52],[.2,-2.6],[.29,-2.66],[.2,-2.73],[.31,-2.8],[.22,-2.87],[.36,-TL],[.3,-TL],[0,-2.9]],36),rubber)}
 else{add(grip,rbox(1.25,.62,.74,.12),dark,0,-1.84,0);add(grip,rbox(1.02,.12,.78,.04),white,0,-1.68,0);for(const s of [-1,1]){add(grip,rbox(.24,.42,.5,.05),steel,s*.3,-2.24,0);add(grip,rbox(.17,.62,.4,.04),steel,s*.13,-2.58,0);add(grip,rbox(.17,.16,.42,.04),rubber,s*.13,-TL+.08,0)}}
 bake(grip);
 // 气管：跟着关节走
 const hose=add(turret,new T.BufferGeometry(),rubber);hose.userData.keep=true;
 const A={root,TL,tip:V(),elbow:V(),glow(c,k=2.2){led.emissive.set(c);led.emissiveIntensity=k},
  reach(x,y,z){A.tip.set(x,y,z);const R=Math.hypot(x,z),wy=y+TL-H,d=clamp(Math.hypot(R,wy),1.2,L1+L2-.03),a=Math.atan2(wy,R)+Math.acos(clamp((L1*L1+d*d-L2*L2)/(2*L1*d),-1,1)),ex=L1*Math.cos(a),ey=L1*Math.sin(a),k=d/Math.hypot(R,wy),b=Math.atan2(wy*k-ey,R*k-ex),f=Math.atan2(-z,x);
   A.elbow.set(root.position.x+ex*Math.cos(f),ey+H+1.2,root.position.z-ex*Math.sin(f));turret.rotation.y=f;up.rotation.z=a;fore.rotation.z=b-a;hand.rotation.z=-b;grip.rotation.y=-f;
   const E=V(ex,ey+H,0),W=V(R*k,wy*k+H,0),na=V(-Math.sin(a),Math.cos(a),0),nb=V(-Math.sin(b),Math.cos(b),0),mid=na.clone().add(nb).normalize();
   const p=[V(-.95,2.7,-.85),V(-1.35,H+.7,-1.05),V(0,H,-.6).addScaledVector(na,1.5).add(V(Math.cos(a)*1.4,Math.sin(a)*1.4,.1)),E.clone().addScaledVector(mid,1.42).add(V(0,0,-.35)),E.clone().lerp(W,.45).addScaledVector(nb,.95).add(V(0,0,-.25)),W.clone().addScaledVector(nb,.92).add(V(0,0,-.2)),W.clone().add(V(.78,-.75,-.12)),W.clone().add(V(.34,-1.75,0))];
   hose.geometry.dispose();hose.geometry=new T.TubeGeometry(new T.CatmullRomCurve3(p,false,'centripetal'),72,.085,8)}};
 return A}
