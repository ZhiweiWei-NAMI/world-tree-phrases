import * as THREE from 'three';

const STAGES=[
 {at:0,name:'小苗',tip:'两片子叶先探出地面',height:1.20,width:.47,branches:0,forks:0,leaves:7,root:.47,span:5.35},
 {at:1,name:'扎根',tip:'根抓稳岛心，第一圈枝条伸展',height:2.34,width:1.02,branches:4,forks:1,leaves:9,root:.91,span:6.10},
 {at:5,name:'抽枝',tip:'主干分出次级枝，叶荫开始连起来',height:3.63,width:1.59,branches:7,forks:2,leaves:11,root:1.39,span:6.95},
 {at:20,name:'成荫',tip:'次级枝铺开，青叶和金叶分成几层',height:4.89,width:2.34,branches:9,forks:3,leaves:13,root:1.93,span:7.95},
 {at:60,name:'世界树',tip:'三层树冠合拢，长根伸向岸边',height:6.34,width:3.08,branches:12,forks:3,leaves:15,root:2.66,span:9.40}
];
const shades={bark:['#895035','#9d5d3c','#a96942','#b77c4d','#83553b','#ba8251'],root:['#7f5538','#97704b','#a78250','#886640'],sky:['#82b66b','#8fc17c','#97c680','#b7d48b','#6eae79','#aaca80'],mid:['#568b60','#63986b','#7dab6a','#68a37e','#9db976','#71ad83'],blue:['#408872','#498968','#579d8f','#75b394','#438a7a','#5d9b87'],gold:['#b8904e','#d1ae62','#dfbe73','#bd9b57','#e0c884','#a9bf74'],soil:['#a18756','#947149','#c29860','#8e6f4e','#b38a54','#b29463'],sod:['#9fb980','#a5bd83','#9ab67e','#a7be85','#a0ba80','#9eb97d'],edge:['#6e975c','#81a164','#a4b477','#699460'],water:['#81b5bc','#8dbbc2','#9bc5ca','#89bac2']};
const tau=Math.PI*2,clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const v=(x,y,z)=>[x,y,z],add=(x,y)=>x.map((a,i)=>a+y[i]),sub=(x,y)=>x.map((a,i)=>a-y[i]),mul=(x,k)=>x.map(a=>a*k),dot=(x,y)=>x.reduce((s,a,i)=>s+a*y[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=x=>mul(x,1/(Math.sqrt(dot(x,x))||1)),lerp=(a,b,k)=>add(mul(a,1-k),mul(b,k));
const S=(t,a,b)=>a+(b-a)*t;
function random(seed){let t=seed>>>0;return ()=>{t=(Math.imul(1664525,t)+1013904223)>>>0;return t/4294967296}}
function pick(a,i){return a[(i%a.length+a.length)%a.length]}
function sensor(raw){return clamp(Math.trunc(Number(raw)||0),0,10000000)}
function phase(n){for(let i=4;i>0;i--)if(n>=STAGES[i].at)return i;return 0}
function curved(a,b,c,d,t){const k=1-t;return add(add(mul(a,k*k*k),mul(b,3*k*k*t)),add(mul(c,3*k*t*t),mul(d,t*t*t)))}
function tube(out,pts,radii,palette,seed,sides=8){
 const rings=pts.map((p,i)=>{
  const dir=norm(sub(pts[Math.min(pts.length-1,i+1)],pts[Math.max(0,i-1)]));
  const u=norm(cross(dir,Math.abs(dir[1])>.87?v(0,0,1):v(0,1,0))),w=cross(dir,u);
  return Array.from({length:sides},(_,j)=>{
   const f=j*tau/sides+.08;
   return add(p,mul(add(mul(u,Math.cos(f)),mul(w,Math.sin(f))),radii[i]*(1+.08*Math.sin(j*5.3+seed))))
  })
 });
 for(let i=0;i<rings.length-1;i++){
  for(let j=0;j<sides;j++){
   const k=(j+1)%sides, col=pick(palette,j+seed+(i%3===2?3:0));
   out.push([rings[i][j],rings[i][k],rings[i+1][k],col],[rings[i][j],rings[i+1][k],rings[i+1][j],col]);
  }
 }
 const a=rings.at(-1),p=pts.at(-1);
 for(let j=0;j<sides;j++)out.push([a[j],a[(j+1)%sides],p,pick(palette,j+seed)]);
}
function limb(out,start,end,arch,r0,r1,pal,seed,sides=7){
 const vec=sub(end,start), curl=seed%2===0?1:-1, side=pal===shades.root?mul(norm(v(-vec[2],0,vec[0])),curl*(r0*2.3+.035)):v(0,0,0),b=add(add(add(start,mul(vec,.22)),v(0,arch*.76,0)),side),c=add(add(add(start,mul(vec,.69)),v(0,arch*.32,0)),mul(side,.58));
 const pts=Array.from({length:5},(_,i)=>curved(start,b,c,end,i/4));
 tube(out,pts,pts.map((_,i)=>S(i/4,r0,r1)),pal,seed,sides);
 return pts;
}
function island(body,water,detail){
 const N=30, angles=Array.from({length:N},(_,i)=>tau*i/N);
 const r=(a)=>3.26+.17*Math.sin(3*a+.42)+.14*Math.cos(5*a+.35)+.12*Math.sin(7*a-.16);
 const terrain=[
  [0,1],[-.12,1.014],[-.28,.992],[-.47,.967],[-.63,.906],[-.72,.81]
 ].map(([y,scale],i)=>angles.map((a,j)=>v(Math.cos(a)*r(a)*scale,y+(i===0?0:.025*Math.sin(j*1.83+i*.37)),Math.sin(a)*r(a)*scale*.92)));
 const top=terrain[0],mid=angles.map((a,i)=>v(Math.cos(a)*(1.58+.04*Math.sin(i)),.008,Math.sin(a)*1.42));
 for(let i=0;i<N;i++){
  const j=(i+1)%N,cc='#99b27b';
  body.push([v(0,.008,0),mid[j],mid[i],cc],[mid[i],mid[j],top[j],cc],[mid[i],top[j],top[i],cc])
  for(let t=0;t<terrain.length-1;t++){
   const a=terrain[t],b=terrain[t+1],col=t===0?pick(shades.edge,i):pick(shades.soil,i+t*3);
   body.push([a[i],a[j],b[j],col],[a[i],b[j],b[i],col]);
  }
 }
 const rng=random(120);
 // Asymmetric growth patches, not a radiating ground pattern.
 for(let j=0;j<22;j++){
  const a=rng()*tau,rr=.72+rng()*2.14,p=v(Math.cos(a)*rr,.016,Math.sin(a)*rr*.83),n=7;
  const k=[.20,.35,.47,.30][j%4],color=pick(['#9fb77d','#95ad78','#a5b982','#9ab880','#9bb47f'],j);
  const rim=Array.from({length:n},(_,i)=>{const ang=tau*i/n,r=k*(.68+rng()*.45);return add(p,v(Math.cos(ang)*r,0,Math.sin(ang)*r*.77))});
  for(let i=0;i<n;i++)detail.push([p,rim[(i+1)%n],rim[i],color]);
 }
 for(let i=0;i<34;i++){
  const a=rng()*tau,rr=1.5+rng()*1.5,x=Math.cos(a)*rr,z=Math.sin(a)*rr*.89;
  if(i%3===0){
   const h=.06+rng()*.12, k=.07+rng()*.10;
   for(let j=0;j<3;j++)detail.push([v(x-k*.4+.042*j,.04,z),v(x+k*.4+.042*j,.04,z+.08),v(x+.042*j+k*.32,.04+h,z-.065),pick(shades.edge,i+j)]);
  }else if(i%5===0){
   const o=v(x,.04,z),a=add(o,v(-.13,.025,-.07)),b=add(o,v(.12,.05,-.06)),c=add(o,v(.09,0,.1)),e=add(o,v(-.07,0,.13)),t=add(o,v(-.01,.11,.006));
   for(const [n,w,j] of [[a,b,0],[b,c,1],[c,e,2],[e,a,3]])detail.push([n,w,t,pick(['#9ca18a','#a6aa93','#c1bda4','#899981'],j)]);
  }
 }
 // A paper trail winds around the island before disappearing behind the trunk.
 let a=.12,b=2.27;
 for(let j=0;j<22;j++){
  const t=j/22,n=(j+1)/22;
  const corner=(x,w)=>{const u=S(x,a,b),rr=S(x,2.93,.68)+Math.sin(4*x)*.21;return v(Math.cos(u)*(rr+w),.057,Math.sin(u)*(rr+w)*.88)};
  const y1=corner(t,-.095),y2=corner(t,.095),z1=corner(n,-.095),z2=corner(n,.095);
  detail.push([y1,y2,z1,'#c9c58b'],[z1,y2,z2,'#c9c58b']);
 }
 // The strip of lake surrounding the soil is deliberately matte; lettering never competes with reflections.
 const nW=42, circles=[4.54,4.88,5.21];
 function lake(a,r){return v(Math.cos(a)*r,-.665,Math.sin(a)*r*.78)}
 for(let i=0;i<nW;i++){
  const u=i*tau/nW,w=(i+1)*tau/nW;
  water.push([v(0,-.667,0),lake(w,circles[0]),lake(u,circles[0]),'#8dbbc2']);
  for(let k=1;k<3;k++){
   const r=circles[k-1],s=circles[k],shade=k===1?'#a0cbd0':'#afd4d5';
   water.push([lake(u,r),lake(w,r),lake(u,s),shade],[lake(u,s),lake(w,r),lake(w,s),shade]);
  }
 }
 // Broken ripples catch horizontal light at a few quiet locations.
 for(const [a,l,r] of [[.16,.77,4.12],[1.26,.49,4.41],[2.65,.55,4.29],[4.03,.73,4.54],[5.23,.62,4.17]]){
  for(let i=0;i<10;i++){
   const u=a+i*l/10,w=a+(i+1)*l/10,upper=.018+.03*Math.sin(i*.31);
   const x=lake(u,r),y=lake(w,r),z=lake(u,r+upper),q=lake(w,r+upper);for(const o of [x,y,z,q])o[1]+=.008;
   water.push([x,y,z,'#c7e4d4'],[z,y,q,'#c7e4d4']);
  }
 }
}
function shape(g){
 const s=STAGES[g],rng=random(19091+g*971),ground=[],wood=[],fol=[],water=[],detail=[],tips=[];
 island(ground,water,detail);
 const h=s.height,b=[-.03,.001,-.12],twist=g>=3?.38+(g-3)*.11:.10+.06*g, stem=t=>v(b[0]+twist*Math.sin(t*6.6+.6)*Math.sin(t*Math.PI*.88)+s.width*.07*t*t,.041+h*t,b[2]+twist*.66*(Math.cos(t*6.6+.38)-Math.cos(.38))*Math.sin(t*Math.PI*.66));
 const baseR=[.045,.102,.186,.29,.49][g], main=[];
 for(let i=0;i<18;i++)main.push(stem(i/17));
 const trunkRadius=t=>baseR*(.06+.67*(1-t)**1.10+.27*Math.exp(-18*t));
 tube(wood,main,main.map((_,i)=>trunkRadius(i/17)),g===0?['#668552','#73915d','#6b9b55','#799a65']:shades.bark,2,9);
 if(g>=3){
  for(let k=0;k<(g===4?6:4);k++){
   const tMax=[.34,.51,.63,.42,.70,.53][k],side=k*tau/6+.25,rib=[];
   for(let j=0;j<13;j++){
    const t=tMax*j/12,a=side+2.6*t+Math.sin(t*4)*.27,r=trunkRadius(t)*.90;
    rib.push(add(stem(t),v(Math.cos(a)*r,-.01,Math.sin(a)*r)));
   }
   tube(wood,rib,rib.map((_,j)=>baseR*(.018+.19*(1-j/12)**.91)), k%2?shades.root:shades.bark,k+12,7);
  }
 }
 for(let i=0;i<[2,4,5,7,9][g];i++){
  const a=i*tau/[2,4,5,7,9][g]+(i%2*.22-.23),deep=g>=3&&i%3!==0,rr=deep?Math.min(3.48,s.root*(1.08+rng()*.24)):s.root*(.65+rng()*.38),ending=a+(i%2?.24:-.26),tip=v(Math.cos(ending)*rr,deep&&rr>2.85?-.18:.023,Math.sin(ending)*rr*.91);
  const start=v(Math.cos(a)*baseR*.68,.066+baseR*.76,Math.sin(a)*baseR*.72);
  limb(wood,start,tip,.12+baseR*.35,baseR*(.36+rng()*.33),.012,shades.root,i,7);
  if(g>=3&&i%3===1){
   const p=lerp(start,tip,.65);
   const q=add(tip,v(-Math.sin(a)*.38,0,Math.cos(a)*.38));
   limb(wood,p,q,.065,baseR*.14,.008,shades.root,i+1,6)
  }
 }
 function leaf(x,dir,len,wide,col,bend){
  fol.push({p:x,dir,len,wide,col,bend});
 }
 function cluster(p,dir,r,count,palette){
  const axis=norm(dir);const up=norm(add(v(0,1,0),mul(axis,.22)));
  const left=norm(cross(up,Math.abs(axis[1])>.83?v(0,0,1):axis));
  const front=norm(cross(left,up));
  for(let j=0;j<count;j++){
   const a=j*2.399963+.25*rng(),rad=j===0?0:Math.sqrt((j+.5)/count)*r;
   const extension=add(mul(left,Math.cos(a)*rad),mul(front,Math.sin(a)*rad*.78));
   const q=add(add(p,extension),mul(up,.24*r*Math.cos(j*1.7)+(rng()-.3)*.16*r));
   const heading=norm(add(add(mul(extension,.86),mul(axis,.37+rng()*.22)),v(0,(rng()-.42)*.51,0)));
   const L=(.22+rng()*.32)*(g===0?.75:1+s.width*.12);
   leaf(q,heading,L,.48+rng()*.24,pick(palette,j+Math.floor(rng()*10)),.115+rng()*.17);
  }
 }
 if(g===0){
  const p=stem(.71);
  leaf(add(p,v(-.021,0,0)),norm(v(-.8,.35,.36)),.66,.65,'#83ad60',.17);
  leaf(add(p,v(.018,.02,-.01)),norm(v(.84,.36,.24)),.64,.68,'#a1c275',.21);
  leaf(stem(.92),norm(v(.28,.75,-.47)),.48,.48,'#9ebf71',.14);
  cluster(stem(1),v(.40,.62,-.15),.18,5,shades.sky);
 }else{
  for(let i=0;i<s.branches;i++){
   const per=g===4?4:3,band=Math.min(2,Math.floor(i/per)),slot=i%per;
   const t=g>=3?[.42,.61,.81][band]+.048*slot+(rng()-.5)*.024:.39+.55*i/(s.branches-1);
   const a=(g>=3?slot*tau/per+[.24,.96,1.62][band]:i*2.399963+g*.12)+(rng()-.5)*.23;
   const c=stem(t),dir=v(Math.cos(a),.052,Math.sin(a));
   const baseShape=Math.sin((t-.18)*Math.PI)**.85, length=g>=3?s.width*[.98,.88,.68][band]*(.86+rng()*.20):s.width*(.46+.49*baseShape)*(1-.44*(t-.39))*(.87+rng()*.26);
   const x=add(add(c,mul(dir,length)),v(0,.22+length*(g>=3?.10+rng()*.075:.22+rng()*.19),0));
   const p=limb(wood,c,x,.10+length*.28,baseR*(.41-.23*t),baseR*.047,shades.bark,i+3);
   const head=norm(sub(x,p[2])),pal=g>=3?(i%8===6?shades.gold:band===0?shades.blue:band===1?shades.mid:shades.sky):t>.78?shades.sky:i%5===1&&g>=2?shades.gold:i%3===1?shades.blue:shades.mid;
   const zone=(.31+s.width*(g>=3?.225:.19))*(1-.22*(t-.4));
   cluster(x,head,zone,s.leaves+3,pal);
   tips.push(add(x,v(0,.21,0)));
   for(let k=0;k<s.forks;k++){
    const from=p[1+k%3], offset=k===1?-.77:.62+k*.22,angle=a+offset;
    const way=v(Math.cos(angle),.09,Math.sin(angle)),d=length*(.28+.16*rng()+(k===0?.08:0));
    const to=add(add(from,mul(way,d)),v(0,.19+d*.29,0));
    limb(wood,from,to,.12+d*.32,baseR*(.18-.032*k),.008,shades.bark,i*3+k+1,6);
    cluster(to,way,zone*.83,s.leaves,pal);
    if(g>=3&&k===2){
     const ark=add(to,mul(norm(add(mul(dir,.6),way)),.32+g*.05));
     cluster(ark,dir,zone*.61,s.leaves-2,i%6===2?shades.gold:pal);
    }
   }
  }
  for(let i=0;i<3+g;i++){
   const a=i*2.39996+.866,p=add(stem(.91+i*.014),v(Math.cos(a)*s.width*.19,.09+i*.019,Math.sin(a)*s.width*.19));
   cluster(p,v(Math.cos(a),.38,Math.sin(a)),.22+s.width*.11,s.leaves, i===4&&g>2?shades.gold:shades.sky);
  }
 }
 if(tips.length<2)tips.push(add(stem(.64),v(-.34,.2,0)),add(stem(.87),v(.34,.22,.04)));
 return {ground,wood,fol,water,detail,tips,s};
}

const COLOR_CACHE=new Map();
function paint(hex){
 if(!COLOR_CACHE.has(hex))COLOR_CACHE.set(hex,new THREE.Color(hex));
 return COLOR_CACHE.get(hex);
}
function geometry(tri,vertexColor=true){
 const pos=new Float32Array(tri.length*9),cols=new Float32Array(tri.length*9);
 for(let i=0;i<tri.length;i++){
  const q=tri[i],c=paint(q[3]);
  for(let j=0;j<3;j++){pos.set(q[j],(i*3+j)*3);cols.set([c.r,c.g,c.b],(i*3+j)*3)}
 }
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
 if(vertexColor)geo.setAttribute('color',new THREE.BufferAttribute(cols,3));
 geo.computeVertexNormals();return geo;
}
function folds(){
 const zones=[[0,0,.0],[.21,.33,.11],[.47,.54,.18],[.70,.42,.11],[.87,.25,.05],[1,0,0]];
 const polys=[];
 for(let i=0;i<zones.length-1;i++){
  const [x,w,m]=zones[i],[y,n,k]=zones[i+1];
  const root=v(0,x,m),tip=v(0,y,k),left=v(-w,x,0),right=v(w,x,-.025*x),up=v(-n,y,0),next=v(n,y,-.025*y);
  polys.push([root,left,tip,'#fef3d9'],[tip,left,up,'#f6ead2'],[root,tip,right,'#e6caa4'],[tip,next,right,'#f0d9b7']);
 }
 return polys;
}
const FOLDS=folds();
function bases(d){
 const up=norm(d.dir),x=norm(cross(up,Math.abs(up[1])>.94?v(0,0,1):v(0,1,.22))),z=norm(cross(x,up));
 return {x,y:up,z};
}
function polyLeaf(d){
 const {x,y,z}=bases(d);
 return FOLDS.map(([a,b,c,tone])=>[
  ...[a,b,c].map(q=>add(d.p,add(add(mul(x,q[0]*d.wide*d.len),mul(y,q[1]*d.len)),mul(z,q[2]*d.len*(.70+d.bend*2.3))))),d.col,tone==='\#e6caa4'?.83:.98
 ]);
}
function dispose(scene){
 scene.traverse(obj=>{obj.geometry?.dispose();if(Array.isArray(obj.material))obj.material.forEach(m=>m.dispose());else obj.material?.dispose()});
}
function webgl(canvas,low){
 const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:!low,powerPreference:'low-power'});
 renderer.setClearColor(0x000000,0);
 renderer.outputColorSpace=THREE.SRGBColorSpace;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;renderer.shadowMap.autoUpdate=false;
 renderer.setPixelRatio(Math.min(low?1.08:1.65,window.devicePixelRatio||1));
 return renderer;
}
function sceneFor(model,low){
 const scene=new THREE.Scene(), tree=new THREE.Group();scene.add(tree);
 const hemi=new THREE.HemisphereLight(0xfff8ed,0x8cad96,2.28);scene.add(hemi);
 const sun=new THREE.DirectionalLight(0xffe4bd,1.46);sun.position.set(-4.9,7.8,2.6);
 sun.castShadow=true;sun.shadow.mapSize.setScalar(low?512:1024);
 sun.shadow.camera.left=-5.1;sun.shadow.camera.right=5.1;sun.shadow.camera.top=5;sun.shadow.camera.bottom=-5;sun.shadow.camera.near=.4;sun.shadow.camera.far=21;
 sun.shadow.bias=-.0004;sun.shadow.normalBias=.022;sun.shadow.radius=2.7;
 sun.target.position.set(0,1.25,0);scene.add(sun,sun.target);
 const fill=new THREE.DirectionalLight(0xe5ebd4,.76);fill.position.set(4,1,-4);scene.add(fill);
 function mesh(part,to=scene,caster=false,receiver=true){
  const g=geometry(part),m=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  const o=new THREE.Mesh(g,m);o.castShadow=caster;o.receiveShadow=receiver;to.add(o);return o;
 }
 mesh(model.water,scene,false,true);mesh(model.ground,scene,true,true);mesh(model.detail,scene,true,true);mesh(model.wood,tree,true,true);
 const foliage=new THREE.InstancedMesh(geometry(FOLDS),new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}),model.fol.length);
 const x=new THREE.Vector3(),y=new THREE.Vector3(),z=new THREE.Vector3(),at=new THREE.Vector3(),m=new THREE.Matrix4();
 model.fol.forEach((d,i)=>{
  const b=bases(d);
  x.fromArray(mul(b.x,d.wide*d.len));y.fromArray(mul(b.y,d.len));z.fromArray(mul(b.z,d.len*(.70+d.bend*2.3)));
  m.makeBasis(x,y,z);at.fromArray(d.p);m.setPosition(at);foliage.setMatrixAt(i,m);foliage.setColorAt(i,paint(d.col));
 });
 foliage.instanceMatrix.needsUpdate=true;foliage.instanceColor.needsUpdate=true;foliage.castShadow=true;foliage.receiveShadow=true;tree.add(foliage);
 return {scene,tree,light:sun};
}
function view(model,angle,pitch,width,height){
 const s=model.s,aspect=width/Math.max(1,height);
 const elevation=Math.atan(pitch),cx=Math.cos(elevation),sx=Math.sin(elevation);
 const narrow=aspect<1.48, low=-.70*cx-(narrow?5.25:4.95)*sx,high=(s.height+(s.at===0?.49:s.at>=20?1.12:.94))*cx+s.width*.65*sx;
 const span=Math.max(s.span,(high-low)*(s.at>=20?1.155:1.13),(narrow?7.90:s.at===0?7.0:7.35)/Math.max(.50,aspect));
 const center=(low+high)*.5/cx+(s.at>=20?.16:narrow?.115:0);
 const cam=new THREE.OrthographicCamera(-aspect*span/2,aspect*span/2,span/2,-span/2,.05,80);
 cam.position.set(Math.sin(angle)*11,center+pitch*11,Math.cos(angle)*11);
 cam.lookAt(0,center,0);cam.updateProjectionMatrix();cam.updateMatrixWorld();
 return cam;
}
function screen(x,cam,width,height){
 const pt=new THREE.Vector3(...x).project(cam);
 return [(pt.x+1)*width/2,(1-pt.y)*height/2,pt.z];
}
function flatTree(model,cam,width,height){
 const W=500,H=width?Math.round(500*height/width):380, face=[];
 const rendered=[];
 for(const [items,soft] of [[model.water,false],[model.ground,false],[model.detail,false],[model.wood,true]])for(const q of items)rendered.push([...q,soft?.89:1]);
 const stride=model.fol.length>420?3:model.fol.length>180?2:1;
 for(let i=0;i<model.fol.length;i+=stride){
  const tr=polyLeaf(model.fol[i]);for(let k=0;k<tr.length;k+=2)rendered.push(tr[k]);
 }
 const light=norm(v(-.52,.82,.41));
 for(const [a,b,c,col,soft] of rendered){
  const na=screen(a,cam,W,H),nb=screen(b,cam,W,H),nc=screen(c,cam,W,H);
  const depth=(na[2]+nb[2]+nc[2])/3,N=norm(cross(sub(b,a),sub(c,a)));
  if(depth<-1||depth>1)continue;
  const exposure=(.82+.21*Math.abs(dot(N,light)))*soft, hue=paint(col).clone().multiplyScalar(exposure).getHexString();
  face.push([depth,[na,nb,nc].map(z=>z[0].toFixed(1)+','+z[1].toFixed(1)).join(' '),hue]);
 }
 face.sort((x,y)=>y[0]-x[0]);
 return '<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="世界树的静态立体投影" xmlns="http://www.w3.org/2000/svg">'+face.map(k=>'<polygon points="'+k[1]+'" fill="#'+k[2]+'" stroke="#'+k[2]+'" stroke-width=".32"/>').join('')+'</svg>';
}
function mount(host,options={}){
 const doc=host.ownerDocument,win=doc.defaultView;
 const perf={draws:0,lastSubmitMs:0,peakSubmitMs:0,calls:0,triangles:0};
 let current={...options},nodes=[],renderer=null,model=null,rendered=null,stage=-1,dead=false, frame=0,angle=-.33,pitch=.50,drag=null,animate=0,cam=null,root=null,size=[0,0];
 const make=(tag,cls)=>{const a=doc.createElement(tag);a.className=cls;return a};
 const base=make('div','xy-tree-stage'),can=make('canvas','xy-tree-world'),flat=make('div','xy-tree-flat'),pins=make('div','xy-tree-pins'),notice=make('span','xy-tree-mode');
 const maxTurn=1.18;
 base.tabIndex=0;base.setAttribute('role','group');base.setAttribute('aria-label','世界树，方向键转动视角，Home 复位');
 can.setAttribute('aria-hidden','true');notice.setAttribute('aria-live','polite');
 base.append(can,flat,pins,notice);host.append(base);
 const low=()=>Number.isFinite(win.navigator?.deviceMemory)&&win.navigator.deviceMemory>0&&win.navigator.deviceMemory<=2;
 const mobile=()=>win.matchMedia?.('(pointer: coarse)').matches||win.innerWidth<650;
 const restrained=()=>current.reduced||win.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 function disposeDraw(){
  if(rendered){rendered.light.shadow.map?.dispose();dispose(rendered.scene);rendered=null}
 }
 function loseReferences(){
  if(renderer){renderer.dispose();renderer=null}
  disposeDraw();
 }
 function useStatic(error){
  loseReferences();
  base.dataset.renderer='fallback'; can.hidden=true;flat.hidden=false;notice.textContent='静态视图';
  base.setAttribute('aria-label','世界树，静态视图；用 Tab 查看词叶');
  current.onUnavailable?.(error);
 }
 if(current.forceStatic||low())useStatic(current.forceStatic?'requested':'low-memory');
 else try{
  renderer=webgl(can,mobile());
  base.dataset.renderer='webgl';can.hidden=false;flat.hidden=true;
 }catch{useStatic('webgl-unavailable')}
 function positionNodes(){
  if(!cam)return;
  const [w,h]=size,compact=w<485,maxVisible=compact?2:4;
  const occupied=[], radius=compact?24:26;
  for(const [i,[el]] of nodes.entries()){
   const pos=model.tips[(i*5+1)%model.tips.length];
   const [x,y]=screen(pos,cam,w,h);
   // Headless label pixels never obscure the trunk; only a few available branch tips carry touchable leaf marks.
   const options=[[x,y],[x+(x<w*.5?-13:13),y-8],[x,y+13]];
   const pt=options.find(([a,b])=>a>radius&&a<w-radius&&b>radius&&b<h-radius&&
    occupied.every(([u,v])=>Math.abs(u-a)>45||Math.abs(v-b)>45));
   if(occupied.length>=maxVisible||!pt){el.hidden=true;continue}
   occupied.push(pt);el.hidden=false;el.style.left=pt[0]+'px';el.style.top=pt[1]+'px';
  }
  base.dataset.markers=String(occupied.length);
 }
 function allocate(force=false){
  const r=base.getBoundingClientRect(),next=[Math.max(1,r.width),Math.max(1,r.height)];
  if(force||next.some((x,i)=>Math.abs(x-size[i])>.5)){
   size=next;if(renderer)renderer.setSize(size[0],size[1],false);if(!renderer)root=null;
  }
 }
 function draw(time=win.performance.now()){
  frame=0;if(dead||!model)return;
  allocate();const [w,h]=size;cam=view(model,angle,pitch,w,h);
  if(w<10||h<10)return;
  if(renderer&&rendered){
   if(animate){
    const q=clamp((time-animate)/440,0,1),ease=1-(1-q)**3;
    rendered.tree.scale.y=.91+ease*.09;
    renderer.shadowMap.needsUpdate=true;
    if(q<1)queue();else animate=0
   }
   const start=win.performance.now();renderer.render(rendered.scene,cam);
   perf.lastSubmitMs=win.performance.now()-start;perf.peakSubmitMs=Math.max(perf.peakSubmitMs,perf.lastSubmitMs);
   perf.draws++;perf.calls=renderer.info.render.calls;perf.triangles=renderer.info.render.triangles;
  }else if(root!==model){
   flat.innerHTML=flatTree(model,cam,w,h);root=model;
  }
  positionNodes();
 }
 function queue(){if(!dead&&!frame)frame=win.requestAnimationFrame(draw)}
 function label(){
  const here=STAGES[stage];
  base.dataset.stage=String(stage);
  base.dataset.name=here.name;
  const entries=Array.isArray(current.leaves)?current.leaves.slice(0,8):[];
  pins.replaceChildren();nodes=[];
  if(typeof current.onPick==='function')for(const item of entries){
   const word=typeof item==='string'?item:item?.word;
   if(typeof word!=='string'||!word||nodes.some(x=>x[1]===word))continue;
   const button=make('button','xy-tree-word');
   button.type='button';button.dataset.treeLeaf=word;button.title=word;button.setAttribute('aria-label','查看词叶 '+word);
   const icon=doc.createElementNS('http://www.w3.org/2000/svg','svg'),mark=doc.createElementNS('http://www.w3.org/2000/svg','path');
   icon.setAttribute('viewBox','0 0 22 22');icon.setAttribute('width','17');icon.setAttribute('height','17');icon.setAttribute('aria-hidden','true');
   mark.setAttribute('d','M5 16C3 8 9 4 18 4c-1 9-4 13-12 12zm1 2c3-4 6-7 9-9');mark.setAttribute('fill','none');mark.setAttribute('stroke','currentColor');mark.setAttribute('stroke-width','1.65');mark.setAttribute('stroke-linecap','round');mark.setAttribute('stroke-linejoin','round');
   icon.append(mark);button.append(icon);
   button.addEventListener('click',()=>current.onPick?.(word),{passive:true});
   pins.append(button);nodes.push([button,word])
  }
 }
 function update(changes={}){
  if(dead)return;
  current={...current,...changes};
  const n=sensor(current.total),selected=phase(n);
  if(stage!==selected){
   const grow=stage>=0&&selected>stage&&!restrained();
   stage=selected;model=shape(stage);root=null;disposeDraw();
   if(renderer){
    rendered=sceneFor(model,mobile());renderer.shadowMap.needsUpdate=true;
    if(grow)animate=win.performance.now();else animate=0;
   }
  }
  label();queue();
 }
 function reset(){angle=-.33;pitch=.50;queue()}
 function lose(e){e.preventDefault();useStatic('context-lost');root=null;queue()}
 function press(e){
  if(!renderer||e.button!==0||e.target.closest('button'))return;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:angle,vertical:pitch,active:false,type:e.pointerType};
 }
 function move(e){
  if(!drag||drag.id!==e.pointerId||!renderer)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.active){
   if(drag.type==='touch'&&Math.abs(dy)>Math.abs(dx)&&Math.abs(dy)>7){drag=null;return}
   if(Math.hypot(dx,dy)<6)return;
   drag.active=true;try{base.setPointerCapture(e.pointerId)}catch{}
   base.dataset.turning='true';
  }
  angle=clamp(drag.start+dx*.009,-.33-maxTurn,-.33+maxTurn);
  if(drag.type!=='touch')pitch=clamp(drag.vertical-dy*.004,.29,.71);
  queue();
 }
 function end(){drag=null;delete base.dataset.turning}
 function key(e){
  if(!renderer||e.target!==base)return;
  if(e.key==='Home')reset();
  else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){angle=clamp(angle+(e.key==='ArrowRight'?.20:-.20),-.33-maxTurn,-.33+maxTurn);queue()}
  else if(e.key==='ArrowUp'||e.key==='ArrowDown'){pitch=clamp(pitch+(e.key==='ArrowUp'?.07:-.07),.29,.71);queue()}
  else return;
  e.preventDefault();
 }
 function resized(){allocate(true);queue()}
 const signals=[['pointerdown',press],['pointermove',move],['pointerup',end],['pointercancel',end],['lostpointercapture',end],['keydown',key]];
 for(const [type,fn] of signals)base.addEventListener(type,fn,{passive:type!=='keydown'});
 can.addEventListener('webglcontextlost',lose);
 const observer=win.ResizeObserver?new win.ResizeObserver(resized):null;
 if(observer)observer.observe(base);else win.addEventListener('resize',resized);
 update(options);
 return {get stats(){return {...perf,instances:model?.fol.length||0,branches:model?.s.branches||0}},get mode(){return renderer?'webgl':'fallback'},update,reset,destroy(){
  if(dead)return;dead=true;observer?.disconnect();if(!observer)win.removeEventListener('resize',resized);
  if(frame)win.cancelAnimationFrame(frame);
  can.removeEventListener('webglcontextlost',lose);
  for(const [type,fn] of signals)base.removeEventListener(type,fn);
  if(renderer){disposeDraw();renderer.dispose();renderer.forceContextLoss();renderer=null}
  nodes=[];model=null;root=null;base.remove();can.width=can.height=1;
 }};
}
globalThis.XiaoyaWorldTree=Object.freeze({mount,stages:STAGES.map(({at,name,tip})=>Object.freeze({at,name,tip}))});
