(function(root){
  'use strict';
  const W=[0.212,1.2931,2.3065,8.2956,6.4133,0.8334,3.0194,0.001,1.8722,0.1666,0.796,1.4835,0.0614,0.2629,1.6483,0.6014,1.8729,0.5425,0.0912,0.0658,0.1542];
  const DAY=86400000, clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
  const F=Math.pow(.9,-1/W[20])-1, startD=g=>W[4]-Math.exp(W[5]*(g-1))+1;
  function retention(days,s){return Math.pow(1+F*Math.max(0,days)/Math.max(.001,s),-W[20]);}
  function interval(s,desired=.9){const n=s/F*(Math.pow(desired,-1/W[20])-1);const i=Math.floor(n);return clamp(n-i===.5?(i%2===0?i:i+1):Math.round(n),1,36500);}
  function review(prev,g,now=Date.now()){
    if(!Number.isInteger(g)||g<1||g>4)throw new RangeError('rating 1..4');
    let s,d,last=now;
    if(!prev?.s){s=W[g-1];d=clamp(startD(g),1,10);}
    else {
      const p=prev.s, q=prev.d, days=Math.floor(Math.max(0,now-prev.last)/DAY), r=retention(days,p);
      d=clamp(W[7]*startD(4)+(1-W[7])*(q-W[6]*(g-3)*(10-q)/9),1,10);
      if(days===0){const m=Math.exp(W[17]*(g-3+W[18]))*Math.pow(p,-W[19]);s=p*(g===1?m:Math.max(m,1));}
      else if(g===1)s=Math.min(W[11]*Math.pow(q,-W[12])*Math.expm1(W[13]*Math.log1p(p))*Math.exp(W[14]*(1-r)),p/Math.exp(W[17]*W[18]));
      else s=p*(1+Math.exp(W[8])*(11-q)*Math.pow(p,-W[9])*Math.expm1(W[10]*(1-r))*(g===2?W[15]:1)*(g===4?W[16]:1));
    }
    s=Math.max(.001,s);
    const phase=g===1?'again':'review';
    return {s,d,last,due:now+(phase==='again'?10*60000:interval(s)*DAY),phase,reps:(prev?.reps||0)+1,lapses:(prev?.lapses||0)+(prev&&g===1?1:0)};
  }
  function dateKey(t=Date.now()){const d=new Date(t);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
  function daysBetween(a,b){const u=x=>Date.parse(x+'T00:00:00Z')/DAY;return Math.round(u(b)-u(a));}
  function dayShift(k,n){return new Date(Date.parse(k+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);}
  function stateOf(store,t=Date.now()){
    const k=dateKey(t), past=Object.keys(store.days).filter(k=>store.days[k]==='study').sort(), last=past.at(-1);
    const gap=last?Math.max(0,daysBetween(last,k)-1):0, n=past.length, a=store.affection;
    const h=new Date(t).getHours()+new Date(t).getMinutes()/60;
    const T=h<6||h>=23?6:h<9?1:h<12?2:h<14.5?3:h<18.5?4:5;
    const S=!n?1:gap>=4?6:gap>0?5:n>=30?4:n>=7?3:2;
    const R=n>=60&&a>=1500?5:n>=30&&a>=700?4:n>=14&&a>=300?3:n>=4&&a>=100?2:1;
    const distance=store.exam?daysBetween(k,store.exam):Infinity;
    return {T,E:store.emotion,S,R,P:distance<=0?4:distance<=14?3:distance<=60?2:1,M:n?store.topic:0,gap,count:n,mood:50+(store.temperature-50)*Math.pow(.5,Math.max(0,t-store.moodAt)/(18*3600000))};
  }
  function streak(days,key=dateKey()){let s=0;let k=days[key]?key:dayShift(key,-1);for(let i=0;i<3700;i++,k=dayShift(k,-1)){if(days[k]==='study')s++;else if(days[k]!=='rest')break;}return s;}
  const DEFAULT=()=>({version:1,exam:'',level:4,nickname:'',persona:'小芽',rest:false,target:5,affection:0,emotion:2,topic:0,temperature:50,moodAt:Date.now(),days:{},cards:{},work:{},history:[],bags:{},cooldown:{},followups:[],events:[]});
  function normalize(s){return s.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{S}\s]+/gu,'').replace(/段签/g,'断签').replace(/玛了/g,'麻了').replace(/六机/g,'六级').replace(/四机/g,'四级');}
  function fnv(s){let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0;}
  function pop32(v){v=v-((v>>>1)&0x55555555);v=(v&0x33333333)+((v>>>2)&0x33333333);return Math.imul((v+(v>>>4))&0x0f0f0f0f,0x01010101)>>>24;}
  function distance(a,b){
    const m=Array.from({length:a.length+1},(_,i)=>new Uint16Array(b.length+1).fill(i,0,1));
    for(let j=0;j<=b.length;j++)m[0][j]=j;
    for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++){
      m[i][j]=Math.min(m[i-1][j]+1,m[i][j-1]+1,m[i-1][j-1]+(a[i-1]!==b[j-1]));
      if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])m[i][j]=Math.min(m[i][j],m[i-2][j-2]+1);
    }
    return m[a.length][b.length];
  }
  const severity=/(想死|不想活|活不下去|结束(自己|生命)|了结自己|自杀|自残|伤害自己|轻生|割腕|跳楼)/u;
  function safety(input){if(!severity.test(input))return false;return !/^(?:新闻|词义|英语翻译|我没有|我并不).{0,12}(?:自杀|自残|轻生)$/.test(input);}
  const normalizedGrams=s=>new Set([...s].slice(1).map((c,i)=>s[i]+c));
  function sim(a,b){
    if(a===b)return 1;if(Math.min(a.length,b.length)<3)return 0;
    if(a.includes(b)||b.includes(a))return .72+.25*Math.min(a.length,b.length)/Math.max(a.length,b.length);
    const x=normalizedGrams(a),y=normalizedGrams(b);let same=0;for(const g of x)if(y.has(g))same++;
    return 2*same/(x.size+y.size);
  }
  function rank(input,scenes){
    const n=normalize(input.trim().slice(0,300));if(!n)return [];
    return scenes.map(r=>({r,score:Math.max(...r.anchors.map(a=>sim(n,a)))})).sort((a,b)=>b.score-a.score);
  }
  function dispatch(input,scenes,bb,now=Date.now(),rng=Math.random){
    if(safety(input.trim()))return {id:'safety',priority:1000,safe:true,mood:'quiet',bubbles:['听起来你现在可能很难受。先暂停手账；如果你可能马上伤害自己，尽快联系当地紧急服务，或让身边可信的人过来陪你。','我是离线程序，不能提供急救。中国大陆可以拨打 12356 寻求心理援助；你也可以找学校心理中心。'],links:[['拨打 12356','tel:12356']]};
    const ranked=rank(input,scenes),match=ranked[0];
    const r=match?.score>=.36?match.r:null, id=r?.id||'fallback', st=stateOf(bb,now);
    const contextHints=st.T===6?['现在很晚，今天的清单可以先放下。','该合上的时候，就把这一页留到明天。']:['先给自己几秒钟，把肩膀放松。','从一件小得不会吓到自己的事开始。'];
    const tails=['如果你现在更想休息，今天也可以到这里。','这一页留着，你想打开时再来。','你可以先试十秒，合适再继续。','不用赶，我们只做眼前这一小步。'];
    const a=r?.empathy||'我没太摸准你刚说的重点。', b=r?.action||'你想聊刚发生的事，还是把今天的任务拆小一点？';
    const subsets=[['',0],...tails.map((_,i)=>['tail',i]),...contextHints.map((_,i)=>['context',i])];
    const opts=subsets.map(([kind,i])=>kind==='tail'?[a,b,tails[i]]:kind==='context'?[a,contextHints[i],b]:[a,b]);
    const history=bb.history, recent=new Set(history);
    let order=bb.bags[id]; if(!Array.isArray(order)||!order.length){
      order=opts.map((_,i)=>i);for(let i=order.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
    }
    let picked;while(order.length){const i=order.pop(),x=opts[i];if(x&&!recent.has(fnv(x.join('||')))){picked=x;break;}}
    if(!picked)picked=opts[Math.floor(rng()*opts.length)];
    bb.bags[id]=order;history.push(fnv(picked.join('||')));bb.history=history.slice(-64);
    if(r){const group=Number(r.id[1]);const topic=group===4?4:group===3?(['S3.1','S3.2'].includes(id)?1:['S3.3','S3.4','S3.5'].includes(id)?2:3):0;
      bb.emotion=group===7?1:[3,4,5].includes(group)?6:group===6?4:2;
      bb.temperature=clamp(st.mood+(group===7?9:[3,4,5,6].includes(group)?-7:0),0,100);bb.moodAt=now;
      if(topic)bb.topic=topic;
      if(!bb.cooldown[id]||now-bb.cooldown[id]>=12*3600000){bb.cooldown[id]=now;if(['S3.3','S4.1','S5.2','S6.3'].includes(id))bb.followups.push({id,due:now+DAY});}
      bb.followups=bb.followups.filter(f=>now-f.due<7*DAY).slice(-20);
    }
    return {id,priority:r?70:10,mood:r?.id.startsWith('S7')?'happy':r?.id.startsWith('S6')?'quiet':'calm',bubbles:picked};
  }
  function grammar(s){const issues=[];
    if(/\bthere\s+(?:have|has)\b/i.test(s))issues.push('表达「有」常用 there is / there are，而不是 there have。');
    if(/\balthough\b[\s\S]*?\bbut\b/i.test(s))issues.push('although 和 but 通常不要同时连接这一组分句。');
    if(/\bbecause\b[\s\S]*?\bso\b/i.test(s))issues.push('because 与 so 通常保留一个来连接这两部分。');
    if(/\bopen\s+(?:the\s+)?light\b/i.test(s))issues.push('开灯用 turn on the light。');
    if(/\bdiscuss\s+about\b/i.test(s))issues.push('discuss 后通常直接接讨论对象，不加 about。');
    if(/\b(?:more better|more easier|most fastest)\b/i.test(s))issues.push('比较级或最高级不要重复叠加。');
    return issues;
  }
  function sentence(input,word){const s=input.trim(),terms=s.toLowerCase().match(/[a-z]+/g)||[],w=word.toLowerCase();
    const hit=terms.some(t=>[w,w+'s',w+'es',w+'ed',w+'ing',w.replace(/e$/,'')+'ing',w.replace(/e$/,'')+'ed',w.replace(/y$/,'ies')].includes(t));
    const near=!hit&&w.length>=5?terms.find(t=>distance(t,w)===1):null;
    return {hit,near,issues:grammar(s),lengthOK:terms.length>=4};
  }
  const encoder=()=>new TextEncoder();
  const dec=()=>new TextDecoder('utf-8',{fatal:true});
  const b64=b=>btoa(Array.from(b,x=>String.fromCharCode(x)).join(''));
  const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const KDF='PBKDF2-SHA-256/310000', BACKUP='xiaoya-journal-v1';
  async function key(password,salt){if(password.length<8)throw Error('密码至少 8 个字符');
    const m=await crypto.subtle.importKey('raw',encoder().encode(password),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},m,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  async function protect(state,password){const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
    const c=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder().encode(BACKUP)},await key(password,salt),encoder().encode(JSON.stringify(state)));
    return JSON.stringify({type:BACKUP,kdf:KDF,salt:b64(salt),iv:b64(iv),cipher:b64(new Uint8Array(c))});
  }
  function restore(o){if(!o||o.version!==1||typeof o.days!=='object'||!o.days||typeof o.cards!=='object'||!o.cards)throw Error('备份结构不正确');
    const s=DEFAULT(),bounded=(x,a,b,def)=>Number.isFinite(x)?clamp(x,a,b):def, short=(s,n)=>typeof s==='string'?s.slice(0,n):'';
    s.exam=validDate(o.exam)?o.exam:'';s.level=o.level===6?6:4;s.nickname=short(o.nickname,24);
    s.persona=['林屿','苏晚','小芽'].includes(o.persona)?o.persona:'小芽';s.target=Math.round(bounded(o.target,1,20,5));s.rest=o.rest===true;
    s.affection=Math.round(bounded(o.affection,0,10000000,0));s.emotion=Math.round(bounded(o.emotion,1,7,2));s.topic=Math.round(bounded(o.topic,0,4,0));s.temperature=bounded(o.temperature,0,100,50);s.moodAt=bounded(o.moodAt,0,Date.now(),Date.now());
    for(const [k,v] of Object.entries(o.days).slice(-3700))if(validDate(k)&&['study','rest','visit'].includes(v))s.days[k]=v;
    for(const [k,v] of Object.entries(o.cards).slice(0,15000))if(/^[a-z][a-z-]{1,40}$/.test(k)&&v&&[v.s,v.d,v.last,v.due,v.reps,v.lapses].every(Number.isFinite)&&v.s>=.001&&v.d>=1&&v.d<=10&&v.reps>=1&&v.lapses>=0&&v.due>=v.last&&['review','again'].includes(v.phase))s.cards[k]={s:v.s,d:v.d,last:v.last,due:v.due,reps:v.reps,lapses:v.lapses,phase:v.phase};
    for(const [k,v] of Object.entries(o.work||{}).slice(-370))if(validDate(k)&&v&&Array.isArray(v.rated)){s.work[k]={rated:[...new Set(v.rated.filter(x=>typeof x==='string'&&/^[a-z][a-z-]{1,40}$/.test(x)))].slice(0,200),sentences:bounded(v.sentences,0,200,0)};}
    s.history=(Array.isArray(o.history)?o.history:[]).filter(x=>Number.isInteger(x)&&x>=0&&x<=2**32-1).slice(-64);
    for(const [k,v] of Object.entries(o.bags||{}))if(/^(?:S[1-9]\.\d{1,2}|fallback)$/.test(k)&&Array.isArray(v))s.bags[k]=v.filter(x=>Number.isInteger(x)&&x>=0&&x<7).slice(0,7);
    for(const [k,v] of Object.entries(o.cooldown||{}))if(/^S[1-9]\.\d{1,2}$/.test(k)&&Number.isFinite(v)&&v<=Date.now())s.cooldown[k]=v;
    s.followups=(Array.isArray(o.followups)?o.followups:[]).filter(v=>v&&/^S[1-9]\.\d{1,2}$/.test(v.id)&&Number.isFinite(v.due)).slice(-20).map(({id,due})=>({id,due}));
    return s;
  }
  function validDate(x){return typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&dayShift(x,0)===x;}
  async function unprotect(str,password){
    if(str.length>2_800_000)throw Error('备份体积异常');
    const o=JSON.parse(str);
    if(o.type!==BACKUP||o.kdf!==KDF||typeof o.salt!=='string'||typeof o.iv!=='string'||typeof o.cipher!=='string')throw Error('不是小芽手账加密备份');
    const salt=bytes(o.salt),iv=bytes(o.iv);if(salt.length!==16||iv.length!==12)throw Error('备份参数不正确');
    const payload=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:encoder().encode(BACKUP)},await key(password,salt),bytes(o.cipher)).catch(()=>{throw Error('密码不正确，或备份已损坏');});
    return restore(JSON.parse(dec().decode(payload)));
  }
  root.Xiaoya={W,DAY,DEFAULT,retention,interval,review,dateKey,dayShift,daysBetween,stateOf,streak,fnv,pop32,distance,normalize,rank,safety,dispatch,grammar,sentence,restore,protect,unprotect,validDate};
})(globalThis);
