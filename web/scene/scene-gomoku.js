// ===== 五子棋：木棋盘、云子、棋罐和落子的机械臂 =====
function gomokuScene(){
 const {paint,matte,metal,glow,rbox,drum,lathe,add,bake,canvas,wood}=Kit,root=new T.Scene(),C=.86,TOP=1.12,BZ=1.1,RZ=-8.3,R=rng(5);
 const set=new T.Group();root.add(set);
 floor(root,-.9);add(set,rbox(20.6,.9,20.2,.34),paint('#cfcbbf',.62,.2),1.3,-.45,-.7);add(set,rbox(20.7,.18,20.3,.08),paint('#0f6a5e',.5,.3),1.3,-.66,-.7);
 // 棋盘
 const side=new T.MeshPhysicalMaterial({map:canvas(1024,1024,(g,w,h)=>wood(g,w,h,'#d9a766','#9c6a34','#f0c98f',3)),roughness:.5,clearcoat:.35,clearcoatRoughness:.3,envMapIntensity:.8});
 add(set,rbox(13.9,TOP,13.9,.17),side,0,TOP/2,BZ);
 const face=new T.MeshPhysicalMaterial({roughness:.46,clearcoat:.4,clearcoatRoughness:.28,envMapIntensity:.75,map:canvas(2048,2048,(g,w)=>{wood(g,w,w,'#e6bb7d','#b17d42','#f8dcae',11);
  const u=w/13.56,at=i=>w/2+(i-7)*C*u;g.strokeStyle='#4a2c12';g.lineCap='square';for(let i=0;i<15;i++){g.lineWidth=(i%14?.046:.085)*u;g.globalAlpha=.95;g.beginPath();g.moveTo(at(0),at(i));g.lineTo(at(14),at(i));g.moveTo(at(i),at(0));g.lineTo(at(i),at(14));g.stroke()}
  g.globalAlpha=.95;g.fillStyle='#4b2f15';for(const [r,c] of [[3,3],[3,11],[7,7],[11,3],[11,11]]){g.beginPath();g.arc(at(c),at(r),.125*u,0,7);g.fill()}g.globalAlpha=1})});
 const plate=new T.Mesh(new T.PlaneGeometry(13.56,13.56),face);plate.rotation.x=-Math.PI/2;plate.position.set(0,TOP+.004,BZ);plate.receiveShadow=true;plate.userData.keep=true;set.add(plate);
 // 棋子
 const stone=new T.SphereGeometry(.402,30,20);stone.scale(1,.44,1);
 const black=new T.MeshPhysicalMaterial({color:'#17191c',roughness:.3,clearcoat:.65,clearcoatRoughness:.25,envMapIntensity:.95}),white=new T.MeshPhysicalMaterial({color:'#f3efe4',roughness:.3,clearcoat:.9,clearcoatRoughness:.12,envMapIntensity:.8});
 const many=(g,m,n)=>{const o=new T.InstancedMesh(g,m,n);o.castShadow=o.receiveShadow=true;o.count=0;o.frustumCulled=false;root.add(o);return o},bs=many(stone,black,120),ws=many(stone,white,120),M=new T.Matrix4(),q=new T.Quaternion();
 // 棋罐
 const jar=(x,z,m,seed)=>{const w=new T.MeshPhysicalMaterial({map:canvas(512,256,(g,a,b)=>wood(g,a,b,'#8a5531','#4d2b14','#b27a4c',seed)),roughness:.42,clearcoat:.6,clearcoatRoughness:.2,envMapIntensity:.8});
  add(set,lathe([[0,0],[1.1,0],[1.2,.08],[1.62,.55],[1.74,1],[1.66,1.38],[1.58,1.5],[1.46,1.5],[1.44,1.36],[1.5,1],[1.36,.62],[0,.5]],64),w,x,0,z);
  const L=[[0,0,.7]];for(let i=0;i<6;i++)L.push([.8*Math.cos(i*1.047+seed),.8*Math.sin(i*1.047+seed),.72]);for(let i=0;i<5;i++)L.push([.55*Math.cos(i*1.257+seed),.55*Math.sin(i*1.257+seed),.96]);for(let i=0;i<8;i++)L.push([1.16*Math.cos(i*.785+seed),1.16*Math.sin(i*.785+seed),.98]);for(let i=0;i<3;i++)L.push([.34*Math.cos(i*2.09+seed*2),.34*Math.sin(i*2.09+seed*2),1.2]);
  const o=many(stone,m,L.length);o.count=L.length;L.forEach(([a,b,y],i)=>o.setMatrixAt(i,M.compose(V(x+a,y+R()*.05,z+b),q.setFromEuler(new T.Euler(R()*.5-.25,R()*3,R()*.5-.25)),V(1,1,1))));o.instanceMatrix.needsUpdate=true};
 const JB=V(9.3,0,-1),JW=V(9.3,0,3.4);jar(JB.x,JB.z,black,21);jar(JW.x,JW.z,white,22);bake(set);
 const arm=makeRobot('cup');arm.root.position.set(0,0,RZ);root.add(arm.root);
 const held=new T.Mesh(stone,black);held.castShadow=held.receiveShadow=true;held.visible=false;root.add(held);
 // 最后一手的标记、五连的高亮
 const hot=glow('#ff6a00',1.1),mark=new T.Mesh(new T.TorusGeometry(.17,.035,10,36),hot);mark.rotation.x=Math.PI/2;mark.visible=false;root.add(mark);
 const line=new T.InstancedMesh(new T.TorusGeometry(.455,.062,10,44),glow('#ff6a00',1.05),5);line.count=0;line.frustumCulled=false;root.add(line);
 const pos=(r,c,y=0)=>V((c-7)*C,TOP+.172+y,(r-7)*C+BZ),lay=(p,y)=>M.compose(p.setY(p.y+y),q.identity(),V(1,1,1)),REST=V(9.3,3.5,-1);
 const S={label:'五子棋机器人的三维工作台，拖动可以旋转',root,bg:['#eef4ea','#a9c9bb'],size:17,mid:[0,0,-.6],yaw:-.5,pitch:.56,arm,
  get bounds(){const e=arm.elbow;return [[-9,-.9,-10.8],[11.6,-.9,-10.8],[-9,-.9,9.4],[11.6,-.9,9.4],[-3,10.6,-8],[3,10.6,-6],[e.x-1,e.y,e.z],[e.x+1,e.y,e.z]]},top:[[-9.4,0,-11.2],[12,0,-11.2],[-9.4,0,9.8],[12,0,9.8]],
  close:()=>({at:V(...S.focus),r:S.focus[1]===.6?6:3.9,pitch:.55}),focus:[0,.6,1.1],
  tool(p){arm.reach(p.x,p.y,p.z-RZ)},
  // 摆出前 k 手，最后一手正在落下（drop 从 1 到 0）
  lay(mv,k,drop=0){let b=0,w=0;for(let i=0;i<k;i++){const p=pos(mv[i]/15|0,mv[i]%15);(i%2?ws:bs).setMatrixAt(i%2?w++:b++,lay(p,i===k-1?drop*1.6:0))}bs.count=b;ws.count=w;bs.instanceMatrix.needsUpdate=ws.instanceMatrix.needsUpdate=true;
   mark.visible=k>0&&!drop;if(k){mark.position.copy(pos(mv[k-1]/15|0,mv[k-1]%15,.18));}line.count=0},
  five(cells){cells.forEach(([r,c],i)=>line.setMatrixAt(i,M.compose(pos(r,c,-.09),q.setFromEuler(new T.Euler(Math.PI/2,0,0)),V(1,1,1))));line.count=cells.length;line.instanceMatrix.needsUpdate=true;mark.visible=!cells.length},
  // 取子、移过去、放下、抬起；t 从 0 到 1
  place(r,c,t){const to=pos(r,c),take=V(JB.x,1.5,JB.z),h=.172;const K=[[REST,0],[take.clone().setY(4.2),.16],[take.clone().setY(1.5+h),.25],[take.clone().setY(1.5+h),.29],[take.clone().setY(4.6),.4],[to.clone().setY(4.4),.64],[to.clone().setY(to.y+h),.78],[to.clone().setY(to.y+h),.82],[to.clone().setY(3.8),.9],[REST,1]];
   let i=1;while(i<K.length-1&&t>K[i][1])i++;const [a,t0]=K[i-1],[b,t1]=K[i],k=ease(clamp((t-t0)/(t1-t0),0,1)),pa=[Math.atan2(a.x,a.z-RZ),Math.hypot(a.x,a.z-RZ)],pb=[Math.atan2(b.x,b.z-RZ),Math.hypot(b.x,b.z-RZ)],f=lerp(pa[0],pb[0],k),d=lerp(pa[1],pb[1],k),p=V(d*Math.sin(f),lerp(a.y,b.y,k),RZ+d*Math.cos(f));
   S.tool(p);held.visible=t>.27&&t<.8;held.position.set(p.x,p.y-h,p.z);S.focus=[p.x,p.y-.6,p.z];return t>=.8},
  rest(){S.tool(REST);held.visible=false}};
 S.rest();return S}
