// ===== 三维工作台 =====
// 四个项目共用一个渲染器、一套灯光和材质。画面只在有变化时才画；停下来以后，
// 再用几十个略微错开的光源位置反复叠加，把阴影和接触处的暗部算柔和。
const T=THREE,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const lerp=(a,b,k)=>a+(b-a)*k,ease=k=>k*k*(3-2*k);
const rng=seed=>()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296};
const halton=(i,b)=>{let f=1,r=0;while(i>0){f/=b;r+=f*(i%b);i=Math.floor(i/b)}return r};

// ---- 材质：同一种材料全站只有一份 ----
const Kit=(()=>{
 const mats={},geos={},once=(box,key,make)=>box[key]??=make();
 const K={
  paint:(c,rough=.36,coat=.7)=>once(mats,'p'+c+rough+coat,()=>new T.MeshPhysicalMaterial({color:c,roughness:rough,clearcoat:coat,clearcoatRoughness:.22,envMapIntensity:.85})),
  matte:(c,rough=.75)=>once(mats,'m'+c+rough,()=>new T.MeshStandardMaterial({color:c,roughness:rough,envMapIntensity:.7})),
  metal:(c='#c9d0d4',rough=.3)=>once(mats,'s'+c+rough,()=>new T.MeshStandardMaterial({color:c,metalness:1,roughness:rough,envMapIntensity:1.15})),
  acrylic:(c,o=.3)=>once(mats,'a'+c+o,()=>new T.MeshPhysicalMaterial({color:c,transparent:true,opacity:o,roughness:.08,clearcoat:1,clearcoatRoughness:.05,side:T.DoubleSide,depthWrite:false})),
  glow:(c,k=1.4)=>new T.MeshStandardMaterial({color:'#111',emissive:c,emissiveIntensity:k,roughness:.5}),
  // 圆角方块
  rbox:(w,h,d,r=.08)=>once(geos,['b',w,h,d,r].join(),()=>new T.RoundedBoxGeometry(w,h,d,3,Math.min(r,w/2-.001,h/2-.001,d/2-.001))),
  // 圆角圆柱，轴向 y
  drum:(r,h,b=.06,seg=48)=>once(geos,['d',r,h,b,seg].join(),()=>{b=Math.min(b,h/2-.001,r-.001);const p=[new T.Vector2(.0001,-h/2)];for(let i=0;i<=4;i++){const a=-Math.PI/2+i*Math.PI/8;p.push(new T.Vector2(r-b+b*Math.cos(a),-h/2+b+b*Math.sin(a)))}for(let i=0;i<=4;i++){const a=i*Math.PI/8;p.push(new T.Vector2(r-b+b*Math.cos(a),h/2-b+b*Math.sin(a)))}p.push(new T.Vector2(.0001,h/2));return new T.LatheGeometry(p,seg)}),
  lathe:(pts,seg=48)=>new T.LatheGeometry(pts.map(([x,y])=>new T.Vector2(Math.max(x,.0001),y)),seg),
  // 侧面轮廓拉伸成实体，边缘倒圆
  slab:(shape,depth,bevel=.08,seg=4,thick=bevel)=>{const g=new T.ExtrudeGeometry(shape,{depth:depth-2*thick,bevelEnabled:true,bevelSize:bevel,bevelThickness:thick,bevelSegments:seg,curveSegments:20});g.translate(0,0,-(depth-2*thick)/2);return g},
  // 放一个零件
  add(parent,geo,mat,x=0,y=0,z=0,rx=0,ry=0,rz=0){const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.castShadow=!mat.transparent;m.receiveShadow=true;parent.add(m);return m},
  // 两点之间的杆
  rod(parent,a,b,r,mat,seg=14){const m=K.add(parent,once(geos,'rod'+seg,()=>new T.CylinderGeometry(1,1,1,seg)),mat);K.stretch(m,a,b,r);return m},
  stretch(m,a,b,r){const d=b.clone().sub(a),l=d.length()||1e-4;m.position.copy(a).addScaledVector(d,.5);m.quaternion.setFromUnitVectors(V(0,1,0),d.divideScalar(l));m.scale.set(r,l,r)},
  // 把不动的零件按材质合并，减少绘制次数
  bake(root){
   root.updateMatrixWorld(true);const inv=root.matrixWorld.clone().invert(),by=new Map(),gone=[];
   root.traverse(o=>{if(!o.isMesh||o.isInstancedMesh||o.userData.keep)return;for(let p=o.parent;p&&p!==root;p=p.parent)if(p.userData.keep)return;
    const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();g.applyMatrix4(inv.clone().multiply(o.matrixWorld));const k=[o.material.uuid,o.castShadow,o.receiveShadow].join();if(!by.has(k))by.set(k,{o,g:[]});by.get(k).g.push(g);gone.push(o)});
   gone.forEach(o=>o.removeFromParent());
   for(const {o,g} of by.values()){const out=new T.BufferGeometry(),n=g.reduce((a,q)=>a+q.attributes.position.count,0);
    for(const [name,size] of [['position',3],['normal',3],['uv',2]]){const a=new Float32Array(n*size);let at=0;for(const q of g){if(q.attributes[name])a.set(q.attributes[name].array,at);at+=q.attributes.position.count*size}out.setAttribute(name,new T.BufferAttribute(a,size))}
    const m=new T.Mesh(out,o.material);m.castShadow=o.castShadow;m.receiveShadow=o.receiveShadow;root.add(m)}
   return root},
  canvas(w,h,draw,{repeat=false,color=true}={}){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.colorSpace=color?T.SRGBColorSpace:T.NoColorSpace;t.anisotropy=8;if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping;return t},
  // 木纹
  wood(g,w,h,base,dark,light,seed=7){const R=rng(seed);g.fillStyle=base;g.fillRect(0,0,w,h);
   for(let i=0;i<170;i++){const y=R()*h,a=h*(.003+.016*R()),f=.6+1.6*R(),p=R()*6.28;g.strokeStyle=R()<.55?dark:light;g.globalAlpha=.05+.15*R();g.lineWidth=h*(.0006+.007*R()*R());g.beginPath();for(let x=0;x<=w;x+=w/40)g.lineTo(x,y+a*Math.sin(f*x/w*6.28+p)+a*.4*Math.sin(3.1*f*x/w*6.28+p*2));g.stroke()}
   g.fillStyle=dark;for(let i=0;i<900;i++){g.globalAlpha=.05+.1*R();g.fillRect(R()*w,R()*h,w*(.004+.012*R()),h*.0011)}g.globalAlpha=1},
  FONT:'"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif'
 };
 return K})();

