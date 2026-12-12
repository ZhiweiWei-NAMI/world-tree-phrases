/* 掌心温室 | A little paper conservatory. Original parametric cut-paper illustrations.
   All shapes local; physical panes share a perspective camera. Photos and font fetches: none. */
(()=>{
'use strict';
const active=new WeakMap(),names={sprout:'小芽',lin:'林屿',su:'苏晚'};
let count=0;
const xml=(content,box='0 0 560 354',aspect='xMidYMax slice')=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+box+'" preserveAspectRatio="'+aspect+'" fill="none" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+content+'</svg>';
const G=(inner,attr='')=>'<g '+attr+'>'+inner+'</g>';
const F=(inner,x,y,scale=1,angle=0)=>G(inner,'transform="translate('+x+' '+y+') rotate('+angle+') scale('+scale+')"');
const path=(d,fill='none',stroke='none',width=1,opacity=1)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'" opacity="'+opacity+'"/>';
const line=(d,stroke,width=1,opacity=1)=>path(d,'none',stroke,width,opacity);
const oval=(x,y,a,b,fill,o=1)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+a+'" ry="'+b+'" fill="'+fill+'" opacity="'+o+'"/>';
const bar=(x,y,w,h,r,fill,o=1)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'" opacity="'+o+'"/>';
const grad=(n,c,d,e,rad=false)=>{
 const k=rad?'radialGradient':'linearGradient';
 return '<'+k+' id="'+n+'" '+(rad?'cx=".36" cy=".28" r=".82"':'x2=".18" y2="1"')+'><stop stop-color="'+c+'"/>'+(e?'<stop offset=".6" stop-color="'+e+'"/>':'')+'<stop offset="1" stop-color="'+d+'"/></'+k+'>';
};
const url=n=>'url(#'+n+')',D=(...defs)=>'<defs>'+defs.join('')+'</defs>';
// A small pool of occlusion below an object, with a lighter penumbra.
const seat=(x,y,w,h,c='#4b2a18')=>oval(x+5,y+2,w,h,c,.13)+oval(x,y,w*.77,h*.71,c,.24)+oval(x,y-1,w*.62,h*.5,c,.33);
const repeat=(n,fn)=>Array.from({length:n},(_,j)=>fn(j)).join('');
const colors={
 morning:['#9bdada','#ffebbe','#fff6cf','#a2c9a7','#709f78','#417f66','#fff3ce','#f7bd70','#ad6c47','#ffdfa3'],
 afternoon:['#6dc5db','#fff1cc','#ffefaa','#88c5af','#4fa488','#307765','#ffefbc','#efad68','#a66341','#f8dc97'],
 evening:['#bb9aca','#ffcd81','#ffe6a0','#bc8a82','#916876','#71566b','#ffdaa1','#e58d5d','#95513c','#ffc786'],
 night:['#203860','#7190ab','#ffeaad','#56778c','#39576b','#213d4e','#b5a793','#a87559','#674241','#f0b46b'],
 rain:['#365373','#92a5ab','#dee3cd','#537582','#3c626a','#2a4a5a','#b5a891','#ad7d62','#644741','#ffd898']
};
const route=[
 'smmnnzzy','cccmbcz','fafffffacc','caccccmc','cczccccc','ccfnccmcc','bbbbwbb','mbsbbmm','mcffafmf'
],feels={s:'morning',m:'morning',f:'focus',a:'focus',b:'celebrate',c:'comfort',n:'night',z:'sleepy',y:'sleepy',w:'milestone'};
const byId=Object.fromEntries(route.flatMap((row,i)=>Array.from(row,(code,j)=>['S'+(i+1)+'.'+(j+1),{id:'S'+(i+1)+'.'+(j+1),mood:feels[code],rain:(i===5&&j===3)||(i===0&&j===4)}])));
function clockPeriod(date=new Date()){const h=date.getHours();return h<6||h>=21?'night':h<11?'morning':h<17?'afternoon':'evening'}
function normalize(a,reduce){
 const period=Object.hasOwn(colors,a.period)&&a.period!=='rain'?a.period:clockPeriod(),scene=byId[a.sceneId];
 const persona=Object.keys(names).find(k=>k===a.persona||names[k]===a.persona)||'sprout';
 const mode=a.mode==='mono'||a.mode==='D'||a.lowPower?'D':'A';
 const rest=!!(a.rest||a.restricted);
 const mood=rest?'sleepy':scene?.mood==='milestone'||a.sceneId==='S6.4'?scene.mood:Object.values(feels).includes(a.mood)?a.mood:scene?.mood||'focus';
 const rain=a.weather==='rain'||(a.weather!=='clear'&&(scene?.rain||mood==='night'&&period==='night'));
 return {period,persona,mode,rest,mood,stage:Math.min(5,Math.max(1,parseInt(a.stage)||1)),motion:!reduce&&a.motion!==false&&mode==='A'&&!a.restricted,weather:rain?'rain':'clear',palette:rain?'rain':period,sceneId:scene?.id||''};
}
function sparkle(x,y,s,c){return F(path('M0-9Q1-1 7 0Q1 1 0 9Q-1 1-7 0Q-1-1 0-9Z',c),x,y,s)}
function cloud(x,y,s,c){return F(path('M0 18Q2 6 19 8Q31-8 44 5Q62-12 71 9Q86 5 94 18Q53 23 0 18',c,'none',1,.78),x,y,s)}
function horizon(s,id){
 const c=colors[s.palette],night=['night','rain'].includes(s.palette),x=s.period==='evening'?390:410;
 let a=D(grad(id+'a',c[0],c[1]))+bar(-50,-50,660,470,0,url(id+'a'));
 if(night)a+=repeat(21,i=>sparkle(40+i*121%470,41+i*79%108,i%5===0?.62:.27,'#fff4c8'));
 if(s.palette!=='rain')a+=oval(x,108,47,47,c[2],.16)+oval(x,108,35,35,c[2],.3)+(night?F(path('M-6-24A25 25 0 1 0 25 8Q-7 17-6-24','#fff6cb'),x,108):oval(x,108,25,25,c[2]));
 const fog=night?'#6e829e':'#fff4d4';
 return a+cloud(90,113,.92,fog)+cloud(163,72,.74,fog)+cloud(334,123,.66,fog)+cloud(405,128,1.25,fog)+(!night?line('M159 111q6-5 11 0 6-7 12-5m9-10q4-3 8 0 3-5 9-3','#526e61',2.1):'');
}
function hillside(s){
 const c=colors[s.palette];
 let z=path('M-20 176Q49 105 115 156Q174 96 237 156Q305 100 388 169Q497 107 590 162V255H-20Z',c[3])+
 path('M-9 180Q92 141 179 170Q297 139 358 173Q468 139 587 149V250H-9Z',c[4]);
 for(const [x,y,w] of [[137,164,.85],[163,168,.55],[426,160,.72],[444,161,.9]])z+=F(bar(-13,0,27,24,2,c[6])+path('M-19 3L0-16 18 3Z',c[8])+bar(-4,5,8,9,1,'#ffd36d'),x,y,w);
 z+=path('M-8 187Q4 171 46 173T113 181Q136 164 168 184Q193 169 236 193Q272 169 325 192Q362 168 384 177Q416 166 440 181Q476 150 505 176Q559 134 569 198V267H-8Z',c[5]);
 return z+repeat(50,i=>oval(18+(i*79)%529,181+(i*23)%28,1+i%3,1,i%5===0?'#ffdc7b':c[3],.52));
}
function foliage(x,y,k,angle,c='#67965d'){
 let a=line('M0 0Q5-30-5-62','#49684a',2.8);
 for(let i=0;i<6;i++){
  const right=i%2===0;
  a+=F(path('M0 0Q-7-20 20-23Q22-4 0 0Z',i%3?c:'#a6bd65')+line('M1-1L14-16','#dbe3a3',1.15,.84),1-i*.57,-i*8,.82-i*.045,right?19:-90);
 }
 return F(a,x,y,k,angle);
}
function frameArt(s,id){
 const c=colors[s.palette],night=s.period==='night'||s.palette==='rain',wood=night?'#9a745b':'#be8054',edge=night?'#594048':'#936042',beam=night?'#e1a66f':'#ffe4a9';
 let a=D(grad(id+'o',beam,wood),grad(id+'l','#fdc271','#c27045'),grad(id+'bulb','#fff69b','#ffdb7c00',null,true));
 a+=path('M-30 0H585V248H498V72Q282-18 61 72V240H-30Z',c[7]);
 a+=path('M50 217V67Q277-26 510 67V218H495V78Q277-6 65 78V217Z',edge)+line('M54 208V65Q278-22 505 66V210',beam,6);
 for(const x of [43,196,363,509]){
  a+=bar(x-8,41,16,181,3,wood)+bar(x-6,43,6,183,2,beam)+bar(x+5,57,3,165,0,edge);
 }
 a+=bar(40,144,476,10,2,wood)+bar(40,143,476,4,1,beam)+bar(38,209,487,21,6,url(id+'o'))+bar(40,206,484,6,3,beam);
 a+=path('M-8 9H589V31Q461 35 339 46T-8 29Z',edge);
 for(const side of [false,true]){
  const drape=path('M5 10H127Q117 88 64 139L96 220H23Z','#543c29','none',1,.18)+path('M3 12H115Q99 98 49 138Q69 166 87 221L0 229Z',night?'#536965':'#649679',edge,1.7)+path('M30 18Q25 109 40 134Q84 81 92 20H76Q71 77 45 106Q61 49 55 18Z',night?'#7d8871':'#a6c892')+path('M12 12Q8 83 35 144L15 223H-2V11Z',night?'#394d52':'#47775f')+line('M27 147Q55 149 66 142',beam,8)+line('M49 162Q54 175 63 207',beam,4,.48);
  a+=side?G(drape,'transform="translate(560 0) scale(-1 1)"'):drape;
 }
 a+=line('M72 34Q177 100 278 45Q390 104 490 32',edge,1.7);
 for(const [x,y] of [[110,55],[151,68],[193,71],[235,62],[318,61],[357,71],[399,72],[449,56]]){
  a+=line('M'+x+' '+(y-3)+'v11',edge,2)+oval(x+3,y+13,18,18,url(id+'bulb'),night?.76:.21)+oval(x,y+10,4.6,5.6,night?'#ffde85':'#fff9d3')+oval(x-1,y+9,1.6,1.8,'#fffdeb');
 }
 a+=bar(0,223,560,76,1,edge)+path('M94 59L183 40 96 197 60 198Z','#fff6d2','none',1,night?.035:.19)+path('M241 44L266 43 174 205 148 205Z','#fff9e8','none',1,night?.025:.14);
 a+=foliage(84,202,.97,-32)+foliage(86,208,.9,19,'#8cab5a')+foliage(76,207,.76,-4,'#7bb37d')+path('M61 193H110L103 222H69Z',url(id+'l'),edge,1.5)+bar(58,190,54,8,3,'#e79b63')+oval(82,201,6,2,'#ffd292',.5);
 return a;
}
/* 角色面部。眼、眉、唇分别锚定，眼睑动画不触碰眉毛和高光。 */
const poses={focus:[0,0,0],morning:[1,1,1],comfort:[2,2,2],celebrate:[3,3,3],night:[4,4,4],sleepy:[5,5,5],milestone:[6,6,6]};
function expression(s,mascot){
 const [i,j,k]=poses[s.mood]||poses.focus,ink=mascot?'#51392f':'#483335',blush=mascot?'#f29067':'#ec9082';
 const brow=['M-10 0Q-1-4 9 0','M-10 0Q1-6 10-2','M-11 2Q2 2 9-5','M-10 0Q0-9 10-2','M-10 0Q0-5 9 1','M-10 1Q0 4 9-2','M-10-1Q0-10 11 0'][j];
 const mouth=[line('M-7 0Q0 6 7 0',ink,2.8),line('M-10-2Q0 10 10-2',ink,3),line('M-7 2Q0-1 7 1',ink,2.7),path('M-13-4Q0-1 13-4Q11 12 0 12Q-10 12-13-4','#733e36',ink,2)+oval(0,7,7,3,'#ec8a72'),line('M-8-1Q-3 6 8 0',ink,2.8),oval(0,2,4.7,5.4,'#b96353'),path('M-14-5Q0-1 14-5Q8 19-6 10Q-13 6-14-5','#bc6352',ink,2)+line('M-10-2Q0 1 10-2','#fffbe4',3)][k];
 let base='',eyes='';
 for(const sign of [-1,1]){
  const x=(mascot?34:29)*sign;
  base+=oval(x*1.34,12,mascot?13:11,mascot?6:4,blush,.56)
   +F(line(brow,ink,mascot?2.8:2.2),x,mascot?-19:-16,mascot?.75:.93,(i===2?12:2)*sign);
  const iris=mascot?'#4c3c31':s.persona==='lin'?'#395747':'#683e3a';
  let part;
  if(i===1||i===5)part=line(i===1?'M-9 2Q-1-10 9 2':'M-10 0Q0 7 10 0',ink,i===1?3.5:3);
  else{
   const h=[9,6,7.8,10.1,6,3,10.2][i],a=mascot?7:6.8;
   part=(!mascot?oval(0,0,11,h-1.1,'#fff7e4')+line('M-11-1Q-5-10 10-5',ink,2.3):'')+oval(0,0,a,h,ink)+oval(.3,1,a-1,h-1,iris)+oval(0,2,a-2,Math.min(4,h*.52),'#a67048',.6)+oval(-1.8,-3,2.2,2.6,'#fffdea')+oval(3,2,1,1,'#fffdea',.8);
   if(i===6||i===3)part+=sparkle(5,-5,.53,'#ffeb96');
  }
  eyes+=F(part,x,0);
 }
 return base+G(eyes,'class="eye-pair"')+F(mouth,0,mascot?13:20,mascot?1:.84);
}
function sprout(s,id){
 const outline='#986044',bud=url(id+'bud'),green=url(id+'g'),happy=['celebrate','milestone'].includes(s.mood);
 let a=D(grad(id+'bud','#fffef4','#d88a48','#ffedb0',true),grad(id+'g','#e0eb81','#256443','#8bb64b',true),grad(id+'bib','#87c47b','#2f7356'));
 a+=path('M-6-51 Q6-72 0-100L4-103 Q12-77 3-50Z','#639b4a','#476836',2);
 a+=path('M3-82Q-39-65-55-106Q-17-118 3-82Z',green,'#4e823f',2.5)+path('M3-83Q5-124 55-122Q55-82 3-83Z',green,'#4e823f',2.5)+line('M-42-102Q-19-101 0-82M7-86Q29-109 45-113','#eef5ad',2.8)+line('M21-97L22-108M-22-97L-29-92','#eef5ad',1.8);
 if(s.stage>=3||happy)a+=F(repeat(5,i=>F(oval(0,-6,4.8,6.4,'#fff9df'),0,0,1,i*72))+oval(0,0,4.7,4.7,'#f6a844'),-47,-97,1.2);
 a+=seat(2,60,87,16)+path('M-36 21Q-49 54-27 71H25Q51 49 39 16Z',url(id+'bib'),'#3f734e',2)+path('M-13 65Q-12 45 0 39Q14 46 10 67','#f9e4ae');
 a+=path('M-74-5C-74-42-34-71-2-72C35-72 73-37 76-2C82 37 51 46 1 47C-48 47-81 35-74-5Z',bud,outline,2.7)+line('M-58-21Q-47-44-20-53','#fffdf0',6,.95)+line('M-60-14L-61-11','#fffdf0',4);
 a+=line('M58-37Q91 1 65 27','#f6b366',3.8,.6)+line('M-68 21Q-47 46 4 42','#ffd37a',2.4,.8)+F(expression(s,true),1,-3);
 a+=path('M-58 32Q-6 57 58 33Q47 57 7 53L-4 61L-16 52Q-45 54-58 32Z',url(id+'bib'),'#47774e',2)+path('M4 53L20 53L30 72L14 68Z','#558e58','#3e7548',1.5)+oval(4,53,5,5,'#f6b855');
 a+=oval(-51,63,19,13,'#c99362')+oval(-51,60,18,12,bud)+F(oval(0,2,18,13,'#a57752')+oval(0,0,17,12,bud),happy?71:48,happy?28:60,1,happy?-48:-12);
 if(!s.rest&&!happy)a+=F(path('M-3-40H4L3 12L0 18L-3 11Z','#e68448','#834f38',1.3)+bar(-3,-33,7,5,1,'#f5c761'),43,65,1,27);
 if(happy)a+=sparkle(-90,-41,1.4,'#ffcc50')+sparkle(91,-48,1.55,'#ffef80')+sparkle(103,-28,.77,'#fff9e8');
 return F(a,276,168,1.02);
}
function person(s,id){
 const isSu=s.persona==='su',ink=isSu?'#573837':'#393a36',h=isSu?'#74473e':'#2f453f',shine=isSu?'#a16150':'#58675a',skin=url(id+'skin'),coat=url(id+'coat'),edge=isSu?'#a24f38':'#305850';
 let a=D(grad(id+'skin','#fff0d7','#e6a06e','#ffd6ad',true),grad(id+'coat',isSu?'#ffd5ac':'#acd7b4',isSu?'#da7859':'#448476',isSu?'#fb9d72':'#7bbb95'),grad(id+'hair',shine,ink,h,true));
 if(isSu)a+=path('M-62-2Q-92-75-32-107Q64-134 77-40Q83 36 108 47Q89 64 58 48Q-7 73-84 47Q-65 28-62-2Z',h,ink,2.5)+F(oval(0,0,19,35,h),-77,-34,1,13);
 a+=path('M-106 82Q-108 30-53 18L-19 10H19L60 21Q104 32 106 82Z',coat,edge,2.4)+path('M-19-1H18L19 30Q0 48-18 29Z',skin,'#b87861',1.3)+path('M-25 9Q-23 21 1 30Q18 22 23 8L43 20 21 51 1 35-23 50-47 18Z','#fff3d8',edge,1.7)+line('M-41 24L1 62L39 24',edge,3.4);
 a+=oval(-59,-28,12,15,skin)+oval(60,-28,12,15,skin)+path('M-61-41C-69-93-18-104 11-95Q66-90 62-43L57-17Q46 13 4 21Q-52 13-57-15Z',skin,ink,2.4);
 a+=path(isSu?'M-64-13Q-83-61-59-93Q-28-124 14-108Q75-104 68-42L61-17L48-63Q32-66 22-82Q19-64 3-58Q5-70 1-80Q-11-59-32-55L-29-69Q-42-49-50-52L-57-17Z':'M-60-19Q-68-25-69-51L-76-46L-69-76L-82-75L-55-95L-62-101L-33-102Q-21-120 16-109L42-113L38-107Q69-101 75-69L69-71L72-48L65-53L59-22L50-60L30-76L38-55Q20-56 7-78Q1-62-32-53L-28-69Q-41-56-52-54Z',url(id+'hair'),ink,2.1)+line('M-53-80Q-18-106 17-97M-8-89Q-24-89-36-79M24-96Q50-90 58-72',shine,4,.92);
 if(isSu)a+=F(path('M-5 0Q-16-19-23-8Q-29 13-5 8M3 1Q12-18 19-9Q25 12 3 8','#f6a348',ink,1.8)+oval(0,3,6,7,'#ffda77'),-62,-53,.81,-16)+line('M40-70L54-76M41-65L55-71','#f5d678',3);
 a+=F(expression(s,false),0,-32,1)+line('M0-25L-2-20L1-19','#cd8459',1.4);
 a+=path('M-96 59Q-68 38-54 47L-24 59L-32 81H-96Z',coat,edge,1.8)+path('M-35 63Q-23 55-9 64L-3 73H-35Z',skin,ink,1.6);
 if(['celebrate','milestone'].includes(s.mood))a+=path('M52 60Q87 51 80 29L103 24Q125 52 91 75Z',coat,edge,1.7)+path('M79 34Q64 12 74 10L81 17L75-6Q74-14 82-13L91 9L96-10Q104-16 105-8L102 10Q115 6 104 27Z',skin,ink,2)+sparkle(116,-12,1.5,'#ffea98');
 else if(s.rest||s.mood==='night')a+=path('M40 76L60-6L72 0Q100 32 88 76Z',coat,edge,2)+path('M59 4Q40-1 48-20L53-27L58-15L65-32Q74-33 72-19L71 5Z',skin,ink,1.5);
 else a+=path('M102 61Q75 42 53 52L31 63L39 80H100Z',coat,edge,2)+path('M40 60Q31 55 16 63L11 72H40Z',skin,ink,1.7)+F(path('M-3-29H3L3 14L0 20L-3 14Z','#ecb857',ink,1.7),23,62,1,24);
 return F(a,276,165);
}
function portrait(s,id){
 return G(G(s.persona==='sprout'?sprout(s,id):person(s,id),'class="figure"'),'class="portrait"');
}
function writingDesk(s,id){
 const c=colors[s.palette],night=s.palette==='rain'||s.period==='night',q=night?'#6a4441':'#875136',light=night?'#f4ce8a':'#fff1ca';
 let a=D(grad(id+'plank',c[7],c[9]),grad(id+'edge',c[8],q),grad(id+'page','#fff8e7',s.rest?'#cb9e71':'#f2d597'),grad(id+'tea','#fff4ad','#a63c28','#ef8743',true),grad(id+'paper','#fffef1','#ceb389','#fff6d9'));
 a+=G(path('M-29 232L591 232 608 316H-36Z',url(id+'plank'),q,2)+bar(-40,302,655,85,4,url(id+'edge'))+bar(-40,301,655,8,2,c[7])+bar(-40,300,655,3,1,c[6])+bar(-40,313,655,5,2,'#5a302c',.22),'class="outer-plank"');
 a+=repeat(17,i=>line('M'+(38*i-39)+' '+(245+i*43%50)+'q31-2 55 0',q,1.2,.2));
 a+=path('M34 241L139 244L170 265L74 277L34 264Z','#663419','none',1,.19)+seat(91,260,75,15);
 for(const [x,y,c1,c2] of [[35,228,'#467563','#a6c59e'],[42,211,'#b35c42','#e19965'],[31,195,'#5f7894','#aab5c1']]){
  a+=F(path('M0 7L67 0L105 10L34 21Z',c2,q,1.5)+path('M0 7L34 21L105 10V24L35 36L0 23Z',c1,q,1.5)+path('M4 11L30 21V31L4 21Z',light)+line('M42 23L93 15',light,1.6,.8),x,y);
 }
 a+=path('M154 257L402 255L439 280L290 299L184 288Z','#593422','none',1,.2)+seat(279,274,147,14);
 if(s.rest)a+=path('M157 241L371 226L391 257L168 276Z','#406353',q,2)+path('M159 240L370 220L388 248L166 267Z',light,q,2)+path('M151 234L370 211L389 242L164 261Z','#7caa7d',q,2)+line('M184 237L352 220',light,2)+F(sparkle(0,0,1,'#ffe5a1'),272,235);
 else a+=path('M148 251L211 231Q249 227 278 245Q317 226 352 232L406 253L391 276Q327 265 278 283Q220 266 162 276Z','#426357',q,2)+path('M148 246L210 225Q249 219 278 238Q311 220 350 224L406 248L390 268Q322 260 278 275Q231 258 162 269Z',url(id+'page'),q,1.9)+line('M278 239Q274 256 278 273M170 257Q222 237 265 252M179 260Q229 243 264 256M296 251Q338 237 380 254M297 257Q337 244 371 258','#ac855e',1.75,.81)+path('M316 263L332 263L331 283L324 278L317 284Z','#c76444')
  +line('M150 247L210 225Q245 219 274 237M281 238Q311 220 350 224L403 247','#fffce3',2.6)
  +line('M163 272Q225 262 276 278M282 278Q329 266 387 271','#dfb77e',1.9)
  +G(path('M278 238Q311 220 350 224L406 248L390 268Q322 260 278 275Z',url(id+'paper'),q,1.5)+line('M296 251Q338 237 380 254M297 257Q337 244 371 258','#ac855e',1.75,.81),'class="paper-wing"');
 a+=seat(463,257,51,12)+line('M485 217C516 208 512 243 483 245','#9c5b38',13)+line('M485 217C516 208 512 243 483 245','#e99950',8)+path('M430 207H488L483 249Q461 265 436 247Z',url(id+'tea'),q,2.2)+oval(459,207,29,8,'#ffde99')+oval(459,208,24,5.4,'#944c30')+line('M436 216L439 230M440 235L440 237','#fff5b9',2.6,.9)+line('M442 208q5-3 14-2','#fcc684',2)+F(path('M0 4Q-12-6-5-9Q0-10 1-6Q7-14 10-7Q13-2 0 4Z','#ffe4ac'),458,235);
 a+=G(line('M456 194Q448 186 456 176Q464 167 456 155M470 196Q464 188 469 181','#fffad8',3.7,.88),'class="steam"');
 if(s.mood==='milestone')a+=F(bar(-163,-54,328,114,9,'#845240',.55)+bar(-166,-60,332,114,9,'#fff0cc')+line('M-148-36H145M-148 28H145','#d8ab6d',2)+sparkle(-131,-4,1.5,'#ef9257')+sparkle(128,-6,1.5,'#e99a56')+'<text x="0" y="7" text-anchor="middle" fill="#5a4935" font-family="serif" font-weight="700" font-size="29">给今天的你</text>',275,172,1,-3);
 return a;
}
function pot(index,occupied,id){
 const c=['#76b46d','#95c54d','#52ae8b','#d9914f','#75bbad'][index%5],edge='#6d432f';
 let x=D(grad(id+'p','#ffdfa1','#943e2c','#e37a45',true))+seat(42,63,37,7)+path('M17 36L22 57Q24 65 43 65Q64 65 65 57L70 36Z',url(id+'p'),edge,1.8)+path('M13 34Q14 48 42 49Q69 48 72 35V29L14 28Z',url(id+'p'),edge,1.5)+oval(43,28,30,9,'#ffdf96')+line('M16 29Q18 34 30 35','#fff7c4',2.3)+oval(43,28,25,6.5,'#714936')+oval(41,27,17,3.6,'#8f5a3b');
 x+=line('M23 41L28 42M28 53L30 58','#ffdfaa',3);
 if(occupied){
  x+=G(line('M43 30Q44 19 40 11','#28583e',4)+path('M42 19Q21 20 19 4Q36-3 42 19M44 18Q45 1 65 1Q63 19 44 18',c,'#275b39',1.8)+line('M25 7L39 17M48 13L59 5','#d7ef9a',1.9)+oval(28,7,3,1.7,'#e3f4ac',.9),'class="precious"');
  x+=path('M35 54L42 58L51 51','none','#fffadc',3.3);
 }else x+=oval(42,27,5,2.5,'#efbf68')+line('M37 55H47','#ffda9e',2);
 return xml(x,'0 -2 86 74','xMidYMax meet');
}
function monochrome(){
 return xml(bar(0,0,560,354,2,'#ebe9df')+oval(280,169,100,91,'#d9d9ce')+line('M285 193Q272 135 285 104M281 156L233 126M281 145L320 116','#494b45',6)+path('M281 149Q238 161 225 107Q267 98 281 149M282 141Q280 96 334 95Q329 144 282 141','#a4ab97','#555b4f',3)+path('M224 168H337L323 224Q280 239 237 224Z','#f9f8ee','#515348',4)+oval(261,193,5,5,'#55574d')+oval(301,193,5,5,'#55574d')+line('M274 205Q281 212 287 204','#53554a',3));
}
function weather(ctx,state,w,h,time){
 const t=time/1000;ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,w,h);ctx.setTransform(w/560,0,0,h/354,0,0);ctx.save();ctx.beginPath();ctx.rect(40,43,480,155);ctx.clip();
 if(state.weather==='rain'){
  ctx.lineWidth=1.5;ctx.strokeStyle='rgba(223,240,249,.64)';ctx.beginPath();
  for(let j=0;j<28;j++){let x=43+j*79%465,y=35+(j*61+t*(44+j%4*8))%178;ctx.moveTo(x,y);ctx.lineTo(x-4,y+13);}
  ctx.stroke();
 }else if(state.period==='night'){
  ctx.fillStyle='#ffeca7';
  for(let j=0;j<11;j++){ctx.globalAlpha=.25+.27*(1+Math.cos(j+t*1.2));ctx.beginPath();ctx.arc(60+j*73%433,55+j*29%110,j%2?1:1.9,0,Math.PI*2);ctx.fill()}
 }else{
  ctx.fillStyle='#fff9ce';
  for(let j=0;j<13;j++){let u=(j*.31+t*.068)%1;ctx.globalAlpha=.75*Math.sin(u*Math.PI);ctx.beginPath();ctx.arc(51+j*97%432+Math.sin(t*.6+j)*8,203-u*138,1.1+j%3*.42,0,Math.PI*2);ctx.fill()}
 }
 ctx.restore();
}
function mount(host,init={}){
 active.get(host)?.dispose();
 const doc=host.ownerDocument,win=doc.defaultView;
 const old=host.querySelector('.stage-fallback'),wasHidden=old?.hidden;
 const make=(cls,tag='div')=>{const n=doc.createElement(tag);n.className=cls;return n};
 const box=make('window-print'),theatre=make('theatre'),film=make('weather-vellum','canvas'),slots=make('garden-row');
 const motion=win.matchMedia('(prefers-reduced-motion: reduce)'),id='glass'+(++count)+'_';
 box.setAttribute('role','group');box.append(theatre);film.setAttribute('aria-hidden','true');
 const panes={};for(const key of ['sky','hills','oak','keeper','desk','garden']){
  const node=panes[key]=make('scene-'+key);node.dataset.plane=key;
  if(key==='oak')theatre.append(film);
  if(key!=='garden')node.setAttribute('aria-hidden','true');
  theatre.append(node);
 }
 panes.garden.append(slots);host.append(box);
 const ctx=film.getContext('2d',{alpha:true});let state,current={},actors=0,alive=true,view=true,frame=0,paints=0,previousTime=-99,fadeEnd,fadeRead,queuedFace,photo='',face='',slotSig='',pastWords=[],activePointer=null,pan=0,tip=0;
 const paintTimes=new Float64Array(30).fill(-Infinity);
 const visible=()=>alive&&view&&!doc.hidden&&state?.motion;
 function shift(x,y){
  pan=Math.min(10,Math.max(-10,x));tip=Math.max(-5,Math.min(5,y));
  theatre.style.setProperty('--azimuth',pan.toFixed(2)+'deg');theatre.style.setProperty('--elevation',tip.toFixed(2)+'deg');
 }
 function end(e){
  if(activePointer&&(!e||activePointer.pointerId===e.pointerId)){activePointer=null;box.dataset.drag='false';}
 }
 function down(e){
  if(!state.motion||!e.isPrimary||e.button!==0||e.target.closest('button'))return;
  activePointer={x:e.clientX,y:e.clientY,start:pan,v:tip,pointerId:e.pointerId};
  box.setPointerCapture(e.pointerId);box.dataset.drag='true';
 }
 function move(e){
  if(!activePointer||e.pointerId!==activePointer.pointerId)return;
  const p=activePointer,w=box.clientWidth||1;
  shift(p.start+32*(e.clientX-p.x)/w,p.v-14*(e.clientY-p.y)/w);
 }
 function steer(e){
  if(e.target!==box||!state.motion)return;
  if(e.key==='Home')shift(0,0);
  else if(e.key==='ArrowLeft'||e.key==='ArrowRight')shift(pan+(e.key==='ArrowLeft'?-3.5:3.5),tip);
  else return;
  e.preventDefault();
 }
 function scaleFilm(){
  if(!alive||!ctx)return;
  const d=Math.min(win.devicePixelRatio||1,1.5),w=Math.max(1,Math.round(box.clientWidth*d)),h=Math.max(1,Math.round(box.clientHeight*d));
  if(w!==film.width)film.width=w;if(h!==film.height)film.height=h;
 }
 function tick(t){
  frame=0;if(!visible()||!ctx)return;
  if(t-previousTime>=1000/30-.15&&t-paintTimes[paints%30]>=1000){weather(ctx,state,film.width,film.height,t);previousTime=paintTimes[paints%30]=t;paints++}
  frame=win.requestAnimationFrame(tick);
 }
 function ready(){
  box.dataset.paused=visible()?'false':'true';
  if(!visible()){if(frame)win.cancelAnimationFrame(frame);frame=0;const waiting=queuedFace;queuedFace=null;fadeEnd?.();if(waiting&&alive&&state.mode==='A')changePerson(waiting);end();if(ctx){ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,film.width,film.height)}}
  else if(!frame&&ctx)frame=win.requestAnimationFrame(tick);
 }
 function changePerson(s){
  const pane=panes.keeper,active=visible(),previous=pane.querySelector('.portrait');
  // Keep at most a three-layer blend. A fourth target waits for the current blend, but the UI state is already updated.
  if(active&&fadeRead?.size===3){queuedFace=s;return}
  let outgoing=[];
  if(active&&previous?.animate){
   if(fadeRead)outgoing=fadeRead.release();
   else outgoing=[[previous,1]];
  }else{queuedFace=null;fadeEnd?.()}
  pane.innerHTML=xml(G(portrait(s,id+'f'+(++actors)),'style="isolation:isolate"'),'0 0 560 354','xMidYMax meet');
  const next=pane.querySelector('.portrait');
  if(!outgoing.length||!next?.animate)return;
  const opts={duration:150,easing:'linear',fill:'both'};
  for(let i=0;i<outgoing.length;i++){
   const [node,weight]=outgoing[i];
   next.before(node);node.setAttribute('class','departing');
   node.style.opacity=String(weight);node.style.mixBlendMode=i?'plus-lighter':'normal';
  }
  next.style.mixBlendMode='plus-lighter';
  const layers=[...outgoing, [next,0]];
  const motion=layers.map(([n,w])=>n.animate([{opacity:w},{opacity:n===next?1:0}],opts));
  const primary=motion.at(-1);
  function reset(){
   fadeEnd=fadeRead=null;
   for(const a of motion){a.onfinish=a.oncancel=null;a.cancel()}
  }
  function finish(advance){
   if(fadeEnd!==stop)return;
   reset();
   for(const [node]of outgoing)node.remove();
   next.style.removeProperty('mix-blend-mode');
   const waiting=queuedFace;queuedFace=null;
   if(advance&&waiting&&alive)changePerson(waiting);
  }
  function stop(){finish(false)}
  fadeEnd=stop;
  fadeRead={size:layers.length,release(){
   const snapshot=layers.map(([node])=>[node,Number(win.getComputedStyle(node).opacity)]);
   reset();
   // Ignore only exactly transparent layers, retaining visible contributions without normalizing or snapping.
   return snapshot.filter(([,opacity])=>opacity>0);
  }};
  primary.onfinish=()=>finish(true);
  for(const a of motion)a.oncancel=stop;
 }
 function renderSlots(){
  const words=Array.isArray(current.todayWords)?[...new Set(current.todayWords.filter(v=>typeof v==='string'&&v.length))]:[];
  const shown=words.slice(-5),amount=Math.min(5,Math.max(1,Number(current.goal)||5,shown.length));
  const sig=JSON.stringify([shown,amount,state.mode,current.restricted,state.rest]);
  if(sig===slotSig)return;
  const row=doc.createDocumentFragment();
  for(let j=0;j<amount;j++){
   const token=shown[j],usable=token&&!state.rest&&typeof current.openWord==='function';
   const n=make('pot',usable?'button':'span');
   if(usable){
    n.type='button';n.dataset.sproutWord=token;
    n.setAttribute('aria-label','回看 '+token);n.title='回看 '+token;
    n.addEventListener('click',()=>{if(!state.rest)current.openWord(token)});
   }else n.setAttribute('aria-hidden','true');
   if(token&&slotSig&&state.motion&&!pastWords.includes(token))n.dataset.fresh='true';
   n.innerHTML=pot(j,!!token,id+'p'+j);row.append(n);
  }
  slots.replaceChildren(row);slotSig=sig;pastWords=words;
 }
 function set(next={}){
  if(!alive)return;
  current={...current,...next};state=normalize(current,motion.matches);
  const s=state,who=[s.persona,s.mood,s.stage,s.rest].join('|');
  // Hold the exact outgoing transforms before changing data-mood, which restarts CSS face gestures.
  if(fadeRead?.size===2&&s.motion&&s.mode==='A'&&face!==who&&photo===s.palette+'|'+s.mode){
   for(const fig of panes.keeper.querySelectorAll('.figure')){
    const pose=win.getComputedStyle(fig).transform;
    fig.style.animation='none';fig.style.transform=pose;
   }
  }
  Object.assign(box.dataset,{mode:s.mode,rep:s.mode,person:s.persona,mood:s.mood,time:s.period,weather:s.weather,motion:s.motion?'on':'off'});
  box.tabIndex=s.motion?0:-1;
  box.setAttribute('aria-label',names[s.persona]+'的温室'+(s.motion?'，左右拖动或按方向键改变视角，Home 复位':'')+(s.rest?'，合上了书':'，翻卡自评后，点发芽的花盆回看单词'));
  if(!s.motion){end();shift(0,0)}
  const room=s.palette+'|'+s.mode;
  if(room!==photo){
   queuedFace=null;fadeEnd?.();face='';
   const simple=s.mode==='D';
   panes.sky.innerHTML=simple?monochrome():xml(horizon(s,id));
   panes.hills.innerHTML=simple?'':xml(hillside(s));panes.oak.innerHTML=simple?'':xml(frameArt(s,id));
   if(simple){panes.keeper.replaceChildren();panes.desk.replaceChildren()}
   photo=room;
  }
  if(s.mode==='A'&&who!==face){changePerson(s);panes.desk.innerHTML=xml(writingDesk(s,id));face=who}
  renderSlots();ready();
 }
 const io=win.IntersectionObserver&&new win.IntersectionObserver(rows=>{view=!!rows.at(-1)?.isIntersecting;ready()});
 const resize=win.ResizeObserver&&new win.ResizeObserver(scaleFilm),changed=()=>set();
 const binds=[[box,'pointerdown',down],[box,'pointermove',move],[box,'pointerup',end],[box,'lostpointercapture',end],[box,'pointercancel',end],[box,'keydown',steer],[doc,'visibilitychange',ready],[motion,'change',changed],[win,'resize',scaleFilm]];
 const api={set,getState:()=>({...state,paintedFrames:paints,weatherPainting:!!frame,angle:pan,active:!!visible()}),dispose(){
  if(!alive)return;
  alive=false;ready();io?.disconnect();resize?.disconnect();
  binds.forEach(([el,k,fn])=>el.removeEventListener?.(k,fn));
  film.width=film.height=1;box.remove();if(old)old.hidden=wasHidden;active.delete(host);
 }};
 try{
  if(old)old.hidden=true;
  set(init);scaleFilm();io?.observe(box);resize?.observe(box);
  binds.forEach(([el,k,fn])=>el.addEventListener?.(k,fn));
  active.set(host,api);return api;
 }catch(e){api.dispose();throw e}
}
globalThis.XiaoyaVisual=Object.freeze({version:'6.3-conservatory',mount,clockPeriod,preset:key=>Object.hasOwn(byId,key)?{...byId[key]}:null,moods:Object.keys(poses),stillBadge:monochrome});
})();