// 无边的地面：只接阴影，越远越淡
function floor(root,y,reach=17){const m=new T.ShadowMaterial({color:'#12403b',opacity:.36});m.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('void main() {','varying vec2 far;void main() {far=position.xy;');s.fragmentShader=s.fragmentShader.replace('void main() {','varying vec2 far;void main() {').replace('#include <tonemapping_fragment>',`gl_FragColor.a*=1.-smoothstep(${(reach*.62).toFixed(1)},${(reach*1.5).toFixed(1)},length(far));\n#include <tonemapping_fragment>`)};
 const f=new T.Mesh(new T.PlaneGeometry(120,120),m);f.rotation.x=-Math.PI/2;f.position.y=y;f.receiveShadow=true;root.add(f)}

// ---- 影棚：渲染、灯光、镜头 ----
class Studio{
 constructor(){
  const r=this.r=new T.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
  r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;r.setClearColor(0,0);
  this.canvas=r.domElement;this.canvas.setAttribute('role','img');this.fov=25;this.cam=new T.PerspectiveCamera(this.fov,1.5,2,220);
  this.env=this.room();this.N=48;this.n=0;this.ratio=Math.min(devicePixelRatio||1,2);this.slow=16;this.lag=0;
  this.key=new T.DirectionalLight('#fff1de',2.9);this.sky=new T.DirectionalLight('#e6f0ff',0);this.hemi=new T.HemisphereLight('#eaf2ff','#8f877b',0);
  for(const [l,s] of [[this.key,2048],[this.sky,1024]]){l.castShadow=true;l.shadow.mapSize.set(s,s);l.shadow.bias=-.0005;l.shadow.normalBias=.035}
  this.lights=new T.Group();this.lights.add(this.key,this.key.target,this.sky,this.sky.target,this.hemi);
  const fs=(uniforms,fragmentShader)=>new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,blending:T.NoBlending,vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 u;'+fragmentShader});
  this.mix=fs({a:{value:null},b:{value:null},k:{value:1}},'uniform sampler2D a,b;uniform float k;void main(){gl_FragColor=mix(texture2D(a,u),texture2D(b,u),k);}');
  this.show=fs({t:{value:null},a:{value:V()},b:{value:V()},e:{value:1}},`uniform sampler2D t;uniform vec3 a,b;uniform float e;
   vec3 tone(vec3 c){float m=min(c.r,min(c.g,c.b)),o=m<.08?m-6.25*m*m:.04;c-=o;float p=max(c.r,max(c.g,c.b));if(p<.76)return c;float n=1.-.0576/(p-.52);c*=n/p;return mix(c,vec3(n),1.-1./(.15*(p-n)+1.));}
   vec3 srgb(vec3 c){return mix(12.92*c,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(vec3(.0031308),c));}
   void main(){vec4 p=texture2D(t,u);vec3 c=p.a>1e-4?p.rgb/p.a:vec3(0.);c=srgb(clamp(tone(c*e),0.,1.));vec3 g=mix(a,b,smoothstep(0.,1.,length((u-vec2(.5,.6))*vec2(1.35,1.15))));
   float n=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;gl_FragColor=vec4(mix(g,c,clamp(p.a,0.,1.))+n,1.);}`);
  this.quad=new T.Mesh(new T.PlaneGeometry(2,2),this.mix);this.quad.frustumCulled=false;this.flat=new T.Scene();this.flat.add(this.quad);this.eye=new T.OrthographicCamera(-1,1,1,-1,0,1);
  this.big=r.extensions.has('EXT_color_buffer_float')?T.FloatType:T.HalfFloatType;
  this.ro=new ResizeObserver(()=>this.size());this.input()}
 // 反射用的摄影棚：几块大柔光灯
 room(){const s=new T.Scene(),box=(w,h,d,x,y,z,c,k)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(k)}));m.position.set(x,y,z);s.add(m)};
  s.add(new T.Mesh(new T.SphereGeometry(44,32,16),new T.MeshBasicMaterial({color:new T.Color('#c3ccd0').multiplyScalar(.2),side:T.BackSide})));
  box(90,.5,90,0,-14,0,'#a59f95',.16);box(22,.5,9,-6,24,3,'#ffffff',3.4);box(.5,17,14,-28,8,4,'#fff2df',2.6);box(.5,12,10,28,8,-8,'#dfeaff',1.7);box(18,7,.5,4,10,30,'#ffffff',1.1);box(16,3,.5,-4,6,-30,'#ffffff',1.6);
  const g=new T.PMREMGenerator(this.r),t=g.fromScene(s,.025).texture;g.dispose();return t}
 // 换到某个项目的画面
 attach(host,sc){
  if(this.sc)this.sc.root.remove(this.lights);
  this.host=host;this.sc=sc;host.prepend(this.canvas);this.canvas.setAttribute('aria-label',sc.label);sc.root.environment=this.env;sc.root.add(this.lights);
  sc.v??={view:'perspective',yaw:0,pitch:0,zoom:1};this.cur=null;this.intro=calm()?0:1;
  for(const l of [this.key,this.sky]){const c=l.shadow.camera,q=sc.size;c.left=c.bottom=-q;c.right=c.top=q;c.near=5;c.far=110;c.updateProjectionMatrix();l.target.position.set(...sc.mid)}
  const g=c=>new T.Vector3(parseInt(c.slice(1,3),16),parseInt(c.slice(3,5),16),parseInt(c.slice(5,7),16)).divideScalar(255);this.show.uniforms.a.value=g(sc.bg[0]);this.show.uniforms.b.value=g(sc.bg[1]);
  this.ro.disconnect();this.ro.observe(host);this.tagBox=host.querySelector('.tags');this.size()}
 leave(){this.ro.disconnect();this.host=null}
 size(){if(!this.host)return;const w=this.canvas.clientWidth,h=this.canvas.clientHeight;if(w<2||h<2)return;const W=Math.round(w*this.ratio),H=Math.round(h*this.ratio);
  if(W!==this.W||H!==this.H){this.W=W;this.H=H;this.r.setPixelRatio(1);this.r.setSize(W,H,false);for(const k of ['one','acc','old'])this[k]?.dispose();
   this.one=new T.WebGLRenderTarget(W,H,{type:T.HalfFloatType,samples:4});const o={type:this.big,depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter};this.acc=new T.WebGLRenderTarget(W,H,o);this.old=new T.WebGLRenderTarget(W,H,o)}
  this.cw=w;this.ch=h;this.cam.aspect=w/h;this.draw()}
 // ---- 镜头：按边界点自动取景 ----
 axes(yaw,pitch){const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);return [V(cy,0,-sy),V(-sy*sp,cp,-cy*sp),V(sy*cp,sp,cy*cp)]}
 fit(pts,yaw,pitch,m=.94){const [r,u,b]=this.axes(yaw,pitch),tv=Math.tan(this.fov*Math.PI/360)*m,th=tv*this.cam.aspect;let A=-1e9,B=-1e9,C=-1e9,D=-1e9;
  for(const p of pts){const q=V(...p),x=q.dot(r),y=q.dot(u),z=q.dot(b);A=Math.max(A,-x+z*th);B=Math.max(B,x+z*th);C=Math.max(C,-y+z*tv);D=Math.max(D,y+z*tv)}
  return {c:r.multiplyScalar((B-A)/2).addScaledVector(u,(D-C)/2),d:Math.max((A+B)/(2*th),(C+D)/(2*tv))}}
 look(dt){const s=this.sc,v=s.v;let yaw,pitch,c,d;
  if(v.view==='close'){const f=s.close();yaw=(f.yaw??s.yaw)+v.yaw;pitch=clamp((f.pitch??s.pitch)+v.pitch,.06,1.5);c=f.at;d=f.r/Math.sin(this.fov*Math.PI/360)/v.zoom}
  else{yaw=(v.view==='top'?0:s.yaw)+v.yaw;pitch=clamp((v.view==='top'?Math.PI/2-.001:s.pitch)+v.pitch,.12,Math.PI/2-.001);if(this.intro){yaw+=.34*this.intro;pitch=Math.min(1.5,pitch+.12*this.intro)}
   const f=this.fit(v.view==='top'?s.top||s.bounds:s.bounds,yaw,pitch);c=f.c;d=f.d/v.zoom*(1+.12*this.intro)}
  const goal=[yaw,pitch,c.x,c.y,c.z,d];let moving=false;
  if(this.intro){this.intro=Math.max(0,this.intro-dt*1.5*(.25+this.intro));moving=true}
  if(!this.cur||calm()||!dt)this.cur=goal;
  else{const two=Math.PI*2;goal[0]=this.cur[0]+((goal[0]-this.cur[0]+Math.PI)%two+two)%two-Math.PI;const k=1-Math.exp(-dt*(this.drag?26:7.5));goal.forEach((g,i)=>{const e=g-this.cur[i];if(Math.abs(e)>(i<2?.0008:.004)){moving=true;this.cur[i]+=e*k}else this.cur[i]=g})}
  const [y,p,x,cy,z,dist]=this.cur,[,,b]=this.axes(y,p);this.cam.position.set(x,cy,z).addScaledVector(b,dist);this.cam.up.set(p>1.5?-Math.sin(y):0,p>1.5?0:1,p>1.5?-Math.cos(y):0);this.cam.lookAt(x,cy,z);this.cam.near=Math.max(.5,dist-60);this.cam.far=dist+120;this.cam.updateProjectionMatrix();return moving}
 view(name){const v=this.sc.v;v.view=name;v.yaw=v.pitch=0;v.zoom=1;this.onview?.(name);this.draw()}
 input(){const c=this.canvas;let last=null;
  c.addEventListener('pointerdown',e=>{last=[e.clientX,e.clientY];this.drag=true;this.hot=true;c.setPointerCapture(e.pointerId)});
  c.addEventListener('pointermove',e=>{if(!last||!this.sc)return;const v=this.sc.v,dx=e.clientX-last[0],dy=e.clientY-last[1];last=[e.clientX,e.clientY];if(v.view==='top'){v.view='perspective';v.yaw=-this.sc.yaw;v.pitch=1.45-this.sc.pitch;this.onview?.('')}v.yaw-=dx*.0085;v.pitch=clamp(v.pitch+dy*.0065,-1.4,1.4);if(v.view==='perspective')this.onview?.('');this.draw()});
  for(const n of ['pointerup','pointercancel','lostpointercapture'])c.addEventListener(n,()=>{last=null;this.drag=false});
  c.addEventListener('pointerleave',()=>this.hot=false);
  // 先点过画面，滚轮才缩放；否则照常滚动页面
  c.addEventListener('wheel',e=>{if(!this.hot&&!e.ctrlKey)return;e.preventDefault();this.sc.v.zoom=clamp(this.sc.v.zoom*Math.exp(-clamp(e.deltaY,-240,240)*.0016),.7,3);this.draw()},{passive:false})}
 // ---- 画 ----
 aimLight(l,x,y,z){const m=this.sc.mid;l.position.set(m[0]+x*50,m[1]+y*50,m[2]+z*50)}
 pass(mat,to){this.quad.material=mat;this.r.setRenderTarget(to);this.r.render(this.flat,this.eye)}
 output(tex){this.show.uniforms.t.value=tex;this.pass(this.show,null)}
 live(){const s=this.sc,L=s.sun||[-.52,.74,.43];this.cam.clearViewOffset();this.aimLight(this.key,...L);this.aimLight(this.sky,.06,1,.1);this.sky.intensity=.75;this.hemi.intensity=.85;
  this.r.setRenderTarget(this.one);this.r.clear();this.r.render(s.root,this.cam);this.output(this.one.texture);this.n=0}
 sample(){const s=this.sc,i=++this.n,L=s.sun||[-.52,.74,.43];
  if(i===1){this.mix.uniforms.a.value=this.mix.uniforms.b.value=this.one.texture;this.mix.uniforms.k.value=1;this.pass(this.mix,this.acc)}
  const a=halton(i,2)*6.2832,q=Math.sqrt(halton(i,3))*.13;this.aimLight(this.key,L[0]+q*Math.cos(a),L[1]+q*Math.sin(a)*.5,L[2]+q*Math.sin(a)*.85);
  const f=halton(i,5)*6.2832,k=Math.sqrt(halton(i,7))*.985;this.aimLight(this.sky,k*Math.cos(f),Math.sqrt(1-k*k),k*Math.sin(f));this.sky.intensity=1.85;this.hemi.intensity=.2;
  this.cam.setViewOffset(this.W,this.H,halton(i,2)-.5,halton(i,3)-.5,this.W,this.H);
  this.r.setRenderTarget(this.one);this.r.clear();this.r.render(s.root,this.cam);
  this.mix.uniforms.a.value=this.acc.texture;this.mix.uniforms.b.value=this.one.texture;this.mix.uniforms.k.value=1/(i+3);this.pass(this.mix,this.old);[this.acc,this.old]=[this.old,this.acc];this.output(this.acc.texture)}
 tags(){const box=this.tagBox;if(!box)return;const want=this.sc.tags||{};this.tagEls??=new WeakMap();let els=this.tagEls.get(box);if(!els)this.tagEls.set(box,els={});
  for(const k in els)if(!want[k])els[k].hidden=true;
  for(const k in want){const t=want[k],e=els[k]??=box.appendChild(Object.assign(document.createElement('span'),{}));e.hidden=false;if(e.textContent!==t.text)e.textContent=t.text;if(e.className!==(t.cls||''))e.className=t.cls||'';const p=t.at.clone().project(this.cam);e.style.transform=`translate(${((p.x+1)/2*this.cw).toFixed(1)}px,${((1-p.y)/2*this.ch).toFixed(1)}px) translate(-50%,-100%)`}}
 draw(){this.dirty=true;if(!this.raf&&this.host)this.raf=requestAnimationFrame(t=>this.tick(t))}
 tick(now){this.raf=0;if(!this.host||!this.W)return;const gap=now-(this.at||0),dt=gap>200?.016:gap/1000;this.at=now;let more=false;
  const busy=this.dirty;if(this.look(dt))this.dirty=true;
  if(this.dirty){this.dirty=false;this.live();this.tags();this.rested=now;more=true;
   // 显卡跟不上时自动降低一档清晰度
   if(busy&&gap<200){this.slow=this.slow*.9+gap*.1;if(this.slow>42&&this.ratio>1&&++this.lag>14){this.ratio=Math.max(1,this.ratio*.75);this.slow=20;this.lag=0;this.size()}}else this.lag=0}
  else if(now-this.rested<120)more=true;
  else if(this.n<this.N){if(gap>110&&gap<2000)this.N=Math.max(8,this.N-6);this.sample();more=this.n<this.N}
  if(more&&!this.raf)this.raf=requestAnimationFrame(t=>this.tick(t))}
 // 立刻画一张指定精细度的静止画面（做缩略图用）
 photo(n=32){cancelAnimationFrame(this.raf);this.raf=0;this.intro=0;this.cur=null;this.look(0);this.live();this.tags();for(let i=0;i<n;i++)this.sample();this.dirty=false;this.n=1e9}
}
