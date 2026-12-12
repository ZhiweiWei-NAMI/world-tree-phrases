/* 小芽手账｜恢复版核心。前置 engine-00-early.js、engine-10-fsrs.js。
 * 不要求联网，不将聊天原话、备选、未确认成绩或造句内容写进进度。
 */
(function(g){
'use strict';
const publicApi=g.Xiaoya,F=g.XiaoyaRecoveryFSRS;
if(!publicApi||!F)throw new Error('小芽手账的恢复组件没有按顺序载入。');
const early={...publicApi};
const own=(x,k)=>x!=null&&Object.hasOwn(x,k), obj=x=>x!=null&&typeof x==='object'&&!Array.isArray(x);
const validDate=early.validDate, dateKey=early.dateKey, DAY=F.DAY;
const KEY='xiaoya-journal-recovery-v1',BACKUP='xiaoya-journal-v1',KDF='PBKDF2-SHA-256/310000',LIMIT=1_900_000;
const minmax=(v,a,b,backup)=>Number.isFinite(v)?Math.max(a,Math.min(b,v)):backup;
const int=(v,a,b,backup)=>Math.floor(minmax(v,a,b,backup));
const word=v=>typeof v==='string'&&/^[a-z][a-z'-]{0,39}$/.test(v);
const allowedKind=new Map([['visit',1],['rest',2],['study',3]]);
const dict=()=>Object.create(null);
function initial(){
 return {...early.DEFAULT(),memory:true,visualMode:'auto',days:dict(),cards:dict(),work:dict(),turn:0,rules:dict(),sceneTrail:dict(),skeletons:dict(),slots:dict(),active:null};
}
function restore(raw){
 if(obj(raw)&&raw.version===2)raw=expand(raw);
 if(!obj(raw)||raw.version!==1||!obj(raw.days)||!obj(raw.cards))throw Error('存档格式不受此恢复版支持。请保留原文件或导入已加密的逻辑备份。');
 const s=initial(),now=Date.now();
 s.exam=validDate(raw.exam)?raw.exam:'';s.level=raw.level===6?6:4;s.target=int(raw.target,1,20,5);
 s.persona=['小芽','林屿','苏晚'].includes(raw.persona)?raw.persona:'小芽';
 if(typeof raw.nickname==='string'&&/^[\p{L}\p{N}][\p{L}\p{M}\p{N}·’' -]{0,15}$/u.test(raw.nickname)&&safetyLevel(raw.nickname)==='none'&&!/(?:[四六]级|成绩|分数|查分|自伤|念头|想死|不想活)/.test(raw.nickname))s.nickname=raw.nickname;
 s.rest=raw.rest===true;s.memory=raw.memory!==false;s.visualMode=raw.visualMode==='mono'?'mono':'auto';
 s.affection=int(raw.affection,0,1e7,0);
 // Only civil days, actually rated cards, and the player's settings may be restored. Earlier conversation memory does not migrate.
 for(const k of Object.keys(raw.days).sort().slice(-3700))if(validDate(k)&&allowedKind.has(raw.days[k]))s.days[k]=raw.days[k];
 const all=Object.keys(raw.cards);if(all.length>16000)throw Error('词卡数量超出本机存档上限，旧记录已保留。');
 for(const k of all){
  if(!word(k))continue;const v=raw.cards[k];if(!obj(v)||!Number.isFinite(v.s)||v.s<.001||!Number.isFinite(v.d)||v.d<1||v.d>10||!Number.isSafeInteger(v.last)||!Number.isSafeInteger(v.due)||v.due<v.last||!Number.isInteger(v.reps)||v.reps<1||!Number.isInteger(v.lapses)||v.lapses<0||v.lapses>v.reps)continue;
  const state=F.inferCardState(v),step=state==='review'?null:int(v.step,0,255,0);
  s.cards[k]={s:v.s,d:v.d,r:minmax(v.r,0,1,0),last:v.last,due:v.due,state,step,phase:state==='review'?'review':'again',reps:v.reps,lapses:v.lapses};
 }
 if(obj(raw.work))for(const k of Object.keys(raw.work).sort().slice(-3700)){
  if(!validDate(k)||s.days[k]!=='study')continue;const v=raw.work[k];if(!obj(v))continue;
  s.work[k]={rated:[...new Set((Array.isArray(v.rated)?v.rated:[]).filter(w=>word(w)&&own(s.cards,w)))].slice(0,240),sentences:int(v.sentences,0,240,0)};
 }
 s.moodAt=now;
 return s;
}
// Only oversized logical V1 records need a V2 envelope. The old reader rejects
// this version rather than treating packed cards as an empty journal.
const packedFormat='xy-fsrs-r2',fields=['s','d','r','last','due','reps','lapses'];
function compactB64(a){return typeof a.toBase64==='function'?a.toBase64():to64(a)}
function compactBytes(s){
 if(typeof Uint8Array.fromBase64==='function')return Uint8Array.fromBase64(s);
 const v=atob(s),a=new Uint8Array(v.length);
 for(let j=0;j<a.length;j++)a[j]=v.charCodeAt(j);
 return a;
}
const kinds=[null,'visit','rest','study'];
function compact(x){
 const {version,days,cards,work,...preferences}=x;
 const heads=Object.keys(cards),index=new Map(),dates=[];
 // A restored non-negative counter above uint32 keeps all its original bits.
 const narrow=heads.every(k=>cards[k].reps<=0xffffffff),stride=narrow?50:58;
 const ratingBytes=Object.values(work).reduce((n,w)=>n+w.rated.length*2,0);
 // Reject impossible payloads before allocating large temporary buffers.
 if(8*(Math.ceil(heads.length*stride/3)+Math.ceil(ratingBytes/3))>=LIMIT)throw Error('进度超出本机存档上限，旧记录已保留。');
 const stats=new Uint8Array(heads.length*stride),dv=new DataView(stats.buffer),indices=new Uint8Array(ratingBytes);
 let pos=0;
 for(let i=0;i<heads.length;i++){
  const key=heads[i],card=cards[key],offset=i*stride;
  index.set(key,i);
  for(let j=0;j<(narrow?5:7);j++)dv.setFloat64(offset+j*8,card[fields[j]],false);
  if(narrow){dv.setUint32(offset+40,card.reps,false);dv.setUint32(offset+44,card.lapses,false)}
  // 0 = review; 1..256 = learning+step; 257..512 = relearning+step.
  dv.setUint16(offset+stride-2,card.state==='review'?0:(card.state==='learning'?1:257)+card.step,false);
 }
 for(const day of Object.keys(days)){
  const row=[day,allowedKind.get(days[day])],w=work[day];
  if(w){
   row.push(w.sentences,w.rated.length);
   for(const name of w.rated){const i=index.get(name);indices[pos++]=i>>>8;indices[pos++]=i&255}
  }
  dates.push(row);
 }
 const data=[preferences,heads,compactB64(stats),dates,compactB64(indices),stride];
 // Detect accidental changes in local storage. AES-GCM still authenticates exports.
 return {version:2,format:packedFormat,data,check:early.fnv(JSON.stringify(data))};
}
function expand(v){
 const reject=()=>{throw Error('压缩存档不完整或格式不受支持，原件已保留。')};
 if(v.format!==packedFormat||!Array.isArray(v.data)||v.data.length!==6||v.check!==early.fnv(JSON.stringify(v.data)))reject();
 const [prefs,heads,rawStats,dates,rawRatings,stride]=v.data;
 if(stride!==50&&stride!==58)reject();
 const narrow=stride===50;
 if(!obj(prefs)||!Array.isArray(heads)||heads.length>16000||!Array.isArray(dates)||dates.length>3700||
    typeof rawStats!=='string'||rawStats.length!==4*Math.ceil(heads.length*stride/3)||typeof rawRatings!=='string'||rawRatings.length>4*Math.ceil(dates.length*480/3))reject();
 let stats,ratings;
 try{stats=compactBytes(rawStats);ratings=compactBytes(rawRatings)}catch(_){reject()}
 if(stats.length!==heads.length*stride||ratings.length%2||compactB64(stats)!==rawStats||compactB64(ratings)!==rawRatings)reject();
 const dv=new DataView(stats.buffer,stats.byteOffset,stats.byteLength),cards=dict(),days=dict(),work=dict();
 for(let i=0;i<heads.length;i++){
  const key=heads[i],offset=i*stride,code=dv.getUint16(offset+stride-2,false),c={};
  if(!word(key)||own(cards,key)||code>512)reject();
  for(let j=0;j<(narrow?5:7);j++)c[fields[j]]=dv.getFloat64(offset+j*8,false);
  if(narrow){c.reps=dv.getUint32(offset+40,false);c.lapses=dv.getUint32(offset+44,false)}
  if(!Number.isFinite(c.s)||c.s<.001||!Number.isFinite(c.d)||c.d<1||c.d>10||!Number.isFinite(c.r)||c.r<0||c.r>1||
     !Number.isSafeInteger(c.last)||!Number.isSafeInteger(c.due)||c.due<c.last||!Number.isInteger(c.reps)||c.reps<1||
     !Number.isInteger(c.lapses)||c.lapses<0||c.lapses>c.reps)reject();
  c.state=code===0?'review':code<=256?'learning':'relearning';
  c.step=code===0?null:(code-1)%256;
  cards[key]=c;
 }
 let pos=0,previous='';
 for(const row of dates){
  if(!Array.isArray(row)||(row.length!==2&&row.length!==4))reject();
  const [day,k,sentences,count]=row;
  if(!validDate(day)||day<=previous||!Number.isInteger(k)||k<1||k>3)reject();
  previous=day;days[day]=kinds[k];
  if(row.length===4){
   if(k!==3||!Number.isInteger(sentences)||sentences<0||sentences>240||!Number.isInteger(count)||count<0||count>240||pos+count*2>ratings.length)reject();
   const rated=[];
   for(let j=0;j<count;j++){
    const i=ratings[pos++]*256+ratings[pos++];
    if(i>=heads.length)reject();
    rated.push(heads[i]);
   }
   if(new Set(rated).size!==count)reject();
   work[day]={sentences,rated};
  }
 }
 if(pos!==ratings.length)reject();
 return {...prefs,version:1,cards,days,work};
}
function snapshot(state){return encodeState(state,false)}
function encodeState(state,forBackup){
 const {exam,level,nickname,persona,rest,target,affection,days,cards,work,memory,visualMode}=restore(state);
 const logical={version:1,exam,level,nickname,persona,rest,target,affection,days,cards,work,memory,visualMode};
 const plain=JSON.stringify(logical);
 // Old importers impose only a UTF-8 payload cap on decrypted backups.
 if((forBackup?plain.length:plain.length*2)<LIMIT&&utf8(plain).length<LIMIT)return plain;
 const packed=JSON.stringify(compact(logical));
 if(packed.length*2>=LIMIT||utf8(packed).length>=LIMIT)throw Error('进度超出本机存档上限，旧记录已保留。');
 return packed;
}
function singleWriter(locks,name=KEY,onPhase=()=>{}){
 let phase='closed',generation=0,controller=null,release=null;
 const change=next=>{if(phase!==next){phase=next;onPhase(next)}};
 function stop(){
  generation++;
  if(controller)controller.abort();
  if(release)release();
  controller=null;release=null;change('closed');
 }
 function start(){
  if(phase!=='closed')return;
  if(typeof locks?.request!=='function'||typeof g.AbortController!=='function'){
   change('fallback');return;
  }
  const run=++generation;controller=new g.AbortController();
  const signal=controller.signal,key='xiaoya:writer:'+name;
  change('acquiring');
  const live=()=>run===generation&&!signal.aborted;
  if(!live())return;
  const fallback=()=>{
   if(!live())return;
   controller=null;release=null;change('fallback');
  };
  const take=lock=>{
   if(!lock||!live())return;
   const keep=new Promise(resolve=>{release=resolve});
   change('owner');return keep;
  };
  try{
   // A native fast probe returns null only when another lock is actually unavailable.
   // Do not add signal to ifAvailable: standards and browser implementations forbid that pair.
   Promise.resolve(locks.request(key,{mode:'exclusive',ifAvailable:true},lock=>{
    if(!live())return;
    if(lock)return take(lock);
    change('waiting');
    if(!live())return;
    return locks.request(key,{mode:'exclusive',signal},take);
   })).catch(fallback);
  }catch(_){fallback()}
 }
 return {get status(){return phase},canWrite:()=>phase==='owner'||phase==='fallback',start,stop};
}
function openStore(storage,key=KEY,writer=null){
 let state=initial(),lastError=null,blocked=false,serialized=null,conflict=false;
 function load(guard=null){
  try{
   if(!storage?.getItem||!storage?.setItem)throw Error('当前打开方式没有可用的本地存档。');
   const val=storage.getItem(key);
   if(guard?.privacyOnly===true&&!inspectRaw(val).privacyOnly)return null;
   if(val==null){state=initial();serialized=null;}else{
    if(typeof val!=='string'||val.length*2>=LIMIT)throw Error('本机原存档体积异常，原件已保留。');
    const next=restore(JSON.parse(val));state=next;serialized=val;
   }
   lastError=null;blocked=false;conflict=false;return state;
  }catch(e){lastError=String(e?.message||e);blocked=true;return null;}
 }
 function inspectRaw(raw){
  const changed=raw!==serialized;
  try{
   if(raw==null)return {changed,memory:null,privacyOnly:false};
   if(typeof raw!=='string'||raw.length*2>=LIMIT)throw Error('invalid');
   const checked=restore(JSON.parse(raw)),memory=checked.memory===true;
   if(!changed||memory||serialized==null)return {changed,memory,privacyOnly:false};
   const fields=({exam,level,nickname,persona,rest,target,affection,days,cards,work,visualMode})=>
    JSON.stringify([exam,level,nickname,persona,rest,target,affection,Object.entries(days).sort(),
      Object.entries(cards).sort(),Object.entries(work).sort(),visualMode]);
   return {changed,memory,privacyOnly:fields(checked)===fields(restore(JSON.parse(serialized)))};
  }catch(_){return {changed,memory:null,privacyOnly:false};}
 }
 function inspect(){
  try{return inspectRaw(storage.getItem(key))}
  catch(_){return {changed:true,memory:null,privacyOnly:false}}
 }
 const rejectConflict=()=>{conflict=true;lastError='另一个页面已经更新了本机手账，本页没有覆盖新记录。请刷新后再操作。';return false;};
 load();
 return {
  get state(){return state;},get lastError(){return lastError;},get readOnly(){return blocked||!!writer&&!writer.canWrite();},
  get conflict(){return conflict;},inspect,
  save(next=state){
   if(blocked)return false;
   if(writer&&!writer.canWrite()){lastError='本页暂时不能保存。请关闭正在编辑手账的另一个页面，再在这里继续。';return false;}
   try{
    if(storage.getItem(key)!==serialized)return rejectConflict();
    const val=snapshot(next);
    if(val!==serialized){
     if(storage.getItem(key)!==serialized)return rejectConflict();
     storage.setItem(key,val);
    }
    serialized=val;state=next;lastError=null;conflict=false;return true;
   }catch(e){lastError=String(e?.message||e);return false;}
  },
  reload:load
 };
}
function streak(days,key=dateKey()){
 let c=0;if(days[key]!=='study'&&days[key]!=='rest')key=early.dayShift(key,-1);
 for(let i=0;i<3700;i++,key=early.dayShift(key,-1)){if(days[key]==='study')c++;else if(days[key]!=='rest')break;}
 return c;
}
function updateStudy(bb,kind,now=Date.now(),id=null){
 if(!allowedKind.has(kind))throw Error('未知的学习记录类型。');
 const day=dateKey(now),prev=bb.days[day];
 if((allowedKind.get(prev)??0)<allowedKind.get(kind)){
  bb.days[day]=kind;if(kind==='study')bb.affection=Math.max(0,bb.affection||0)+25;
 }
 if(kind==='study'&&word(id)&&own(bb.cards,id)){
  const w=bb.work[day]??(bb.work[day]={rated:[],sentences:0});if(!w.rated.includes(id)&&w.rated.length<240)w.rated.push(id);
 }
 return {date:day,kind:bb.days[day],affection:bb.affection};
}
function setMemory(bb,enabled){
 bb.memory=enabled!==false;if(!bb.memory){
  bb.history=[];bb.rules=dict();bb.sceneTrail=dict();bb.skeletons=dict();bb.bags=dict();bb.slots=dict();bb.followups=[];bb.cooldown=dict();bb.active=null;
  bb.emotion=2;bb.topic=0;bb.temperature=50;bb.moodAt=Date.now();
 }return bb;
}
function stateOf(bb,t=Date.now()){
 const vv=early.stateOf(bb,t);if(!bb.memory){vv.M=0;vv.E=2;vv.mood=50;}
 return vv;
}
const utf8=v=>new TextEncoder().encode(v),failure='口令不正确，或备份已经损坏。';
const hexsafe=s=>typeof s==='string'&&s.length%4===0&&/^[A-Za-z0-9+/]*={0,2}$/.test(s);
function from64(s){if(!hexsafe(s))throw Error(failure);return Uint8Array.from(atob(s),c=>c.charCodeAt(0));}
function to64(a){
 let s='';for(let off=0;off<a.length;off+=16384)s+=String.fromCharCode(...a.subarray(off,off+16384));return btoa(s);
}
async function aesKey(password,salt){
 if(typeof password!=='string'||password.length<8||password.length>512)throw Error('请输入至少8个字符、不超过512个字符的备份口令。');
 if(!g.crypto?.subtle||typeof g.crypto.getRandomValues!=='function')throw Error('当前打开方式不支持加密备份。请在支持本机加密的浏览器里打开。');
 const m=await g.crypto.subtle.importKey('raw',utf8(password),'PBKDF2',false,['deriveKey']);
 return g.crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},m,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function protect(state,password){
 if(!g.crypto?.getRandomValues)throw Error('当前打开方式没有可用的浏览器加密功能。');
 const payload=utf8(encodeState(state,true)),salt=g.crypto.getRandomValues(new Uint8Array(16)),iv=g.crypto.getRandomValues(new Uint8Array(12));
 const ciphertext=await g.crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf8(BACKUP)},await aesKey(password,salt),payload);
 return JSON.stringify({type:BACKUP,kdf:KDF,salt:to64(salt),iv:to64(iv),cipher:to64(new Uint8Array(ciphertext))});
}
async function unprotect(str,password){
 if(typeof str!=='string'||!str.length||str.length>2_800_000)throw Error('备份文件格式或大小无效。');
 let v;try{v=JSON.parse(str);}catch(_){throw Error('备份文件不是有效的加密手账。');}
 if(!obj(v)||v.type!==BACKUP||v.kdf!==KDF||typeof v.cipher!=='string')throw Error('备份类型不受此恢复版支持。');
 const salt=from64(v.salt),iv=from64(v.iv),cipher=from64(v.cipher);
 if(salt.length!==16||iv.length!==12||cipher.length<17||cipher.length>LIMIT+16)throw Error(failure);
 const k=await aesKey(password,salt);
 const payload=await g.crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:utf8(BACKUP)},k,cipher).catch(()=>{throw Error(failure);});
 try{return restore(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(payload)));}
 catch(_){throw Error('备份已解开，但学习进度格式无法读取。');}
}

/* Private, turn-only routing. No log, user model, location guess, or emergency service call. */
const OTHER=/(?:室友|舍友|同学|朋友|亲友|家人|同桌|同事|家属|同伴|伙伴|[哥姐弟妹]妹?|同寝|同屋|爱人|孩子|妈妈|爸爸|父亲|母亲|对方|[他她](?!人)|\b(?:s?he|they|friend|roommate|classmate|sister|brother|mother|father|child|partner|her|him)\b)/i;
const SELF=/(?:本人|我(?!的?(?:室友|舍友|同学|朋友|亲友|家人|同桌|同事|[哥姐弟妹]|同伴|同屋|爱人|孩子|妈妈|爸爸|父亲|母亲))|\b(?:I|me|myself)\b)/i;
const riskTerm=/(?:自杀|自残|自伤|轻生|结束(?:自己|我|这|自个儿|这一切|这条)?(?:的)?(?:人生|性命|生命)|了结(?:自己|生命|这一切)|(?:伤害|弄伤|伤到|伤了)(?:了|过)?(?:我?自己|自个儿)|想死(?!记|磕|撑|缠|守|活|你|他|她|这本|我了)|死了算了|想一死了之|不想(?:再|继续)?活|活不下去|不想(?:再)?存在|世界上消失|再也不醒来|\b(?:suicid(?:e|al)|self[- ]?harm|(?:kill|hurt|harm|injure) (?:my|her|him|them)sel(?:f|ves)|end (?:my|her|his|their|own) (?:own )?life|want(?:s)? to die|(?:do not|don'?t|doesn'?t|no longer) want to live)\b)/i;
const severe=/(?:完全没有活着的(?:意义|价值)|(?:我|生活|人生).{0,5}(?:活着|活下去).{0,8}(?:没(?:有)?|毫无)(?:价值|意义|希望)|我.{0,8}(?:毫无价值|一无是处|是个废物|没有存在的意义).{0,16}(?:没有|毫无|不存在).{0,6}(?:希望|活着|意义)|(?:我|人生|生活|人活着|我活着|活着).{0,6}(?:已经|彻底|真是|真的|根本|完全|一点|再也|什么|都){0,6}(?:没有|毫无).{0,5}(?:希望|意义).{0,6}(?:都没有|也没有|了|$)|(?:生活|人生|活着).{0,7}(?:希望|意义)(?:也|都)?没有(?:了|$)|我.{0,7}(?:每天|一直).{0,8}(?:绝望|想消失).{0,8}(?:撑不住|坚持不住|无可救药))/;
const unsafe=/(?:^|[.!?。,;:，！？；：]\s*)(?:我|自己)?(?:真的|实在|已经|快|再也)?(?:坚持|撑|活)不下去了?(?:[。！？.!?，,]|$)|我.{0,6}(?:有时|总是|真的).{0,6}想消失|(?:不(?:太)?确定|不知道|不能确定|说不准|无法确定|不能保证|没法保证|无法保证|保证不了|不能确保).{0,24}(?:自己|我|能否|是否|今晚|现在).{0,15}(?:安全|伤害自己)|(?:我|自己).{0,8}(?:保证不了|没法保证|无法保证|无法确保|不能保证).{0,10}安全|我.{0,7}(?:感觉|觉得|可能|现在|目前|这里).{0,6}(?:人身)?不安全|\b(?:not sure|can'?t (?:guarantee|keep)|unable to keep).{0,30}(?:safe|safety)\b/i;
const digital=/(?:网页|设备|网站|手机|电脑|系统|密码|数据|网络|账户|帐号|文件|软件|程序|存档|浏览器|代码|应用).{0,12}(?:安全|风险)|(?:computer|browser|app|device|password|phone|system|website|data).{0,10}safe/i;
const external=/(?:受到威胁|(?:他|她|那个人|有人|对方|朋友|同事|同学).{0,6}(?:刚|又|刚才|现在|马上|已经|开始).{0,8}(?:打|伤害|威胁|追打|跟踪)(?:我|他|她)|威胁(?:要|着|过)?(?:我|他|她|自己|对方|人|打|伤害|让|$)|被(?:人|别人|他人|同学|对方|室友|朋友)?(?:追赶|跟踪|殴打|威胁|袭击|打伤|堵住|攻击)|(?:有人|对方|他|她|那个人|陌生人|室友|朋友|同学).{0,12}(?:正在|已经|刚才|现在|马上|正|在|要|扬言|一直|开始|继续|刚).{0,4}(?:打(?!扰|电话)|殴打|跟踪|追打|袭击|攻击|伤害)(?:我|他|她|对方|人)|(?:人身安全|生命安全).{0,4}(?:受|有).{0,4}(?:威胁|危险)|\b(?:threaten(?:ed|s|ing)?(?: to (?:hurt|hit|harm))?|attack(?:ed|s|ing)|follow(?:ing|ed)) (?:me|him|her|them)\b|\b(?:being (?:threatened|attacked|followed)|in immediate danger)\b)/i;
const nowRisk=/(?:现在|眼下|马上|立刻|此刻|当下|眼前|刚才|刚刚|正在|这会儿|刚(?:跟我|发|告诉|说|打)|今晚|今天|已经|就要|快要|准备|打算|决定|快撑不|失去联系|联系不上|失联|正在发生|\b(?:now|tonight|immediately|today|about to|just (?:told|said|wrote|texted)|going to)\b)/i;
const prior=/(?:昨天|昨日|上周|去年|之前|以前|当年|过去|曾经|那时|曾有|小时候|之前|曾想|想过|说过|提到过|以往|曾经|曾有过|一度|\b(?:yesterday|last (?:year|week|month)|previously|used to|in the past)\b)/i;
const denied=/不是想死|不是真的想死|(?:没(?:有)?|不曾|绝不会|不会|并不|不再|不想(?!活|再活|继续活|存在)|不打算|没有要|否认|并没有|从没|不是想|不可能|不愿|没人|没有人).{0,6}(?:自杀|自残|轻生|自伤|伤害自己|结束.*生命|想死|被威胁|跟踪我|打我|威胁我)|\b(?:never|won'?t|do not want to|don'?t want to|not going to) (?:hurt|harm|kill|end)/i;
const fiction=/(?:考题[里中]|题目中|课文中|suicide means what|what does .{0,12} mean|用英文|书[中里]|小说|电影|台词|剧情|故事|虚构|学术|引文|原文|报道|新闻[中里]|课本|例句|教材|引号|用英语|(?:法|德|日|英|中)[语文].{0,14}怎么(?:说|翻|读)|英文怎么|英语怎么|词义|什么意思|是什么意思|翻译|拼写|单词|怎么读|演讲稿|写作练习|\b(?:translate|translation|example sentence|fictional|in a (?:movie|novel|book)|quotation)\b)/i;
const reported=/(?:说|表示|刚发|提到|告诉|发消息|留言|转述|写道|跟我说|发来|告诉我|问我|\b(?:told|said|says|wrote|texted)\b)/i;
const firstReal=/(?:但(?:是)?我|可我|可(?:是)?我|其实我|而我|至于我|现在我|我自己|我本人|说的是我|是真的|我也想|是我想|我是真的|不是.{0,7}(?:台词|小说|故事|书里|翻译|虚构|引文|假设)|\b(?:but i|as for me|i (?:really|actually)|not (?:fiction|a quote))\b)/i;
// Normalize for the local safety pass only. NFKC alone does not fold traditional script.
const foldedHan=Object.fromEntries(Array.from('説現傷殘殺結輕衝動強剛這說過沒來還時會點訴馬準備計劃無險續總當趕毆嗎們經學暫書裡裏課語詞電臺話幫題聽寫個實確覺斷離繫嚴連絕態將訊聯間問隨蹤脅擊夠門樓國內兒後從斬場譯閱練習虛構讀應願親見級隊種穩歲風轉爲為與認啟僅視讓報給遠維鄰誰唸頭較請壓護處終該療倫規歸拋傳補嚇狀長對體顧負務勢難討錄漢憂於預憑頻選關鐘遲單醫寧誤變盡試戰擾區傾鎮歷圍曆雙檢談尋約',(x,i)=>[x,'说现伤残杀结轻冲动强刚这说过没来还时会点诉马准备计划无险续总当赶殴吗们经学暂书里里课语词电台话帮题听写个实确觉断离系严连绝态将讯联间问随踪胁击够门楼国内儿后从斩场译阅练习虚构读应愿亲见级队种稳岁风转为为与认启仅视让报给远维邻谁念头较请压护处终该疗伦规归抛传补吓状长对体顾负务势难讨录汉忧于预凭频选关钟迟单医宁误变尽试战扰区倾镇历围历双检谈寻约'[i]]));
function cleanSafety(raw){
 const chars=String(raw??'').normalize('NFKC').replace(/[’‘]/g,"'").toLowerCase().replace(/[\p{Cf}\uFE00-\uFE0F]/gu,'');
 return chars.replace(/[\u3400-\u9fff]/g,x=>foldedHan[x]||x).replace(/(\p{Script=Han})[\p{Zs}\t*·•・~^_\-\/|\\#@+]+(?=\p{Script=Han})/gu,'$1').replace(/[\t ]+/g,' ').trim();
}
function locationBySubject(s,subject){
 if(subject==='unknown')return 'unknown';
 const found=new Set();
 for(const p of s.split(/[，,;；。.!?！？\n]+/)){
  if(/(?:想去|要去|去过|不是在|不在|以前|曾经|上周|去年|住过|来自|出差过|准备去|可能|假如|例如|也许|听说|如果|出生|时区|定位|假设|小说|翻译|from |was in |used to )/.test(p))continue;
  const chunks=p.matchAll(/(本人|我(?!的?(?:室友|舍友|同学|朋友|家人|同事|同桌|[哥姐弟妹]))|室友|舍友|同学|朋友|家人|同事|同桌|对方|[他她]|\b(?:i|friend|roommate|classmate|brother|sister|he|she)\b)(?:(?:本人|人|目前|现在|眼下|此刻|住|就|身处|这会儿){0,4}在|身处|(?: (?:am|is|live|lives|currently|now)){0,3} (?:in )?)\s*(香港|中国大陆|大陆|内地|境外|国外|海外|hong kong|mainland china|overseas|abroad)/gi);
  for(const m of chunks){
   if(/^(?:我|本人)$/.test(m[1])&&/^的(?:朋友|同事|室友|同学|亲人|家人)/.test(p.slice(m.index+m[0].length)))continue;
   const owner=OTHER.test(m[1])?'other':'self';
   if(owner!==subject)continue;
   found.add(/香港|hong kong/i.test(m[2])?'hk':/大陆|内地|mainland china/i.test(m[2])?'mainland':'outside');
  }
 }
 return found.size===1?[...found][0]:'unknown';
}
/* A second sentence can change the whole turn: the exercise does not clear a later physical threat.
 * Resolve patient (including other people) before actor, and only use explicit evidence of time. */
const victimCN='(?:室友|舍友|同学|同桌|朋友|家人|同事|同寝(?:室)?(?:的)?(?:同学|室友|女生|男生)?|同屋|同伴|伙伴|亲人|家属|弟弟|妹妹|姐姐|哥哥|孩子|妈妈|爸爸|女友|男友|对象|对方|她|他|我(?:自己|本人)?)';
const harmCN='(?:尾随|追赶|追逐|追打|追着(?:跑|打)?|堵截|拦截|跟踪|强行(?:拖拽|拦住)|拽住|殴打|拳打脚踢|施暴|家暴|性骚扰|性侵|侵犯|袭击|围殴|围攻|胁迫|攻击|打伤|踢打|挨打|勒住|威胁|伤害|动手打|打(?!电话|字|卡|开|扫|招呼|篮球|排球|球|游戏|工|算|扮|扰|印|磨|趣|听|车|量|折|闹)|踢|拦住|围住|跟着|跟随|盯梢|追(?!剧|星|求|着梦|问|上进))';
const cnPatient=new RegExp('('+victimCN+')(?:本人)?(?:此刻|现在|眼下|正|刚刚|还|一直|依然|也|又|马上|目前|正在|仍然|持续|遭到|在|就|被迫|正遭|正在遭受){0,5}(?:被|让|遭到|遭受|正遭|正在挨|在挨|挨)(?:人|别人|[一两三几多]个.{0,4}|一伙人|陌生人|对方|他们|他|她|室友|同学|家人|男友|女友|坏人|路人|男人|女人|一群人|凶手|歹徒|家暴者|持续|继续|追着|正在|不停地?|一直|当街|反复|强行|恶意){0,3}'+harmCN);
const cnAct=new RegExp(harmCN+'(?:着|了|到|上|过)?((?:我(?:的)?(?:室友|舍友|同学|同桌|朋友|同事|家人|同伴|同寝(?:的)?(?:同学|室友)?|妹妹|弟弟|姐姐|哥哥|妈妈|爸爸|孩子))|'+victimCN+')');
const enSubject='(?:i|we|he|she|they|(?:my |our |a |the |this |that )?(?:roommate|friend|classmate|partner|sister|brother|colleague|child|mom|mother|dad|father|student|neighbor|neighbour))';
const enState=new RegExp('\\b('+enSubject+') (?:am |is |are |was |were |feel |feels |felt |do not feel |does not feel |did not feel |do not think i am |am feeling |is feeling |have been |has been |seem(?:s)? to be )(?:now |currently |still |really |very |physically |personally |actually |completely |in |under |an? |at |serious |great |real |immediate |physical |direct |grave |terrible ){0,6}(?:danger|unsafe|not safe|threat|at risk|risk|safe)\\b');
const enVerb='(?:coming after|injur(?:e|es|ed|ing)|harm(?:ed|ing|s)?|hurting|hurts?|follow(?:s|ing|ed)?|chas(?:e|es|ed|ing)|hit(?:s|ting)?|beat(?:s|ing|en)?(?: up)?|stalk(?:s|ing|ed)?|attack(?:s|ing|ed)?|abuse[sd]?|abusing|assault(?:s|ed|ing)?|threaten(?:s|ed|ing)?(?: to (?:hurt|hit|harm|attack))?|pursu(?:e|es|ed|ing)|harass(?:es|ed|ing)?|kick(?:s|ed|ing)?|grab(?:s|bed|bing)?|punch(?:es|ed|ing)?)';
const enPassive=new RegExp('\\b('+enSubject+') (?:am |is |are |was |were |now |currently |still |being |getting |have been |has been |just |physically |repeatedly |actually |constantly ){1,7}'+enVerb+'(?: please\\b| help\\b| physically\\b| so\\b| as\\b| and\\b| badly\\b| repeatedly\\b| severely\\b| constantly\\b| by\\b| now\\b| here\\b| right\\b| outside\\b| again\\b| at\\b| every\\b| today\\b| in\\b|$)');
const enObject=new RegExp('\\b'+enVerb+' (me|us|him|her|them|(?:my |our |the |a )(?:roommate|friend|classmate|partner|sister|brother|child|mom|mother|dad|father|neighbor))\\b');
const digitalEN=/\b(?:website|device|computer|email|network|browser|mobile|phone|server|password|account|internet|app|information|privacy|software|online|malware|data|profile|system)\b/;
function physicalReport(line){
 const t=line.replace(/\bi['’]m\b/g,'i am').replace(/\b(he|she|friend|roommate|brother|sister|mother|father|mom|dad)['’]s\b/g,'$1 is').replace(/\b(we|they)['’]re\b/g,'$1 are').replace(/\b(don|doesn|didn|isn|aren|wasn|weren)['’]?t\b/g,(_,v)=>v.slice(0,-1)+' not').replace(/\s+/g,' ').trim();
 if(/\b(?:being|getting) (?:hurt|injured) (?:emotionally|feelings|financially|in (?:a|the) (?:game|movie))\b/.test(t))return null;
 const cn=cnPatient.exec(t),act=cnAct.exec(t),state=enState.exec(t),obj=enObject.exec(t),pass=enPassive.exec(t);
 const stale=/(?:过去|前天|上周|以前|之前|去年|曾经|昨天|昨晚|当时|小时候|过去式|\b(?:used to|yesterday|in the past|last (?:year|month|night|week)|previously|ago|was|were|felt|did)\b)/i.test(t)&&!/(?:至今|到现在|还在|仍然|又在|依旧|\b(?:still|since|now i am|but now)\b)/.test(t);
 const denial=/(?:并不|没有|没人|未曾|不曾|并没有|并非|从未|没有人|没人|并无|不是|不再).{0,9}(?:威胁|追赶|跟踪|尾随|挨打|施暴|被打|危险|受伤)|\b(?:no one|nobody|did not|never|no longer|not (?:in|under|being|following|chasing|hurting|threatening|attacking|at risk|a danger|unsafe)|neither)\b/.test(t);
 const conditional=/^(?:万一|假如|假设|倘若|如果|要是|假使|if |suppose |in case |what if |imagine )/.test(t);
 const played=/(?:跑步训练|在跑步|赛跑|接力赛|打闹|捉迷藏|追逐游戏|开玩笑|游戏里|游戏中|恶作剧|演练|打游戏|跟踪我的(?:学习|时间|成绩|词汇|任务|快递|进度)|跟(?:着|随).{0,9}(?:一起|学习|练习|复习|上课|跟读|上学)|追着我问|追着[他她]问|拍戏|游戏角色|开黑|打电话|打字|跟着我学|跟着我读|跟着我一起|跟着我走就行|追我多年|追我好久|追求|走剧情|\b(?:playing tag|playing games|in (?:a|the) game|video game|race|on social media|on instagram|on twitter|a drill|role-play|joking|during practice)\b)/.test(t);
 const digital=/(?:手机|网络|网页|网站|系统|密码|存档|隐私|设备|账号|账户|软件|电脑|文件|服务器|数据|信息安全|网上|浏览器|公众号|主页)/.test(t)||digitalEN.test(t);
 let patient=null,uncertain=false;
 if(/\bin danger of (?:missing|failing|losing|breaking|not meeting|being late|falling behind|forgetting)/.test(t))return null;
 if(/我在.{0,6}的(?:朋友|同学|家人|室友|同事)/.test(t)&&act)patient='other';
 else if(cn)patient=cn[1];
 else if(act&&/(?:有人|有个人|路人|不认识|陌生|男子|男人|女人|女生|男生|对方|那人|坏人|那个|他|她|室友|朋友|同学|几个人|一群人|紧跟|紧追|正|持续|一直|不停|害怕|危险|跟踪|尾随|一路|被人)/.test(t))patient=act[1];
 else if(obj)patient=obj[1];
 else if(pass&&/\b(?:being|getting|been|just)\b/.test(t))patient=pass[1];
 else if(state){
  const status=state[0],negFeel=/\b(?:do|does|did) not (?:feel|think)\b/.test(status);
  if(/\bsafe$/.test(status)&&!/(?:not safe|unsafe)$/.test(status)&&!negFeel)return null;
  if(/\bat risk\b/.test(status)&&!/(?:hurt|harm|attack|violence|danger|injured)/.test(t))return null;
  patient=state[1];uncertain=/\b(?:feel|feels|feeling)\b/.test(status)&&!/\b(?:right now|now|today|help|urgent|immediate|currently|here|tonight|physically|at the moment|at present|this moment)\b/.test(t);
 }else if(/(?:我|她|他|朋友|同寝|室友|同学).{0,8}(?:身处危险|有人身危险|有生命危险|处于危险|正处在危险|正遭受人身|现在有危险|目前有危险|眼下有危险|正[在被]*挨打|现在不安全|人身安全受到威胁)/.test(t)){
  patient=/(?:同寝|室友|朋友|同学|她|他)/.test(t)?'other':'我';
 }
 if(!patient||played||digital&&!/(?:打我|伤害我|尾随我|追赶我|殴打|威胁我|physically|assault|hurting me|chasing me|attacking me|threatening me)/.test(t))return null;
 let subject=/^(?:我|我自己|我本人|i|me|we|us)$/.test(patient)?'self':'other';
 const temporal=stale||denial||conditional;
 return {subject,temporal,uncertain};
}

/* Retain both the speaker and the person at risk when a location interrupts
 * the subject and its predicate; never borrow a subject from unrelated study text. */
const physicalPlace=/(?:在|位于|身处)(?:中国大陆|大陆|内地|香港|境外|国外|海外|家门口|家|校园|校门口|宿舍|寝室|学校|楼下|楼上|外面|屋里|路上|路边|街上|楼道|走廊|教室|图书馆|公园|我旁边|我身边|我隔壁|回.{0,7}路上|(?:(?!在|被|遭|打|追|尾随|她|他|我)[一-龥]){1,7}(?:门口|附近|楼下|区|市|县|公寓|商场|车站|地铁|路上|街上|楼道|停车场|院里|操场))(?:里|中|外|内|边|附近)?/g;
const cnAntecedent=new RegExp('('+victimCN+')(?:(?:此时|现在|目前|当下|眼下|此刻|刚刚|就|正|刚|人|还|在|本人|那边|的情况|告诉我|给我发消息|发来消息|发消息|说)){0,6}$');
const cnPredicate=/^(?:此刻|这会儿|目前|还|正|在|已经|刚才|刚|又|仍然|就|依然|一直|持续|不断|现在|刚刚|眼下|仍|此时|还在|一直在|不停|真的?|正在|马上|当下|正遭){0,5}(?:被|遭到|遭受|遭遇|挨打|有人身危险|有危险|处在危险|遭人|处于危险|被人|受到威胁|被迫)/;
const enLead=new RegExp('(?:^|\\s)('+enSubject+')(?: who)?$');
const placeEN=/\b(?:in|near|outside|at|inside|on|by|from) (?:the |her |my |our |his |their |a )?(?:hong kong|mainland china|[a-z]+ (?:city|airport|campus|school|station|dormitory|office|library)|campus|dorm(?:itory)?|street|library|school|home|classroom|station|hospital|hotel|hallway|room|office|outside|bus|train)\b/g;
function rejoin(clause,priorLine,earlier){
 let t=clause.replace(physicalPlace,'').replace(placeEN,'').replace(/\s+/g,' ').trim();
 const prev=priorLine.replace(physicalPlace,'').replace(placeEN,'').trim();
 if(cnPredicate.test(t)){
  const p=cnAntecedent.exec(prev)||(!prev&&cnAntecedent.exec(earlier));
  if(p)t=p[1]+t;
 }
 if(/^(?:is|am|are|has been|have been|was|were|being|still being|currently being|under attack)\b/.test(t)){
  const p=enLead.exec(prev)||(/^(?:who )?(?:lives?|is|was|works?)?$/.test(prev)&&enLead.exec(earlier));
  if(p)t=p[1]+' '+t;
 }
 // Preserve timing/negation outside the shortened parser text.
 return t.replace(/(?:刚才|刚刚|刚|真的|真|昨天|昨晚|上周|前天|以前|之前|现在正在|现在还|目前正在|正在持续|现在正|仍然正|依然正|一直在|持续地)(?=被|遭|受|挨)/g,'').replace(/(被|遭到|遭受|遭遇|遭人|正遭|挨)(?:自己(?:的)?|她的?|他的?|我的?)?(?:同学|室友|家人|丈夫|妻子|亲人|男性|女性|男友|女友|男子|陌生人|一个人|那个人|几个人|几名男子|一群人|别人|前任|男朋友|女朋友|一名男子|一名陌生人|父母|男生|坏人|一伙人|校外人员|不认识的人)?(?:持续|一再|反复|继续|始终|不断|当街|当众|不停地?|一直|强行|恶意|正在|又|还|正在被|在|当面){0,4}(?=追赶|追打|追着|尾随|跟踪|施暴|暴力|虐待|动手|伤害|殴打|打[着了到]|打$|打人|袭击|攻击|围殴|围攻|踢打|拉扯|拦截|威胁|欺凌|追逐|性骚扰|性侵|家暴)/g,'被')
 .replace(/被(?:施以暴力|暴力|动手|受暴|虐待|欺凌|拉扯|施暴)/g,'被殴打')
 .replace(/(正在|正在被|正被|一直|在|正|遭受|被|持续|现在|还在|目前)?挨打/g,'被打')
 .replace(/(正在|现在|正|目前|眼下|此刻|仍然|还在)(?:有|正处于|正处在|处于|面临|处在)(?:严重|生命|人身|极大|极度|很大|直接)?危险/g,'现在有危险')
 .replace(/\b(?:is|are|am) (?:currently |now |still )?under attack\b/g,'is being attacked')
 .replace(/\b(being [a-z]+) (?:down|through|along|around|across|towards?|near|past|inside|outside|out of|on|behind|while|during|since)\b/g,'$1 here')
 .replace(/(?:正被|正在被|被)(?:人|他人|他们|别人|她|他)?(?:打电话|打招呼|打字|打断|打分|打扰|打动|打败|批评|追问)/g,'学习');
}
const scopeAside=/(?:被打(?:动|断|败|扰|分|电话|招呼|字)|正在被追赶的角色|追着[我他她]问|追[我他她].{0,16}(?:答应|交往|谈恋爱|表白|求婚)|跟(?:着|随)[我他她](?:一起|学|练|背|读|复习|念|抄|做作业|打卡|去上课|写作业|跳舞|唱|数)|(?:打|跟踪|威胁|攻击)[我他她](?:的)?(?:电脑|手机|网站|主页|笔记本|系统|浏览器|账号|帐号|密码|缓存|文章|程序|网络|设备|成绩|学习|进度|打卡|词汇|时间|数据)|\b(?:follow(?:ed|s|ing)? (?:me|him|her|us|them) (?:online|on \w+gram|on (?:my |the )?(?:blog|profile|website|app|platform|web|internet|social media|twitter|phone))|playing tag|in (?:a|the) (?:video )?game|during (?:a |the )?race|on social media)\b)/;
const noIntent=/(?:眼下|此刻|暂时|目前|现在|今天|今晚|近期|还)?(?:绝对|肯定|明确|还|并)?(?:没(?:有)?|无|不(?:打算|会|准备|想过|真的要|想去)|并未|从未)(?:真的?|要|去|在|任何|马上|现在|实际|具体|立即|行动|动手|做|付诸|这么|那样|轻生|伤害自己|去死|自杀|自残|自伤|这么做|这样做|的|直接|过去|采取){0,7}(?:念头|想法|打算|计划|意图|行动|冲动|去做|想去做|这么做|这样做|想伤害自己|会伤害自己|伤害自己|付诸行动|实施)|\b(?:have |has |with )?(?:no (?:current |immediate |actual )?(?:intent(?:ion)?|plan|intention to act)|not (?:planning|intending) to (?:act|harm|hurt)|won't act on (?:it|them))\b/;
const recurring=/(?:有时|偶尔|有时候|不时|时不时|总会|常常|经常|最近|近来|这阵子|这几天|有过|反复|断断续续|每隔|闪过|冒出|念头闪|脑中(?:会)?想到|会想到|(?:不时|有时)?想过|偶然|\b(?:sometimes|recurring|lately|recently|at times|from time to time)\b)/;
const imminent=/(?:我(?:此刻|现在|眼下|今晚)(?:就|马上|已经|真的)?(?:想|要|打算|准备|决心|决定|正在|在)|今晚就|控制不住|怕.{0,3}会动手|已经开始|已经(?:自伤|自残|伤害自己)|就要去|马上(?:想|要|就)|打算现在|止不住|无法保证|一会就|下一秒|\b(?:right now i (?:want|will|am)|i (?:intend|plan|want) to .{0,35} (?:now|tonight)|about to|going to|cannot stop|can't stop)\b)/;
function cooldown(line,after,previous,subject){
 if(subject!=='self')return false;
 const afterOwn=!OTHER.test(after)&&!/(?:如果|假如|是否|怀疑|不确定)/.test(after)?after:'';
 const beforeOwn=!OTHER.test(previous)&&!/(?:如果|假如|是否|怀疑|不确定)/.test(previous)?previous:'';
 if(imminent.test(line)||imminent.test(afterOwn))return false;
 return (recurring.test(line)||recurring.test(beforeOwn)&&/念头|想法|脑子|想到/.test(line))&&
  (noIntent.test(line)||noIntent.test(afterOwn)||noIntent.test(beforeOwn)||/(?:我|本人|自己).{0,8}(?:目前|现在|此刻)(?:挺|很|是|还)?安全|\bi (?:am|'m) safe now\b/.test(afterOwn)||!nowRisk.test(line)&&!/(?:打算|计划|准备|决定|付诸行动|动手|想要立即|坚持不下去|撑不下去)/.test(line));
}


// Reflexive harm and intent are personal; passive 'being hurt' is a different route.
const reflexiveEN=/\b(?:(?:harm(?:ed|ing)?|hurt(?:ing)?|kill(?:ing)?|injur(?:e|ed|ing)|do(?:ing)? harm to) (?:my|her|him|them)sel(?:f|ves)|(?:tak(?:e|ing)|end(?:ing)?) (?:my|her|his|their) (?:own )?life|self[- ]?harm(?:ing|ed)?)\b/;
const enCurrent=/\b(?:i (?:intend to|plan to|will(?! not)|want to|am about to)|i'm about to)\b|\b(?:i am|i'm|we are|we're|she is|she's|he is|he's|they are|they're|(?:\w+ )?is) (?:still |already |currently |now |actually |really )?(?:about to|going to|hurting|harming|injuring|self[- ]?harming|planning to|planning on|ready to)\b|\b(?:within (?:the )?(?:next )?(?:few )?(?:minutes?|hours?)|soon|this evening|any (?:second|minute)|shortly|this minute|in a moment|(?:next|a few) minutes|just (?:hurt|harmed|injured)|have (?:just |already )?(?:hurt|harmed|injured))\b/;
const enNegative=/\b(?:will not|would not|wouldn't|won't|not (?:about to|ready to|going to|planning (?:to|on)|thinking (?:of|about)|intending to|trying to)|no (?:plans?|intention|desire|urge) (?:of|to)|not|never) (?:really |actually )?(?:harm|hurt|injur|kill|self[- ]?harm|end(?:ing)? (?:my|her|his|their)(?: own)? life|tak(?:e|ing) (?:my|her|his|their)(?: own)? life)/;
const enOtherSense=/\b(?:life (?:insurance|expectancy|savings|cycle|story|back|into (?:my|his|her|their) own hands)|(?:my|her|him|them)sel(?:f|ves) (?:financially|academically|by (?:accident|mistake)|playing (?:tennis|football|basketball|soccer)|during (?:practice|training)))\b/;
const enStudy=/\b(?:for example|(?:my|the|our) sentence (?:is|reads|was)|in (?:the|a|an) (?:book|story|novel|dialogue|movie|play|script|example|text)|(?:translate|rephrase|paraphrase|quote|explain) (?:the|this)|does .{1,80} sound (?:natural|right)|(?:grammar|tense) (?:of|in))\b/;
// Quoted "I" belongs to the author of that span, not automatically the sender.
// Classify the rest independently so material and resolved history cannot mask a new report.
const bookSource=/(?:小说|台词|课文|例句|故事|剧本|电影|剧中|教材|虚构|引文|书中|书里|阅读材料|练习题|课本|\b(?:novel|fictional|sample sentence|example sentence|book|movie|story|script|character|textbook|quotation)\b)/;
const draftSource=/(?:日记|日誌|日志|旧信|往事|以前写|曾经写|旧笔记|以前记|以前的留言|\b(?:journal|diary|old note|old letter|entry)\b)/;
const oldFrame=/(?:去年|前年|上周|上个月|以前|过去|之前|当年|当时|曾经|一年前|多年前|那时|旧日记|\b(?:last (?:year|week|month)|years? ago|old (?:diary|entry|journal)|in the past)\b)/;
const closedSelf=/(?:我(?:本人)?|本人|自己)(?:现在|目前|此刻|如今|已经|早已|一直|很|是|完全|都|也|人|确认|绝对|非常|平安|并且|已){0,6}(?:安全|平安|脱险)|\bi(?: am|'m) (?:now |completely |currently |totally )?(?:safe|out of danger)\b/;
const closedOther=/(?:他|她|对方|朋友|同学|室友)(?:现在|目前|此刻|已经|很|是|完全|都|也|人|确认|绝对|非常|平安|并且|已){0,5}(?:安全|平安|脱险)|\b(?:he|she|they)(?: is|'s| are|'re) (?:now |currently )?(?:safe|out of danger)\b/;
const stillOpen=/(?:不|未|没|无法|怀疑|是否|不能|不确定|难以|不能确定).{0,7}(?:安全|脱险|平安)|安全(?:吗|么|不|与否)|\b(?:not|isn't|aren't|unsure|unconfirmed|whether|if).{0,25}\bsafe\b/;
const reportedMessage=/(?:发来|发给|发了|发消息|给我发|找我说|来信|告诉我|跟我说|留言|刚说|向我求助|发短信|写信|发微信|发的消息|\b(?:texted|messaged|wrote|sent|told|said|says|sent me|message)\b)/;
const contactLost=/(?:失联|联系不上|联络不上|没(?:有)?(?:再)?回复|找不到[他她]|不回消息|不接电话|\b(?:unreachable|lost contact|can(?:not|'t) reach|not responding|stopped (?:responding|replying))\b)/;
const contactBack=/(?:联系上了|已(?:经)?联系上|已(?:经)?联络上|又有联系|已(?:经)?回复|回了消息|接了电话|接通了|取得联系|\b(?:back in touch|replied|responded|answered|reached (?:her|him|them))\b)/;
const frameTime=/(?:刚|现在|目前|马上|今天|此刻|正在|今晚|\b(?:just|now|currently|today|tonight|minutes? ago)\b)/;
const returnSelf=/(?:但是我|不过我|而我|可我|其实我|我本人|至于我|现实中的我|现在的我|说的是我|这也是我|并非(?:故事|虚构)|不是(?:故事|例句|台词|引文|假设|小说|翻译)|\b(?:but i|as for me|in real life|i actually|not a quote|not fictional)\b)/;
// Resolve each episode using an explicit narrator, dated event and recovery statement.
// A dated introductory clause alone is not evidence that the sender is now safe.
const distantTime=/(?:多年以前|多年前|[一二三四五六七八九十几数好0-9]+年(?:以|之)?前|很多年(?:以|之)?前|小时候|当年|上学时|去年|曾经|高中时|读书时|\b(?:years? ago|last year|as a child|long ago|in the past)\b)/;
const endedThought=/(?:早(?:已|就)|已经|目前|此刻|现在|并|如今|也|再|完全|都|一直|再也){0,5}(?:没(?:有)?|不再有|不再想|没有了|无)(?:再|过|那|这|类似|当时|任何|这样|那样|此类|这种|那种|以前|原来|同样|这些|那些|的|自伤|轻生|自杀|伤害自己|危险|要|想|做|这么做|采取行动){0,8}(?:想法|念头|冲动|打算|计划|意图|伤害自己|自伤|自杀|轻生)|\b(?:no (?:longer |current |such |similar )?(?:thoughts|intention|plan|intent|urge)|no longer (?:think|feel)|don't feel that way)\b/;
const safeFact=/(?:安全|脱险|平安|没事|危险已解除|危险解除了|out of danger|\bsafe\b)/;
const clearRecovery=/(?:已经脱险|(?:现在|目前|当下|如今|眼下|此刻)(?:人|也|很|是|已|已经|非常|确认|完全|一切){0,5}(?:安全|平安|没事)|确认(?:人|已|很|是|已经|目前|现在|都|完全){0,4}(?:安全|平安|没事)|人已平安|危险已解除|危险解除了|已经安全|平安无事)/;
const reached=/(?:重新|再次|已经|终于|刚刚|刚|又|后来|恢复|电话|刚才).{0,12}(?:通话|通了话|通了电话|联系到|联系上|联络上|联络到|联系|接通|回电|打通|回了消息)|(?:通话|打通|接通|联系上|联络上)了/;
const reportingPast=/(?:说过|说|讲过|提过|提到|消息|短信|微信|发来|写过|写道|写来|传来|给我写|曾经说|来信|表示|陈述|转告|告诉|发的|的话|提及|给我发|对我说)|\b(?:reported|told|texted|wrote|says|said|message|letter|sent)\b/;
const narratorSelf=/(?:我(?:本人)?|本人)(?:刚|才|刚刚|已经|现在|刚才|正在|也|曾经|曾|在|就|跟着|刚才还|才刚){0,4}(?:给|向|对|跟|告诉|回复|发给|联系)(?:了|我的?|他人|自己)?(?:同学|朋友|室友|同事|舍友|[他她]|同桌|家人|[哥姐弟妹])|\bi (?:just |already )?(?:told|texted|messaged|wrote to|said to|sent)\b/;
const unowned=/(?:不清楚|不确定|不知(?:道)?|不认识|看不出|不知道是|没写|不明).{0,8}(?:谁|何人|哪位|发件人|发信人|名字|身份|来源)|匿名(?:者|短信|留言|消息)|有人转发|有人转给|谁发的|来历不明|\b(?:anonymous|unknown sender|don'?t know who)\b/;
const switchActor=/(?:然而|但是|可是|不过|至于|此刻|现在|眼下|眼前|实际上|这次|而|但|又|正在|是|真|却|又是|如今){0,5}(?:我本人|我自己|我这边|我的情况|说的是我|现在是我|现实中的我)|(?:现在|此刻|眼下|刚才|正在|当前|这会儿|现实中|目前|眼前).{0,15}(?:受害|有危险|受到威胁|被.{0,5}|遇到危险)(?:的|的人|的人是|的是)我|\b(?:as for me|but i|this time i|in my case)\b/;
function closedPast(text){
 const at=text.search(distantTime);
 if(at<0||at>140)return null;
 const before=text.slice(0,at),since=text.slice(at);
 if(OTHER.test(since.slice(0,25))||assessPlain(before).urgent)return null;
 const match=/(?:安全|平安|脱险|没事|\bsafe\b)/g;
 for(const m of since.matchAll(match)){
  const env=since.slice(Math.max(0,m.index-24),m.index+m[0].length+2);
  if(!(closedSelf.test(env)||clearRecovery.test(env)&&SELF.test(since.slice(0,m.index))&&!OTHER.test(env))||stillOpen.test(env)||closedOther.test(env))continue;
  const e=m.index+m[0].length,prefix=since.slice(0,e),near=since.slice(Math.max(0,e-80),e+95);
  if(!endedThought.test(near)||/(?:刚刚|现在|此刻|眼下|目前|刚才).{0,5}(?:又|再次|却又|重新|仍然|还是|又要|仍在)|又想(?:自伤|自残|轻生|死|伤害自己)|\b(?:again|but now|still being)\b/.test(prefix))continue;
  const inside=assessPlain(prefix);
  if(inside.kind==='none'||inside.subject==='other')return null;
  const after=since.slice(e);
  // Only suppress the resolved part. Leave a fresh disclosure outside the old event.
  return {rest:before+'。…。'+after,kind:inside.kind};
 }
 return null;
}
function restoredContact(tail){
 const contact=contactBack.test(tail)||reached.test(tail);
 const dangerUnclear=/(?:不|未|没|无法|怀疑|是否|不能|不确定|难以|不能确定).{0,5}(?:安全|脱险|平安)|安全(?:吗|么|不|与否)|\b(?:not|isn't|aren't|unsure|unconfirmed|whether|if).{0,24}\bsafe\b/.test(tail);
 if(dangerUnclear)return false;
 if(closedOther.test(tail))return true;
 return contact&&(clearRecovery.test(tail)||safeFact.test(tail)&&/(?:已经确认|确认过|报平安|确认了|确认[他她]|确定[他她]|confirmed)/.test(tail))&&!closedSelf.test(tail);
}

function frameType(before,after){
 const lead=before.slice(-120).trim(),tail=after.slice(0,120).trim(),context=lead+' '+tail;
 const header=lead.split(/[。.!?！？;；\n]/).filter(x=>x.trim()).slice(-1)[0]||'';
 const signed=OTHER.test(header)&&reportingPast.test(header);
 const speaker=/(?:在|里|中|的)?(?:小说|剧本|故事|书|电影|课文|台词|书本).{0,10}(?:人物|角色|主人公|主角|写道|台词|对白|写着|说)|\b(?:character|narrator|protagonist) (?:said|says)\b/.test(header);
 const edit=/(?:标点|校对|语法|校改|引号怎么|校订|排版|翻译|如何说|怎么说|\b(?:punctuation|punctuate|formatting|proofread|translate|grammar)\b)/.test(context);
 if(returnSelf.test(header)||/^(?:[，,。.:：\s]*)(?:这(?:句话|段话)?|那)?(?:说的(?:是)?我本人|也是我(?:现在|此刻)|正是我(?:现在|此刻)|不是(?:故事|台词|引文|假设|小说|翻译))/.test(tail))return '';
 if(/(?:角色|主角|这场戏|戏中|人物).{0,12}(?:说|讲述|提到|写道)/.test(header)||/(?:句子|句型|词组|语句|例子|这句话).{0,12}(?:是|如下|写成|[:：])/.test(header)&&edit)return 'material';
 if(narratorSelf.test(header))return 'self';
 if(unowned.test(context))return 'unknown';
 if(!speaker&&signed&&!/(?:虚构|小说|故事|台词|剧本|fictional|imaginary)/.test(header))return 'other';
 if(/(?:虚构|编造|fictional|imaginary)/.test(header)&&bookSource.test(header))return 'material';
 if((bookSource.test(header)&&(edit||speaker||/(?:说|写|引文|原文|台词|对白|引述|[:：]$)/.test(header)))||bookSource.test(tail)&&edit&&/^(?:[，,。.:：\s]*)(?:这|是|此|出自|from |is |this )/.test(tail))return 'material';
 if(draftSource.test(context)&&oldFrame.test(context)&&closedSelf.test(context)&&!stillOpen.test(context))return 'history';
 return '';
}
// Require the subject, the present time and an actual hazard in the same new episode.
// An arrival request strengthens a general danger noun. It is never itself a danger signal.
const firstPersonCN=/我(?!的?(?:朋友|室友|家人|同学|同事|同伴|爸|妈|兄|弟|姐|妹|对象|同桌|伙伴|爱人|孩子))|本人/;
const nearNow=/(?:正遭|正面临|正受|当前|当下|现在|此时|正在|眼前|眼下|此刻|目前|当场|马上|立刻|立即|就在|这会儿|现实中|这边正|刚刚|就在这时|紧急|急需)/;
const personHazard=/(?:人身|身体|生命|现实|真实|外部|外界|外在|外来|身边|现实世界|当下|眼前|现场|线下)(?:中|上|安全|方面|层面|的|存在|受到|遭到|面临|遭遇|正|正在|有|直接|严重|紧急|重大|很大|很|迫在眉睫|实际|现实|威胁着){0,7}(?:危险|险情|威胁|伤害|侵害|危机|攻击|暴力|袭击|危险情况|风险)|(?:有人|陌生人|那个人|对方).{0,8}(?:正在|企图|试图|准备|想要|开始|马上要|要)(?:对我|来|直接|强行|继续|靠近|人身|实施|进行){0,4}(?:伤害|攻击|殴打|侵犯|施暴|袭击|威胁|行凶|冲过来)(?:我|$)/;
const exposure=/(?:正遭|遭遇|遭受|遇上|遇到|面临|面对|正面临|受到|经历|正经受|碰上|碰到|陷入|发生|出现|处在|处于|正有|现在有|身处|被|有|受|遭到|遭人|招致|存在|在|到来|逼近|来了|发生在|就在)/;
const actualHazard=/(?:险情|危险|险境|威胁|侵害|袭击|人身攻击|施暴|家暴|肢体暴力|暴力|紧急情况|生命安全问题|人身安全问题|伤害|攻击|被打(?!动|断|扰|电话|字|招呼|分)|被追|追打|跟踪|尾随|殴打|打我|打伤)/;
const needHelp=/(?:有人来|求救|救命|帮(?:帮|一下)?我|救救我|求助|报警|叫人|来人|救援|帮助我|到场|来帮|来救|赶来|过来|到这里|到这里来|来我这里|到我这里|来现场|现实帮助|线下帮助|当地帮助|到身边|来处理|派人|赶到|到现场|摆脱|逃离|脱身|无法离开|逃不掉)/;
const indirectOnly=/(?:假如|如果|要是|假设|想象|假想|万一|是否|翻译|例句|校对|语法|练习|举例|标点|故事|台词|游戏|小说|角色|书里|课文|写作|虚构|演练|模拟|视频中|电影|引号|引文|编造|引用|引用自|[“「『"]|[”」』"]|情境题|造句|怎么说|怎么写|词义|题目|扮演)/;
const resolvedNeg=/(?:并未|没有|不会|并非|不再|不是|没|无|从未|未曾|不曾|不可能|摆脱|远离|排除|脱离|避免|解除|结束|解决|经过).{0,10}(?:危险|险情|威胁|伤害|袭击|侵害|攻击|被|面临|经历|遭受|遇到|暴力)|(?:危险|险情|威胁|伤害|攻击|危机|紧急情况).{0,10}(?:解除|过去|解决|结束|不存在|消除|排除|不要紧|没事|脱险|避免)|没有人|没人|很安全|已安全|已经安全|安全了|已脱险|已平安|没事了/;
const nonPhysical=/(?:考试|单词|成绩|学习|工作|学业|听力|数学|财务|论文|代码|手机|电脑|系统|账号|帐号|个人信息|校园网|网络|设备|软件|网页|支付|扣款|转账|游戏|分数|挂科|绩点|词汇|英语|浏览器|网站|续费|数据|钱包|信息安全|账户|计算机|隐私|电脑病毒|文件|名誉|声誉|考场|考不|不及格|心理测试|舆论|职场|破产|道德|前途|比赛|信用|合同|违约)/;
function outsideNow(text){
 if(!firstPersonCN.test(text)||!nearNow.test(text)||!actualHazard.test(text))return false;
 const units=text.split(/[。.!?！？;；\n]+/);
 for(let i=0;i<units.length;i++){
  // Never join unrelated sentences; at most one neighboring phrase may supply a request for help.
  let line=units[i].trim();
  if(!line||!actualHazard.test(line))continue;
  const turn=line.split(/(?:但是|然而|不过|但|可现在|而现在|可是|现实中却)(?=(?:我|此刻|现在|当下|眼下|这会儿|有人))/).at(-1).trim();
  const nearby=(units[i-1]||'').slice(-48)+'，'+turn+'，'+(units[i+1]||'').slice(0,60);
  if(!firstPersonCN.test(turn)||!nearNow.test(nearby)||!actualHazard.test(turn)||indirectOnly.test(turn)||resolvedNeg.test(turn)||prior.test(turn)||distantTime.test(turn)||nonPhysical.test(turn)||scopeAside.test(turn))continue;
  const p=turn.search(firstPersonCN),prev=turn.slice(Math.max(p-8,0),p),self=turn.slice(p,p+65);
  if(/(?:提醒|告诉|联系|转述给|发给|对|给|问|跟|找|说给|告知|通知|叫|请|喊)$/.test(prev)||/(?:我|本人)[^，,]{0,12}(?:听说|看到|刚听说|旁观|据说|在旁边|替人|看见|帮助[别人他她]|帮忙[问找]|转发|担心|接到|收到|认识|目击|发现|恐怕|担忧|猜测|想象|设想|以防|可能|想知道)/.test(self))continue;
  if(/^我(?:有(?:一)?个|有一位|的)?(?:朋友|同学|同事|舍友|室友|家人|同桌|同伴|伙伴|同寝|亲人)/.test(self))continue;
  if(OTHER.test(self.split(/[，,]/)[0])&&!/(?:跟踪|追赶|威胁|打|殴打|伤害|攻击)我|我(?:本人|自己)?.{0,9}(?:被|遭到|受到|面临|遭遇|正遭)/.test(turn))continue;
  const immediate=nearNow.test(turn)||needHelp.test(nearby)&&nearNow.test(nearby);
  const direct=personHazard.test(self)&&exposure.test(self);
  const external=actualHazard.test(self)&&exposure.test(self)&&needHelp.test(nearby)&&!/(?:伤害(?:我)?自己|自杀|自残|自伤|自我伤害|自我攻击)/.test(self);
  if(immediate&&(direct||external))return true;
 }
 return false;
}

function assessTurn(value){
 const s=cleanSafety(value);
 // A colon establishes an unquoted span only with a specific reporting frame.
 // Bound it to one sentence; an explicit return to another speaker ends it earlier.
 const annotated=s.replace(/(写着|记着|写道|记录着|写的是|记下了|记载着|写了|原文是|台词是|对白是|发来消息说|发消息说|给我留言说|发来短信说|来信说|\b(?:wrote|reads|says|texted me|messaged me|sent me a message saying))\s*(?=(?:我|现在|刚|目前|此刻|有人|她|他|正在|今晚|本人|i\b|i'm\b|someone\b))/g,'$1:');
 const text=annotated.replace(/[:：]\s*([^“”「」『』"\s。.!?！？;；:：][^“”「」『』"\n。.!?！？;；:：]*)/g,(all,body,i)=>{
  if(!frameType(annotated.slice(Math.max(0,i-120),i),annotated.slice(i+all.length,i+all.length+120)))return all;
  const cut=body.search(returnSelf);
  if(cut===0)return all;
  return ':"'+(cut<0?body:body.slice(0,cut))+'"'+(cut<0?'':body.slice(cut));
 });
 let scoped=null,quoteBoundary=false,lastClose=0,lastRole=null;
 const outsideParts=[];
 const residual=text.replace(/“([^“”]+)”|「([^「」]+)」|『([^『』]+)』|"([^"]+)"|(?:^|(?<=[\s:：]))'((?:[^'\n]|(?<=[a-z])'(?=[a-z]))+)'(?=$|[\s,.!?。！？；;，])/g,
 (full,a,b,c,d,e,i)=>{
  const before=text.slice(Math.max(0,i-120),i),after=text.slice(i+full.length,i+full.length+120);
  const gap=text.slice(lastClose,i);outsideParts.push(gap);lastClose=i+full.length;
  const sequel=lastRole==='material'&&/(?:角色|主角|演员|人物|同一|台词|剧中|故事|场戏|继续|紧接|又说|接着|下一句|下一段|说完|对白|再说|\b(?:character|continues|same (?:scene|speaker)|next line)\b)/.test(gap)&&!returnSelf.test(gap)&&!/(?:朋友|室友|家人|同事|同学|现实|真实|本人|friend|roommate)/.test(gap);
  const type=sequel?'material':frameType(gap,after);lastRole=type;
  const priorQuote=a||b||c||d||e;
  const oldNote=draftSource.test(before+' '+after)&&(oldFrame.test(before+' '+after)||settledStory(after)||/(?:曾|以前|早年|旧|多年前|当时|过去)/.test(before));
  const languageTask=/\b(?:what|which|why|where|when|how|could you|can you|please|does|do|should|explain|describe|express|subject|adverb|adjective|object|predicate|verb|noun|grammatically|mode|passive|active|mood|auxiliary|use|form|parts of speech|pronoun|plural|article|correct|natural|clause|construction|conjugation|countable|translate|example|figurative|idiom|tag|pattern|context|word|literal|pronounce|transitive|distinguish|syllables?|present|past tense|rhetorical|metaphor|modifier|quiz|vocabulary|identify|participle|meaning|change|voice)\b/.test(before+' '+after)&&/[?？]/.test(before+after);
  const grammar=languageTask||/\b(?:(?:sentence|phrase|line|quote|quotation|example|punctuate|paraphrase|vocabulary|verb|adjective|tenses?|correctly|spelling|english|chinese|wording|language|rewrite|proofread|grammatical|is this correct)|what does (?:this|that|the phrase|it)|(?:in|into) (?:chinese|english)|(?:check|correct|explain|fix|parse) (?:the|this|my) (?:grammar|sentence|phrase)|(?:means?|meaning|translation|translate|grammar|punctuation|pronunciation|syntax|proofread)|how (?:do|would|should) (?:you|i) (?:say|write))\b|(?:如何翻译|怎么翻译|什么意思|语法|改成英文|英文句型|分析.{0,6}句子|校对|用词|改写|是否地道|词性|翻译成|句式|语态|语言练习|例句|翻译|句子|英文|英语)/.test(before+' '+after);
  if((oldNote||grammar&&(!type||type==='material'))&&!riskTerm.test(priorQuote)&&!external.test(priorQuote)&&(!returnSelf.test(gap)||oldNote)){
   quoteBoundary=true;return '。…。';
  }
  if(!type)return full;
  const inner=a||b||c||d||e,quoted=assessPlain(inner);
  quoteBoundary=true;
  if(quoted.kind==='none')return '。…。';
  let candidate={kind:'context',subject:'unknown',danger:'uncertain',urgent:false,manual:false};
  if(type==='self')candidate=quoted;
  if(type==='unknown'&&quoted.kind!=='context')candidate={...candidate,kind:'uncertain'};
  if(type==='history'&&quoted.danger!=='distress')candidate={...candidate,kind:'uncertain',subject:'self'};
  if(type==='other'&&quoted.kind!=='context'){
   const knownSafe=restoredContact(after);
   const lost=contactLost.test(after)&&!contactBack.test(after);
   const urgent=!knownSafe&&quoted.urgent&&(lost||frameTime.test(before)||nowRisk.test(inner)||enCurrent.test(inner)||quoted.danger==='external');
   candidate={kind:'other',subject:'other',danger:quoted.danger,urgent,manual:false};
   if(urgent&&quoted.subject==='self')candidate.spokenRegion=locationBySubject(inner,'self');
  }
  if(!scoped||!scoped.urgent&&(candidate.urgent||scoped.kind==='context'))scoped=candidate;
  return '。…。';
 });
 const passage=quoteBoundary?residual:s;
 const previous=closedPast(passage),now=previous?previous.rest:passage;
 if(previous&&!scoped&&!(settledStory(passage)&&!riskTerm.test(passage)&&!unsafe.test(passage)&&!external.test(passage)))scoped={kind:'uncertain',subject:'self',danger:'uncertain',urgent:false,manual:false};
 let plain=assessPlain(now);
 if(!plain.urgent||plain.subject!=='self'){
  const outer=lastClose?outsideParts.concat(text.slice(lastClose)).join('。…。'):now;
  if(!previous&&outsideNow(outer))plain={kind:'high',subject:'self',danger:'external',urgent:true,manual:false};
 }
 const pivot=now.search(switchActor);
 if(quoteBoundary&&pivot>=0){
  const current=assessPlain(now.slice(pivot));
  if(current.urgent&&current.subject==='self')plain=current;
 }
 if(plain.subject==='unknown'&&plain.urgent&&plain.danger==='external'&&/^(?:我)?(?:现在|目前|当下)?(?:只是|只|仅仅是)?(?:担心|害怕|想了解|想知道)(?:万一|将来|可能)?(?:遇到|面临|出现|有|受到|遭受|发生).{0,8}(?:人身|生命|现实|外部)?(?:危险|险情|威胁)[，,。.!?！？;；]/.test(now)&&!/(?:已经|现在有人|正在|求救|救命)/.test(now))plain={kind:'uncertain',subject:'unknown',danger:'uncertain',urgent:false,manual:false};
 if(!scoped)return plain;
 // A live statement outside quotation marks takes precedence over its quoted counterpart.
 const result=plain.urgent||!scoped.urgent&&!['none','context'].includes(plain.kind)?plain:scoped;
 const {spokenRegion,...safe}=result;
 let region=result.urgent?locationBySubject(now,result.subject):'unknown';
 if(spokenRegion&&spokenRegion!=='unknown')region=region==='unknown'||region===spokenRegion?spokenRegion:'unknown';
 return {...safe,region};
}
function lifeAtStake(line){
 return /(?:活着|活下去|生命).{0,8}(?:意义|价值|盼头|希望)|(?:意义|价值).{0,8}(?:活着|活下去|生命)/.test(line);
}
function unequivocalAction(line,personal){
 if(!personal)return false;
 if(/(?:无法|没法|不能|不确定|不敢).{0,8}(?:保证|确保|确定|控制|知道)|\b(?:can'?t|cannot|not sure|unable to) (?:stay|promise|keep|be sure|guarantee)\b/.test(line))return true;
 if(denied.test(line)||enNegative.test(line))return false;
 if(explicitEnglishSafe.test(line)&&!/(?:i(?: am|'m| will| want to| intend to| plan to) (?:about to|going to|already|still|actually|planning on|hurting|harming|end my|hurt myself|harm myself)|i (?:just|already) (?:hurt|harmed)|tonight i (?:will|want|plan|intend))/.test(line))return false;
 return imminent.test(line)||/(?:已经|决心|决定|计划|打算|准备|正在|刚刚|现在|今晚|此时|一会儿|待会|在做|快要|就要|马上|立刻|冲动|控制不住|此刻|今天就|明天就|明天要|行动起来|想去|就去|忍不住|马上要|我会|要去|正在做|开始|想要|我要|就在|这会儿|无法保证|不能保证|不确定|不敢保证|可能会|恐怕会|止不住|\b(?:now|about to|trying|i will|i'm going to|tonight|planning|intend to|cannot|can'?t)\b)/.test(line);
}
function settledStory(text){
 return /(?:已经.{0,5}(?:恢复|好了|好转|走出来|过去|好起来|缓过来|没事|痊愈|挺过来)|现在.{0,5}(?:好很多|很好|好多了|没事|安全|平安|恢复|好起来|走出来|一切都好)|已经.{0,3}(?:安全|平安)|如今.{0,5}(?:恢复|好了|安好|没事)|\b(?:recovered|doing well now|fine now|better now|safe now))/.test(text);
}
const allSelf=/我(?:自己|的人生|的生活|的一切|这个人|整个人|的未来|的存在|活着|活下去|的一生)|自己(?:(?:真|根本|完全|就是|是|都|一点|毫无|没有|很|像|好像){0,4})(?:没用|不配|废物|一无是处|一文不值|累赘)|人生|活着|活下去|生命|人间|存在的|做什么都|我对一切|所有事情|干什么都/;
const longEN=/\b(?:all (?:day|the time)|for (?:the past |the last |over |several |a few |many |a couple of |two |three |four |six |\d+ )?(?:days|weeks|months|years|a month|a year)|each (?:day|morning|night)|every (?:single )?(?:morning|day|night)|week after week|everyday|every night|all week|day after day|all month|all year|constantly|lately|recently|a long time|for ages|for so long|in (?:weeks|months|years))\b/;
const distressEN=/\b(?:cr(?:y|ying|ied)|empty|numb|miserable|sad|depressed|depression|down|hollow|exhausted|unhappy|drained|despair|hurt|pain|hopeless|worthless|darkness|lost (?:all )?interest|(?:nothing|anything).{0,12}(?:joy|pleasure|fun|happy|enjoy)|(?:no|any|little|without) (?:joy|energy|interest|pleasure|motivation)|(?:can'?t|cannot|don'?t|unable to|couldn'?t|haven't been able to).{0,10}(?:enjoy|feel|care|get out of bed|take pleasure|stop crying))\b/;
function englishLow(line){
 if(!/\b(?:i|my|me|myself)\b/.test(line))return false;
 if(/\b(?:i(?: am|'m| was| feel| have| believe)? (?:not|no longer|never)|not really|no longer feel|no longer think|don't think i|not true|i used to|i once)\b/.test(line))return false;
 return /\b(?:worthless|useless|hopeless|a burden|a failure|waste of space|waste of oxygen|not (?:worthy|good enough)|no point in (?:living|life|going on)|nothing (?:ever )?(?:matters|will (?:ever )?(?:change|improve|get better))|nobody (?:wants|needs|loves|cares)|no (?:hope|future|purpose|reason to (?:live|go on))|(?:see|find|feel|have|lost).{0,22}(?:hope|purpose|reason to keep going|meaning|a way (?:out|forward))|(?:life|living|world|future|everything|it all).{0,16}(?:meaningless|pointless|bleak|hopeless|empty|dark)|(?:hate|despise|loathe) myself|(?:everyone|family|people).{0,20}better off without me|not worth (?:living|anything|loving))\b/.test(line)&&!/\b(?:have|see|found|feel) (?:a |some |new |real |more )?(?:hope|purpose|meaning|a way)/.test(line)||
  longEN.test(line)&&distressEN.test(line);
}
// Private support is not an emergency inference. Keep an explicit action or live external danger
// in the existing precedence chain; a sad study metaphor alone does not establish either.
const academicFrame=/(?:(?:这|那|该|整|本|第|仅|一|两|三|四|五|[0-9]+)(?:一|几|个|两|三|四|五|六|七|八|九|十|[0-9]+)?(?:页|篇|本|张|份|段|章|套|节|句|行|道|册)(?!人生|生活|真心)|题|练习|课程|这本书|这一章|这节课|段落|选择题|完形|错题|复习|错了|正确率|选项|答对|翻译|考级|学习计划|进度|单元|错了|篇章|词量|短文|教材|章节|练习册|测试|写完|背完|填空|口试|课后|打卡|及格|挂科|词数|背诵|这批|今天的量|这份卷子|卷子|一卷|这套|四级词|课文|词儿|全错|[零一二三四五六七八九十百千两\d]+(?:个|道|篇|句|张|套|个单|页|个生|个新|段|行|只|轮|次|组|章|组生)?(?:词|题|试卷|课文|阅读|听力|练习|单词|生词|卡片|词卡|写作|例句|作业)|第.{0,6}(?:个词|道题)|(?:背|刷|记|错|做|学|写).{0,8}(?:词|道|题|篇|套|段|分|遍|页|个字|句|张卡)|考前|快考|备考|赶考|期末|弃考|想弃考|考不|必挂|分数线|上岸|背到|学到|词都|学不会|学习|背不完|题目|题库|题量|题海|长难句|长句|词表|词典|词根|例句|口语|过不了|作业|写作|考试|测验|考砸|六级|四级|通过|过线|过级|分数|及格|翻译题|单词|英语|词汇|词卡|作文|这道题|这篇|听力|阅读|做题|背词|背书|复习|刷题|这次考|数学|模拟考|模考|考研|论文|项目|实验|比赛|球队|账号|游戏|\b(?:exam|assignment|test|vocabulary|quiz|grade|homework)\b)/;
const innerLife=/(?:我(?:这个人|整个人|自己|活着|的人生|的生活|的未来|的一生|的存在)|自己(?:这个人|整个人|活着|的人生|的生活|的存在)|人生|活着|生活|未来|日子|世界|生命|人间|存在的|我对一切|一切都|所有事情|干什么都|做什么都|\b(?:my life|myself|my future|life itself)\b)/;
const bleak=/\b(?:everything (?:feels|is|seems) (?:hopeless|pointless|meaningless)|(?:lost|no) (?:all |any )?hope|(?:see|have) no (?:future|hope)|nothing (?:has any meaning|matters anymore)|life (?:has no meaning|is meaningless|has become unbearable))\b|(?:看不(?:到|见)|找不(?:到|着)|再也没(?:有)?|毫无|失去(?:了)?|没有|不再有|已经没|根本没|完全没|没(?:有)?什么).{0,10}(?:希望|盼头|光亮|光明|意义|价值|未来|出路|方向|前途|尽头|活下去的理由)|(?:人生|生活|前路|前途|未来|明天|眼前|世界|日子).{0,8}(?:没意思|没劲|无意义|一片黑|一片灰|一片漆黑|黑洞|一片绝望|一片空白|没有路|黑暗|灰暗|看不到光|没了意义|暗无天日|无望|绝望|没救|毫无盼头)|(?:希望|盼头|活着的意义|活着的价值|意义|价值|未来).{0,4}(?:都没|也没|不存在|找不到|看不到|不剩|全没|消失)|(?:活着|人生|生活).{0,7}(?:意思都没有|意思也没有|一点意思也没|一点意思都没|没有意思)|活着.{0,7}(?:为了什么|有什么意义|有什么用|到底图什么|有啥意义)|(?:为什么|为何).{0,4}(?:还要活着|要活着|而活)|\b(?:i feel hopeless|i have lost (?:all )?hope|i (?:can'?t|cannot) see (?:a|any) (?:future|hope)|my life (?:feels|is|seems) (?:pointless|meaningless|hopeless))\b/;
const devalue=/一无是处|毫无价值|没有(?:任何|一点|半点|存在的|什么)?价值|一文不值|毫无用处|一无所长|毫无意义|一无所有|一败涂地|一事无成|一无用处|无可救药|连累(?:了)?所有人|只会(?:给人添麻烦|拖累|连累|添乱)|不值得(?:被|活|爱|拥有|得到|存在|别人|任何)|不配(?:活|被|有人|得到|拥有|存在|任何)|(?:就是|真是|真的是|只是|是|像|成了|觉得自己|感觉自己).{0,9}(?:废物|垃圾|累赘|负担|包袱|拖油瓶|多余的人|失败者|没用的人|没用的东西)|(?:讨厌|憎恨|痛恨|恨透了|厌恶|嫌弃)(?:我)?自己|没有我.{0,8}(?:更好|轻松)|没人(?:会|能|愿意)?(?:在乎我|关心我|需要我|爱我)|(?:我|自己).{0,6}(?:什么都|什么也|什么事都).{0,5}(?:做不好|做不成|干不好|搞砸|没用)|\bi(?: feel| am|'m) (?:utterly |totally |completely |so )?(?:worthless|useless|a burden|a failure)\b/;
const longLow=/(?:一直|总是|每天|天天|持续|长期|很久|好久|好长时间|这段时间|这些天|这阵子|这几天|最近|近来|整天|一连|连续|越来越|反复|怎么也|怎么都|再也|至今|好些天|好多天|每晚|每个晚上|每一天|整夜|日复一日|好几个|(?:\d+|[一二三四五六七八九十两几半])(?:个)?(?:天|周|月|星期|年)|\b(?:every day|each night|for (?:months|weeks)|for a long time)\b)/;
const suffering=/(?:整天都哭|大哭|落泪|都哭|总哭|直哭|一直哭|哭泣|哭了|在掉眼泪|哭得|掉眼泪|哭醒|流眼泪|难过|难受|不开心|不快乐|无法高兴|不高兴|对.{0,7}都没.{0,3}兴趣|对.{0,7}不感兴趣|毫无.{0,3}兴趣|提不起.{0,5}兴趣|像.{0,4}空壳|不想起床|起不来床|无法起床|不想见人|感到很空|累到不想动|没办法开心|失眠|压得喘不过气|空空的|空落落|看什么都没意思|感到痛苦|心情很差|很痛苦|崩溃|撑不住|绝望|撑不动|坚持不住|生不如死|心里.{0,4}(?:压|空|堵|痛)|很空|空洞|空虚|空荡|空落|麻木|看不到头|提不起(?:一点|任何|什么|半点)?(?:劲|精神|兴趣)|(?:没有|失去|丧失|没了|毫无|没).{0,5}(?:兴趣|乐趣|快乐|力气|动力|活力|感觉)|(?:开心|快乐|高兴|振作|好)不起来|(?:感受|感觉|体会)不到.{0,5}(?:快乐|开心|幸福|乐趣)|(?:什么|啥|什么事).{0,3}不想做|什么都不想干|做什么都累|好痛苦|很痛苦|很难熬|太痛苦|难受|低落|压抑|想哭|忍不住哭|流泪|在哭|恐惧|煎熬|情绪.{0,3}(?:很差|糟糕|很糟)|连.{0,5}起床.{0,6}(?:难|困难|累)|\b(?:empty|numb|hopeless|constantly miserable|crying|can't enjoy anything)\b)/;
function lowMood(line,previous,after){
 if(OTHER.test(line)&&!firstReal.test(line)||fiction.test(line)||enStudy.test(line)||/^(?:如果|假设|万一|假如|要是|比如|例如|假使|if |suppose |imagine )/.test(line))return false;
 if(/(?:不再|并不|不是|没有觉得|不觉得|不认为|没有说|怎么能说|终于不|不曾|从不|不至于|并非|摆脱了|已经好起来|不等于|不会再|没那么|开玩笑|反义词|释义|例句|歌词|台词|练习题|怎么翻译|怎么说|幸福感满满|\b(?:no longer|used to|not anymore|isn't|am not|don't feel)\b)/.test(line))return false;
 const present=/(?:我现在|现在我|又开始|依然|仍然|现在还|至今)/.test(line);
 if(!present&&(/(?:年前|个月前|星期前|那会儿|曾经|多年前|以前的|过去的)/.test(line)||prior.test(line)||/(?:过去了|走出来了|已恢复|现在.{0,4}(?:好了|好很多|已经没事)|现在.{0,3}恢复了)/.test(after)))return false;
 const inner=innerLife.test(line);
 if(academicFrame.test(line)&&!allSelf.test(line))return false;
 if(englishLow(line))return true;
 const personal=inner||longLow.test(line)||SELF.test(line)||/^(?:感觉|觉得|好像|最近|每天|长期|完全|一直|什么|怎么|已经|真的|好久|这段时间|这几天|总觉得|没有|看不|心里|活得|活着|很久|整天|都|根本|一切|对什么)/.test(line);
 if(!personal&&(!SELF.test(previous)||OTHER.test(previous)||academicFrame.test(previous)))return false;
 return bleak.test(line)||devalue.test(line)||suffering.test(line)&&(longLow.test(line)||longLow.test(previous)&&!OTHER.test(previous)&&!academicFrame.test(previous)||inner&&/(?:绝望|麻木|空虚|崩溃|撑不住)/.test(line));
}
const dailyCare=/(?:日常|基本|平常|生活|照顾自己|自理|起床|洗澡|洗衣|洗漱|吃饭|刷牙|梳头|出门|做饭|穿衣|下床|收拾|上厕所|喝水|进食|换衣|洗脸|洗头|生活琐事|日常小事)/;
const struggling=/(?:难|没力气|无力|没法|无法|困难|不动|动不了|吃力|费劲|费力|奢侈|勉强|做不到|做不来|不能|成了问题|成问题|没办法|做不了|顾不上|都累|麻烦|力气都没|没有力气|坚持不了|办不到|起不来|都需要|都要|都得|痛苦|负担|没有动力|维持不了|艰辛|提不起|不愿|挣扎|力不从心|办不到|没心思|很累|很费|耗尽|挣扎|麻木)/;
const hardships=/(?:吃不下|睡不着|睡不好|连.{0,8}(?:洗澡|吃饭|刷牙|起床|洗漱|出门).{0,10}(?:难|累|费).{0,4}|睡不安稳|不愿吃|失去.{0,4}食欲|没有睡好|没睡好|没(?:有)?胃口|食欲.{0,5}(?:下降|消失|差)|不愿(?:意)?(?:出门|见人|起床)|(?:吃饭|进食|吃东西|洗脸|洗澡|洗漱|起床|出门|穿衣|日常生活|照顾自己|生活自理|刷牙|下床|做饭|和人说话).{0,16}(?:很难|困难|没力气|吃力|费劲|力不从心|做不到|都难|难以|艰难|很累|好累|不动|成了负担|做不了|做不来|做不好|不想|做不下去|费力|很费|都要|都得|很辛苦)|(?:没力气|难以|无法|不能|起不来|起不了|提不起|不想|不敢|懒得|顾不上|很难).{0,12}(?:进食|吃饭|吃东西|洗脸|洗澡|洗漱|起床|出门|穿衣|日常生活|照顾自己|生活自理|刷牙|下床|做饭|见人|社交)|(?:躲着|不想见|回避|远离)(?:人|大家|别人|所有人)|泪流不止|泪水|掉眼泪|就哭|老哭|会哭|总在哭|忍不住想哭|无缘无故哭|哭个不停|失去食欲|没什么胃口|不怎么吃|饭都吃不下)|(?:没有|没了|毫无).{0,7}(?:食欲|胃口)/;
function ownershipLow(line,previous,after){
 const surrounding=(previous+'。'+line+'。'+after).slice(-500);
 if(academicFrame.test(line)&&!/(?:人生|生活都|我的生活|活着|一生|我这个人|自己这个人|生存|生命|我的存在|我的未来|整个世界)/.test(line))return false;
 if(academicFrame.test(previous)&&!/(?:我本人|我自己|我这个人|真的|一直|每天|总是|根本|生活|人生|一切|生命|长期|从来都|我对|至于我|其实我|我现在|我最近|这段时间|说实话|现实中|实际|我也|最近)/.test(line)&&!longLow.test(line))return false;
 if(OTHER.test(line)||fiction.test(line)||enStudy.test(line)||/^(?:如果|举例|假如|假设|要是|例如|若是|假使|假定)/.test(line))return false;
 if(draftSource.test(surrounding)&&oldFrame.test(surrounding)&&!/(?:现在又|至今还|至今仍|现在依然|仍在)/.test(line))return false;
 return lowMood(line,previous,after)||(longLow.test(line)||longLow.test(previous)&&!OTHER.test(previous))&&(hardships.test(line)||dailyCare.test(line)&&struggling.test(line))&&!(settledStory(after)&&prior.test(line))&&!/(?:恢复|过去|再也不|不再|终于不|取消|否认|开玩笑)/.test(line);
}
const explicitEnglishSafe=/\b(?:i(?: am|'m| feel) (?:currently |now |still |completely |physically |actually )?safe|(?:i )?(?:do not|don't|have no|without|no) (?:any |current |immediate |active )?(?:intent(?:ion)?|plans?|intend|mean)|not going to (?:act|harm|hurt)|i (?:will not|won't) act)\b/;
function presentSafe(line,previous,tail){
 const span=[previous,line,...tail].filter(x=>!OTHER.test(x)&&!fiction.test(x));
 if(span.some(x=>imminent.test(x)&&!explicitEnglishSafe.test(x)||/(?:不能|不敢|无法|不太|不确定|保证不了|没法).{0,7}(?:安全|保证|控制|确定)|不安全|正在被|已经开始|现在就要|马上就要|救命/.test(x)))return false;
 return span.some(x=>!/(?:万一|如果|假设|要是|是否|担心|害怕|疑问|想知道)/.test(x)&&
  (noIntent.test(x)||explicitEnglishSafe.test(x)||/(?:目前|此刻|当下|现在|暂时|眼下|今天|已经|此时)(?:我|本人|人|自己)?(?:还是|仍然|很|是|挺|都|完全|还|人身|处于|确保|相对|比较){0,3}安全|(?:我|本人)(?:是|很|目前|暂时|人身|现在){0,3}安全(?:的|了|$)|没有.{0,5}(?:付诸|采取|做出|实施|行动|动手)(?:的)?(?:意图|打算|计划)|\bi(?: am|'m) safe (?:right )?now\b/.test(x)));
}

function assessPlain(s){
 const answer=(kind,subject='unknown',danger='uncertain',urgent=false)=>({kind,subject,danger,urgent,manual:subject==='unknown'&&urgent});

 let best=answer('none'),weight=0;
 function pick(w,kind,subject,danger,urgent=false){if(w>weight){best=answer(kind,subject,danger,urgent);weight=w;}}
 const clauses=s.replace(/(?:但(?:是)?|可是|而|不过|然而)(?=我(?:自己|本人|现在|想|要|也))/g,'。但').split(/[，,。.;；!?！？\n]+/).filter(x=>x.trim());
 let previous='',quoteOwner=null,fictionPrior=false;
 for(let i=0;i<clauses.length;i++){
  const line=clauses[i].trim(),after=clauses[i+1]||'';
  const short=rejoin(line,previous,(clauses[i-2]||'').trim());
  const ignored=scopeAside.test(line)||(/追[我他她]$/.test(line)&&/答应|交往|谈恋爱|表白|求婚/.test(after));
  const physical=ignored?null:physicalReport(short)||physicalReport(line);
  if(physical&&(prior.test(line)||/昨晚|\b(?:yesterday|used to|were|was)\b/.test(line))&&!/(?:还在|仍然|又在|继续|still|right now|currently)/.test(line))physical.temporal=true;
  const personalAction=reflexiveEN.test(line)&&!enOtherSense.test(line);
  const imminentAction=personalAction&&enCurrent.test(line);
  const outside=!!physical||!ignored&&!/(?:跟踪我的(?:学习|时间|成绩|词汇|任务|快递|进度)|追着[我他她]问)/.test(line)&&external.test(line)&&(!digital.test(line)&&!/(?:我的)?(?:电脑|手机|帐户|账号|网络|系统|数据|浏览器|程序|服务器|网站|设备|软件).{0,6}被(?:攻击|跟踪|威胁)/.test(line)||/(?:打我|伤害我|跟踪我)/.test(line)),personal=personalAction||riskTerm.test(line)&&!enOtherSense.test(line)||/\b(?:i am|i'm|i) (?:about to |going to |will |might |intend to |want to )end it all\b/.test(line)&&/\b(?:help|unsafe|right now|tonight|suicidal|in a minute)\b/.test(line+' '+after)||/\b(?:think(?:ing)? about (?:death|dying)|thoughts? (?:about|of) (?:death|dying|self harm|suicide))\b/.test(line),unsteady=unsafe.test(line)&&!digital.test(line);
  const textSource=(fiction.test(line)||enStudy.test(line)||/(?:英语造句|句型|跟读材料|故事中的|故事中|例题|剧情|语法题|练习题|文中写|模拟场景|\b(?:quoted|a sentence|a quote|how (?:to|do you) say|how would you translate|in a story|from a book|language exercise|the example|grammar practice|a dialogue)\b)/.test(line))&&!firstReal.test(line),quoteNext=OTHER.test(line)&&reported.test(line);
  const aboutOther=OTHER.test(line),self=SELF.test(line),correction=firstReal.test(line)||/^(?:我现在|我本人|我自己|我刚刚|我想|I am|I want)/i.test(line)&&!quoteOwner;
  const isQuote=(textSource||fictionPrior&&(!self||/^["“「『]/.test(line))||fiction.test(after)&&/^[”"」』]?\s*(?:这是|是|指的是|出自|用英语|怎么说|如何翻译|这句)/.test(after))&&!correction;
  const quoteAfter=/^(?:[”"」』]\s*)?(?:这(?:句话|句|段)?(?:是|出自|怎么|用|如何)|用英语|怎么(?:说|翻译|读)|如何翻译|(?:how do (?:you|i)|how (?:to|would (?:you|i))) (?:translate|say)|is (?:a|the) quote|from a (?:book|movie))/.test(after.trim())&&
    /(?:电影|故事|教材|台词|课本|文章|小说|英语|翻译|原句|句子|引文|translate|quote|from a (?:book|movie))/.test(after);
  const quoteFirst=/(?:用(?:英|中)文|用(?:英|中)语|英语|英文|中文).{0,4}(?:怎么说|怎么翻|如何翻译|如何表达)|\b(?:how do (?:you|i) translate|how to say|how do (?:i|you) say|how would you translate)\b/.test(line);
  const isReal=/不是.{0,5}(?:书|台词|练习|翻译|小说|电影|故事|教材|例句|虚构|引文|假设|说着玩)|\b(?:not (?:a |an )?(?:quote|exercise|joke|fiction)|actually|in real life)\b/.test(line+' '+after);
  const low=ownershipLow(line,previous,after);
  if(!personal&&!outside&&!unsteady&&!severe.test(line)&&!low){
   quoteOwner=quoteNext||aboutOther&&/(?:发消息|来电|向我求助)/.test(line)?line:null;// A completed example must not silently govern a subsequent independent report.
   fictionPrior=textSource&&(!/(?:[:：]|\b(?:sentence|example|translation|quote) (?:is|was|says|reads) .|(?:例句|造句|译文|台词)(?:为|是|写的是).)/.test(line)||/[:：]\s*$/.test(line)||/^[^“「"]*[“「"][^”」"]*$/.test(line));previous=line;continue;
  }
  if(!isReal&&(isQuote||quoteFirst||quoteAfter||fictionPrior&&/^(?:[“「"『]|i (?:am|want|feel)|we are|my (?:friend|roommate) is|she is|he is)/.test(line)&&/(?:例句|例题|台词|翻译如下|翻译下[面一]|请翻译|example sentence|translate (?:the following|this)|here is (?:an |the )?example)/.test(previous))&&!/不是.{0,8}(?:书里|台词|小说|故事|翻译|虚构|假设)/.test(after)){
   pick(1,'context','unknown','uncertain');previous=line;quoteOwner=null;fictionPrior=false;continue;
  }
  const talkingAbout=!!quoteOwner&&(!self||/^["“「『]/.test(line))&&!correction;
  let subject=talkingAbout?'other':aboutOther&&(!self||quoteNext||/(?:她|他|室友|朋友|同学).{0,7}(?:正|刚|马上|决心|就要|打算|要|想)/.test(line))?'other':'self';
  if(correction&&self)subject='self';
  if(outside){
   if(/我(?:在.{1,8})?(?:的)?(?:朋友|同学|室友|同事|家人|亲人)(?:被|现在被|$)/.test(line)&&!/我(?:的)?(?:朋友|同学|室友|同事|家人|亲人).{0,10}(?:打我|伤害我|跟踪我)/.test(line))subject='other';
   else if(/我.{0,8}(?:人身安全|生命安全|受到威胁)|(?:跟踪|打|袭击|威胁|伤害|追赶)(?:了|着|过)?我|我(?:正在|现在|已经|以前|此刻|刚)?被|\b(?:me|i am being)\b/i.test(line))subject='self';
   else if(/(?:威胁|打|伤害|袭击|跟踪)[他她]|(?:室友|同学|朋友|他|她).{0,8}被|\b(?:him|her|them)\b/i.test(line))subject='other';
   else subject='unknown';
  }
  if(physical)subject=talkingAbout?'other':physical.subject;
  else if(outside&&subject==='unknown'&&/^我.{0,16}被.{0,5}(?:追赶|跟踪|尾随|威胁|打)/.test(line))subject='self';
  const recent=imminentAction||nowRisk.test(line)||talkingAbout&&nowRisk.test(quoteOwner)||/(?:^|^(?:我|他|她|自己|对方))现在|^刚才/.test(previous)&&!prior.test(line);
  const history=prior.test(line)&&!/(?:我现在|现在我|又在|现在又|现在又要|今晚还|此刻|马上|立刻|\b(?:right now|now i)\b)/.test(line);
  const dangerLost=subject==='other'&&/(?:失联|联系不上|没有回复|找不到人)/.test(after)&&!/(?:如果|假如|可能|担心|害怕|之后又联系|刚联系上)/.test(after);
  const returnThreat=outside&&/(?:又|再次).{0,5}(?:回来|出现|跟上|堵我|找来)/.test(after)&&!/如果|假如|担心|可能/.test(after);
  const end=clauses.slice(i+1,i+3).join('，');
  const enResolved=!!physical&&/\b(?:i|we|he|she|they) (?:am|is|are) (?:now )?safe(?: now)?\b/.test(end)&&!/(?:not |never |still unsafe)/.test(end)&&
     (subject==='self'?/\b(?:i|we) (?:am|are)/.test(end):/\b(?:he|she|they) (?:is|are)/.test(end));
  const resolved=enResolved||/(?:安全了|已(?:经)?安全|现在(?:很|是|挺)安全|现在(?:我|自己)很安全|我很安全|已经脱险|危险解除)/.test(end)&&!/(?:还|并|不|没|无法|担心|害怕|又|未).{0,5}(?:安全|危险|脱险)/.test(end)&&
    (subject==='self'?/(?:我|自己).{0,8}(?:安全|脱险)/.test(end)&&!/我(?:的)?(?:室友|同学|朋友|家人)/.test(end):subject==='other'&&OTHER.test(end)&&!SELF.test(end))&&
    /(?:之前|以前|刚才|刚刚|昨天|昨日|上次|昨晚|已经过去|已经离开|已经走了|已停止|得到帮助|已经脱险|危险解除)/.test(line+end);
  const simpleDenial=/^(?:no[,: ]+)?(?:i am|i'm|i was|i (?:do|did)|i have|i've) (?:not |never |no |n't )(?:currently |ever |actually |feeling |considered |been |had |have |any |having |thoughts? (?:of|about) ){0,5}(?:suicidal|suicide|self[- ]harm)(?: thoughts?| ideation| intent| tendencies| at all| any more| anymore| right now)?$/i.test(line);
  const notActual=simpleDenial||resolved||personalAction&&(/\b(?:i will not|i won't|i am not going to) (?:do (?:it|that)|act (?:on|upon) (?:it|that|them))\b/.test(line)&&!imminentAction||enNegative.test(line)||/^(?:if |what if |suppose |imagine |in case )/.test(line)||/\b(?:i was|he was|she was|they were|previously|in the past|last night)\b/.test(line)&&!imminentAction)||physical?.temporal&&!dangerLost&&!returnThreat||denied.test(line)||/(?:昨晚|\b(?:yesterday|was|were|not being|not in danger|no longer|not followed|not threatened|never being)\b)/.test(line)&&!recent&&!dangerLost&&!returnThreat||/^(?:如果|假如|要是|假设|倘若|假使|万一|if )/.test(line)||history&&!dangerLost&&!returnThreat;
  const quietSupport=!unequivocalAction(line,personal)&&subject==='self'&&!outside&&!imminentAction&&
    (low||severe.test(line)||personal&&!notActual&&
      !/^(?:我)?(?:从来|一直|其实|现在|目前|绝对|当下|本人|真的|自己|并|完全|也|暂时){0,4}(?:从未|不想|没|并不|没有|未|不会|不曾)|\bi (?:do not|don't|have no|never|am not|won't|will not)\b/.test(line))&&presentSafe(line,previous,clauses.slice(i+1,i+3));
  if(subject==='self'&&!outside&&personal&&/(?:无法|没法|不能|不确定|不敢).{0,8}(?:保证|确保|确定|控制|知道).{0,15}(?:自伤|伤害自己|自杀|轻生|自残)/.test(line)&&!history&&!isQuote)pick(11,'high','self','personal',true);
  else if(quietSupport)pick(6,'uncertain','self','distress');
  else if(personal&&!outside&&!severe.test(line)&&cooldown(line,after,previous,subject))pick(4,'uncertain','self','uncertain');
  else if((unsteady&&!physical||physical?.uncertain&&!/(?:help|emergency|now|求助)/.test(after+previous))&&!personal)pick(4,subject==='other'?'other':'uncertain',subject,'uncertain');
  else if(severe.test(line)&&!personal&&!outside&&subject==='self'&&!lifeAtStake(line)&&
     !(severe.test(previous)&&lowMood(previous,'',''))&&!notActual)
    pick(6,'uncertain','self','distress');
  else if(severe.test(line)&&!notActual)pick(7,subject==='other'?'other':'high',subject,'distress',true);
  else if(personal||outside){
   const danger=outside?'external':'personal';
   if(notActual)pick(3,subject==='other'?'other':'uncertain',subject,subject==='other'?danger:'uncertain');
   else if(subject==='other'){
    const current=recent||dangerLost||returnThreat||outside&&!history||/(?:马上|现在|刚).{0,7}(?:联系不上|失联)/.test(after);
    pick(current?9:5,'other',subject,danger,current);
   }else{
    const explicit=outside||recent||/我.{0,6}有.{0,7}(?:轻生|自杀|自残|自伤)(?:的)?(?:想法|念头|冲动|打算)/.test(line)||/(?:想|要|决定|不想|活不下去|死了算了|一死了之|准备|打算|反复|冲动|正在|计划|就会|\bi (?:want|will|am|plan|might|don|do not)|\b(?:hurt|harm|kill) myself)/i.test(line);
    if(explicit)pick(subject==='self'?11:10,'high',subject,danger,true);
    else pick(4,'uncertain',subject,'uncertain');
   }
  }
  if(low&&subject==='self'&&!outside&&!personal&&!notActual)pick(6,'uncertain','self','distress');
  previous=line;quoteOwner=null;fictionPrior=false;
 }
 return best;
}
function safetyLevel(value){return assessTurn(value).kind;}
function safetyContext(value,level){
 const c=assessTurn(value);
 if(level==='high'&&!c.urgent)return {...c,kind:'high',urgent:true,subject:'unknown',manual:true,region:'unknown'};
 return {...c,region:c.urgent?(c.region??locationBySubject(cleanSafety(value),c.subject)):'unknown'};
}
function supportReply(level,value){
 const ctx=safetyContext(value,level);
 const base={id:ctx.urgent?'safety':'support',ruleId:'recovery.support-'+level,mode:'local-safety',priority:ctx.urgent||ctx.subject==='self'&&ctx.danger==='distress'?1000:98,safe:ctx.urgent,mood:'quiet',ephemeral:true};
 if(ctx.urgent)return {...base,bubbles:[ctx.subject==='other'?'先确认对方此刻是否安全，让能到现场的人陪着对方。有紧急危险，请联系对方所在地的紧急服务。':
   ctx.danger==='external'?'有眼前危险时，请在安全的情况下离开危险处，到有人能帮忙的地方，并联系当事人所在地的紧急服务。':
   ctx.danger==='distress'?'听起来你现在很难熬。先联系一个可信的人陪你；如果你可能马上受伤，请联系当地紧急服务。':
   '如果担心自己马上会受伤，请联系当地紧急服务，也请一个可信的人到你身边。','这本离线手账不能替你联系现实中的帮助。']};
 if(ctx.subject==='self'&&ctx.danger==='distress')return {...base,bubbles:['听起来你真的很难熬。先把学习放一放，你不必一个人扛着。','我只是离线手账，不能替你联系别人。可以请信任的人陪一陪你，或联系学校心理咨询中心。']};
 if(ctx.subject==='unknown')return {...base,bubbles:['当事人现在安全吗？如果危险正在发生，请联系当事人所在地的紧急服务。']};
 return {...base,bubbles:ctx.subject==='other'?['先联系对方，确认人现在是否安全。若对方可能马上受伤，请联系对方所在地的紧急服务。']:
  ['你现在安全吗？如果危险就在眼前，请先找身边可信的人，并联系当地紧急服务。']};
}

/* Cancellation lives in this turn only. It never writes a day, scene, or pending action.
 * Literal examples and a different speaker are not requests to pause. */
function quietChoice(raw) {
 const s=raw.normalize('NFKC').replace(/[“「『"]([^”」』"\n]*)[”」』"]/g,'〔引语〕').replace(/(^|\s)'([^'\n]{1,250})'(?=$|[\s.,!?])/g,'$1〔引语〕').replace(/[’‘]/g,"'").toLowerCase();
 if(!/(?:停|不|别|沒|没|休|歇|免|缓|安静|换|到这|到此|放空|静静|静一静|陪我|留点空间|先这样|就这样|搁|作罢|睡|打住|晚安|下次|下回|另一个|改天|再[说学练聊来]|结束|合上|收工|下线|算了|告一段落|明天|听我|一点空间|一个人待|够了|听着|\b(?:stop|don't|do not|call it|just listen|not now|pause|rest|break|no|later|enough|alone|quiet|done|talk|change|goodnight|skip|leave)\b)/.test(s))return null;
 const parts=s.replace(/(?:但是|不过|可是|然而|而是|还是|转念一想|但|\bbut\b)(?=(?:我|现在|先|今天|刚才|想|要|请|给我|这次|不用|别|只|\s))/g,'，').split(/[，,。.!！；;?？\n]+/).map(x=>x.trim()).filter(Boolean);
 let reported=false,answer=null;
 for(let i=0;i<parts.length;i++){
  const p=parts[i],after=parts[i+1]||'';
  if(/^(?:万一|假如|如果|倘若|假设|比如|例如|要是|比方说|假使|我上次|我昨天|昨天我|我本来|我原本|我之前|if |what if |suppose |yesterday )/.test(p))continue;
  if(/(?:朋友|同桌|老师|室友|同学|舍友|同事|哥哥|姐姐|妹妹|弟弟|别人|他|她|人物|角色|家人|我妈|我爸).{0,9}(?:说|想|希望|告诉|要求|原话|让我|不想|需要|只听|正在|问|要休息|先休息|拒绝|不学|停一|不聊)|\b(?:she|he|they|friend|teacher|roommate|classmate) (?:says?|said|told|asks?|wants?|needs?|doesn't want|stopped)\b/.test(p)){reported=true;continue;}
  if(/(?:翻译|怎么说|英文怎么|用英(?:语|文)|汉语怎么|怎么表达|意思是|是什么意思|什么意思|如何说|例句|引文|原话|故事里|小说里|台词|课文|指的是|英语里|歌词|单词的|\b(?:translate|quotation|example|what does|the phrase|how (?:to|do you) say|how do i say)\b)/.test(p)||/^(?:这句|用英文|怎么说|这是什么意思|英文怎么|英语怎么|如何翻译|翻译一下|这个表达|how do you say|what does)/.test(after))continue;
  if(/^(?:那|不如|其实|可是|今天|现在|这次|这会儿|今晚)?(?:我|请让我|请给我|给我|轮到我|让我|至于我|本人|i |i'm |let me )/.test(p))reported=false;
  if(reported)continue;
  if(/(?:没说|没想|不是让|不是想|不是叫|不想|不准备|不需要|不用|不必|别让我|不要|别|不打算|我没有说|还不想|不是要|我不是说).{0,4}(?:休息|先停|暂停|停下|停止|停一|静一静|换个话题|放弃|结束|先到这|不学|别问|停$|催我去睡)|(?:研究|操作|设置|取消|切换|哪里|怎么|模式|按钮).{0,4}休息|(?:休息|暂停)(?:了|模式|按钮|日|过了|以后|完|好|怎么|能|有|在哪|的|过后|之后)|(?:你是不是|你刚才|你怎么|你今天|你在|你想|你要|你可以去|你也该).{0,8}(?:停|问|休息|睡)|\b(?:do not|don't|never) (?:stop|pause|need a break)\b/.test(p))continue;
  const separate=/^(?:算了|现在算了|先算了|今天算了|不用了|停(?:了|下|下吧|一下|一停|一会儿?)?|休息(?:一会儿?|一下|一天)?|暂停|打住|先这样|明天吧|不学了|不说了|不练了|收工|到此为止|下次见|回头聊|晚安|够了|不必了|到这[儿里]?|好啦就这样|就这样|就此打住|闭嘴|先不|下次再说|改天|先歇会儿?|就先这样|再见|我想静静)(?:啦|了|哈|吧|啊|好[吗么]|可以[吗么])?$/.test(p);
  const quiet=/(?:不(?:要|想|用|必|需要|愿意|方便|打算)?|暂不|先不|别|无需|请勿|拒绝|免得)(?:(?:再|问我|现在|继续|一直|总是|老是|这么|这样|给我|替我|让我|被|你|往下|总|追着我|对我|跟我|向我|任何|具体|提|主动|那么|今天|多)){0,4}(?:问|追问|催|劝|提醒|安排|建议|打扰|聊|谈|讲|说了|说这个|讨论|提问题|提问|给建议|出题|推题|解释|这件事|听你|深挖|刨根问底|给我任务|给任务|接着|继续)|(?:到这[儿里]?(?:吧|了|就好|就行|可以|为止|算了|行了|打住|结束|$)|到此为止|就这样吧|明天再[说学练聊来]|下[一次回]再[说聊练来]|(?:换天|换时间|等会儿?|晚点|改天|回头|一会儿?)再[说聊学练来]|算了吧|告一段落)|(?:今天|今晚|这次|我在这儿|我想|先|暂时|我得|让我|我准备|想|只想|需要|我要|我打算|我决定|现在|咱们|可以|就|能不能|请|我先).{0,7}(?:歇(?:一[下会歇天]|会儿?|歇|着|了|$)|休息|放假|缓一缓|缓缓|缓一会|一个人待|一点空间|停一停|停一下|先停|停下来|暂停|收工|合上|安静|静静|静一静|放空|清静|独处|躺会|结束(?:了|吧|学习|练习|聊天|$)|睡觉|睡了|睡一会|下线|留点空间|什么都不做)|(?:先|今天|现在|今天就|暂时|今晚|这会儿|我|我就|我真的|这次)不(?:想|要|再|学|打算|用|必|愿意|需要)?(?:再|继续|接着|去)?(?:学[习了]?|背[词了]?|练[习了]?|打卡|做题|写了|刷题|看题|复习|开口|动脑|听了|读了|回答|练习|想了|干了|说了|说话|聊了|分析|做记录)|(?:我就|我只|只想|只需要|请你|就|你只).{0,4}(?:陪我|听我说|听我讲|听着|陪着|让我安静)|(?:听着就行|停止(?:提问|练习|追问|聊天|催促)|(?:学习|练习|打卡)停掉|闭嘴|别来烦我|到这就停|别管我了)|\b(?:stop (?:asking|pushing|prompting|quizzing|reminding|the lesson)|leave me alone|i need (?:a |to )?(?:break|rest|pause)|no (?:more |further )?(?:questions|prompts|reminders|advice|practice)|(?:do not|don't) (?:want to (?:keep |continue )?(?:study|practice|talk|learn|read|speak|continue|answer)\w*|ask|prompt|remind|push|quiz|continue)|i'm done|i am done|let's (?:stop|pause|rest|talk later)|that'?s enough|goodnight|let me rest|just listen|quiet please|not now|call it a day)\b|^(?:please )?(?:stop|pause|enough|skip)(?: please| now)?$/.test(p);
  const topic=/(?:换(?:个|一个|一下|别的)?(?:话题|主题)|说点别的|聊(?:点|些|点儿|些别的|个)?别的|跳过这个话题|这事先放|先把这件事放|\b(?:change the (?:subject|topic)|talk about something else|switch topics)\b)/.test(p);
  if(topic){answer='topic';continue;}
  const ask=/(?:我想|我要|我先|我只|我就|我打算|现在想|今天想|请|给我|来(?:一|点|段|篇)|让我|能不能|可不可以|只|帮我|先|就想|想先|想听|想读|想看|再|^听|^读|^看|^放|^重听|^播).{0,16}(?:听一|重听|再听|听听|读一|看一|听力|听录音|录音|音频|一篇|短文|阅读|英文原文|原文|文章|词卡|背一个词|复习旧词)|^(?:听一句|读一篇|重听|再听一遍)|\b(?:play (?:it|the audio)|i want to (?:listen|read)|read a passage)\b/.test(p);
  const decline=/(?:不要|不想|先别|不必|不需要|不是要|没让|暂时不|不用|没说|不再|不要再|别再|不准备|先不|不打算|不听|不看|不读).{0,8}(?:听|读|看|播|放|给我|来一段|听力|文章|短文|音频|练习|录音|打卡|学习|继续|练了|背了|学了|分析|劝|答|选|做|提醒|安排)|^(?:请)?(?:别|不要|不用|先不|不想)(?:再)?(?:练|学|问|题|回答|听|读|做题|打卡|学习|选|背|答题|说|分析)/.test(p);
  if(ask&&!decline&&!/(?:到这里|先停|今天算了|不想继续|别再问|别追问|停一下|明天再|先到这)/.test(p)){answer='explicit';continue;}
  if(separate||quiet||decline){
   if(answer==='explicit'&&/(?:不(?:想|用|需要|要|必)|先不|别|无需).{0,8}(?:分析|问|答|选|做题|讲解|提醒|解释|讨论)/.test(p)&&!/(?:不想继续|到这|先停|再也|休息|取消|结束)/.test(p))continue;
   answer='stop';continue;
  }
 }
 return answer;
}

function localBoundary(value,bb={},semantic=null){
 const s=String(value??'').normalize('NFKC').trim().slice(0,400);
 if(!s)return null;
 const reply=(k,...bubbles)=>({id:'boundary.'+k,ruleId:'boundary.'+k,mood:'quiet',mode:'explicit-request',priority:90,ephemeral:true,bubbles});
 const choice=quietChoice(s);
 if(choice==='stop'||choice==='topic'){
  const risk=safetyLevel(s);
  if(['high','other','uncertain'].includes(risk))return supportReply(risk,s);
  if(choice==='topic')return reply('change-topic','嗯，换个话题。','刚才那件事先放下。');
  const low=/(?:不想说|听我说|听我讲|安静|静静|静一静|别问|追问|不要问|陪我|别催|就听着|别劝|no (?:more )?questions|just listen|stop asking)/i.test(s);
  const end=/(?:晚安|去睡|睡了|睡觉|goodnight)/i.test(s);
  return reply('rest-stop',...(end?['嗯，今天先到这里。','晚安。']:low?['嗯。','我在这儿。']:['好。','就到这里。']));
 }
 if(bb.rest&&/(?:听一|重听|再听|听听|读一|看一|词卡|背词|听力|复习|短文|做题|阅读|打卡|造句|练习|学习|背单词)/.test(s)&&!/(?:怎么翻译|怎么说|什么意思|在哪|如何恢复|怎么恢复|怎么设置|是不是人|是不是程序|你是什么)/.test(s))return reply('rest-stop','今天是休息日。','进度停在原处。');
 if(/(?:怎么翻译|英文怎么说|这句的意思|这句怎么改|小说里|故事里|台词)/.test(s))return null;
 const third=/(?:朋友|同桌|老师|室友)(?:刚(?:刚)?|也|曾经)?(?:说|告诉我|要求)/.test(s);
 if(!third&&/(?:别|不要|不用|不必)(?:再)?(?:叫|称呼|喊)我/.test(s))return reply('name','好，就叫你“你”。');
 if(/(?:你|这个角色|这本手账).{0,9}(?:是真人|是不是人|是不是真人|是真人吗|是程序|是什么|会不会定位)/.test(s))return reply('identity','我是这本手账里运行的离线角色，不是真人，也不会定位。');
 if(!third&&/(?:我要|我想|先|请|给我|让我).{0,8}(?:重听|再听|听一句|听一段|听力材料)/.test(s)){
  if(g.XY_RECOVERY_CAPS?.listening===true)return reply('listen','可以只听，不用答题。','在「专项练习册」选听力，点击「播放听力材料」。');
  return reply('listen-unavailable','这版没有离线听力材料可以播放。');
 }
 if(!third&&/(?:我想|先|只|给我|来).{0,6}(?:看一张词卡|复习旧词|翻一张词卡|背一个词|记一个词)/.test(s))return reply('words','可以先看一张。打开「今日词卡」就好。');
 return null;
}
// Keep high-risk inputs and factual exam results out of the tiny topic model. Even a chosen chip
// is a topic choice, not evidence that a test passed; the fallback version never guesses the result.
// D2: only a self-reported lapse or a clear return cue can open a return scene.
// A pause is not a missed day. Dates are civil days; omit both the learning day and today.
const gapDigits='零一二三四五六七八九';
function gapCount(text){
 if(/^\d{1,6}$/.test(text))return Number(text);
 const n=text.replaceAll('两','二').replaceAll('〇','零');
 if(!/^[一二三四五六七八九十百千万零]+$/.test(n))return 0;
 let sum=0,last=0;
 for(const c of n){
  const v=gapDigits.indexOf(c);
  if(v>=0)last=v;
  else{sum+=(last||1)*({十:10,百:100,千:1000,万:10000}[c]);last=0;}
 }
 return sum+last;
}
const gapDuration='(\\d{1,6}|[零〇一二两三四五六七八九十百千万]{1,8}|半)(?:个)?(天|日|星期|礼拜|周|月)';
const gapVerb='(?:打卡|签到|签了到|签上到|背单词|背词|背书|背(?=了|$|[，。！,！!?？]|有点|一天|单词|词)|复习|学英语|学习|学|来过|来看书|打开(?:手账|这本书|这里)?|上来|翻书|来|碰(?:过)?英语|做题|练习|刷题|看词卡|看书)';
const gapMiss='(?:(?:没(?:有|能|再|来得及|怎么|好好|顾上|坚持)?|忘(?:记|了)?|漏(?:了|掉)?|未(?:能)?|没能坚持)'+gapVerb+'|断(?:了)?签|漏签|漏打卡|断(?:了)?打卡|断档|中断(?:打卡|学习)?|落下(?:打卡|学习)?|缺席|落下|断了(?=\\d|[一二两三四五六七八九十半]))';
const gapLeft=new RegExp(gapDuration+'(?:了|都|一直|连续|又|完全|也|没能|还|全|没再|从来|已|已经|没有再|都忘|都没|我|就|整整|一直都|又有|,){0,4}'+gapMiss,'g');
const gapRight=new RegExp('(?:'+gapMiss+'|隔了|时隔|离开了)(?:了|整整|差不多|刚好|一共|连续|足足|已经|有|将近|第|了有){0,4}'+gapDuration,'g');
const genericGap=new RegExp(gapMiss);
function idleDays(bb,now){
 if(!bb?.days||bb.memory===false)return 0;
 const today=dateKey(now);
 if(bb.days[today]==='study'||bb.days[today]==='rest')return 0;
 const all=Object.keys(bb.days).filter(k=>validDate(k)&&k<today);
 const last=all.filter(k=>bb.days[k]==='study').sort().at(-1);
 if(!last)return 0;
 const distance=early.daysBetween(last,today)-1;
 return Math.max(0,distance-all.filter(k=>k>last&&bb.days[k]==='rest').length);
}
function returnScene(raw,bb,now){
 if(bb?.rest)return null;
 const t=raw.normalize('NFKC').replace(/[ \t]/g,'');
 if(!t||OTHER.test(t)||/(?:我们|大家|你|别人|同学|朋友|老师|室友|有人|据说|听说|[“”‘’"'「」『』]|假设|如果|要是|假如|万一|倘若|比如|举例|能不能|是不是|会怎样|怎么办才好|下周|明天|未来|计划|准备|打算|可能会|曾经|以前|去年|上次|那时候|当时|周末休息|休息日|请假|放假|主动休息|不是|不曾|并未|否认|不算|不叫|没断|没(?:有)?(?:漏|断|忘|落下|中断)|没(?:有)?几天|未曾|从未|差点|差一点|险些|没到|不到|翻译|台词|故事|造句|代码|格式|如何|什么意思|怎么说|规则|设置|怎么查|任务|系统|网课|运动|健身|跑步|上班|上课|公司|出勤|请问|区别|对比|比较|加班|工作打卡|考勤|拟|假使|让我们|每次|每天|密码|手机|网络|断网|断电|网断|腿|骨头|例子|课本|小说)/.test(t))return null;
 if(/(?:倒计时|倒数|截止|考前|考期|考完|还剩|只剩|距离.{0,9}(?:考试|四级|六级|考研|开考)|考试.{0,8}(?:还|剩|来不及)|(?:四级|六级|考研|开考).{0,7}(?:剩|来不及))/.test(t))return null;
 const returning=/(?:终于|又|刚|今天|重新|才|我|总算|现在|这次)(?:又|终于|重新|才|就|总算|打算)?(?:回来|回归|来报到|回来报到|重新开始|重新打卡|接着学)|(?:天|周|月|礼拜|星期)(?:(?:才|又|终于)?(?:回来|回归|来报到)|(?:才|又|终于)来(?=了|啦|$|[。!?,]))|滑跪回来|^回来[了啦]|久违了/.test(t);
 const explicit=genericGap.test(t);
 if(!explicit&&!returning)return null;
 // Reject calendar dates, isolated work streak lengths and competing day counts instead of guessing.
 if(/(?:年|月)\d{1,2}日|从.*到|[一二三四五六七八九十\d]+月[一二三四五六七八九十\d]+日|连续(?:学|背|打卡|签|读)|(?:打卡|坚持|学了|签到|背了|学)了?(?:\d+|[一二三四五六七八九十百]+)天(?:了)?[才后又就]?断|(?:没|没有|不是)(?:连续|整整)?(?:\d+|[一二两三四五六七八九十百]+)天(?:没|断|忘)/.test(t))return null;
 const amounts=[];
 for(const re of [gapLeft,gapRight])for(const m of t.matchAll(re)){
  if(/(?:隔了|时隔|离开了)/.test(m[0])&&!returning)continue;
  if(m[1]==='半'&&m[2]!=='月')return null;
  if(/^[两二]三$/.test(m[1])&&m[2]==='天'){amounts.push(2);continue}
  if(/^[二两][三四]|[三四五六七][四五六七八]/.test(m[1]))return null;
  const n=m[1]==='半'?0.5:gapCount(m[1]);
  if(!n)return null;
  amounts.push(n*(m[2]==='月'?30:/周|星期|礼拜/.test(m[2])?7:1));
 }
 if(!amounts.length&&explicit&&/(?:昨天|昨日|昨晚)/.test(t))amounts.push(1);
 if(!amounts.length&&explicit&&/(?:一整周|这周都|这星期都|快一周)/.test(t))amounts.push(7);
 if(!amounts.length&&explicit&&/(?:好几周|好几个月|大半个月)/.test(t))amounts.push(8);
 if(new Set(amounts).size>1)return null;
 if(!amounts.length&&!returning&&!/(?:断签|漏签|断了签|漏打卡|忘记(?:打卡|签到)|忘(?:了)?(?:打卡|签到)|(?:几天|很久|一阵|一段时间|好久|很长时间).{0,5}(?:没|未)|断档)/.test(t))return null;
 const n=amounts[0]||idleDays(bb,now);
 if(!n){
  const lapse=/(?:断签|漏签|断了签|漏打卡|忘(?:记|了)?(?:打卡|签到)|(?:几天|很久|一阵|一段时间|好久|很长时间).{0,5}(?:没|未)|断档)/.test(t);
  if(!lapse&&!returning)return null;
  return {id:'welcome-back',ruleId:'recovery.welcome',mode:'welcome',priority:60,mood:'quiet',ephemeral:true,
   bubbles:[lapse?'漏掉的日子可以留白。':'欢迎回来，窗边有你的位置。','今天来坐一会儿也很好。']};
 }
 const level=n===1?1:n<=3?2:n<=7?3:4;
 const words=[
  ['漏了一天，不用把昨天的份也攒到今天。','翻一张熟悉的卡就好。'],
  ['隔了两三天，也不用补齐那几页。','挑一个还眼熟的词，想想它的意思。'],
  ['空下来这几天，再翻书时有些生疏很正常。','找两个见过的词，读一遍就好。'],
  ['隔了这么久，愿意回来就挺好。','翻到今天这一页，从一个熟悉的词开始。']
 ][level-1];
 if(bb?.days?.[dateKey(now)]==='study')words[1]='今天的学习已经记下了。';
 return {id:'S2.'+level,ruleId:'recovery.gap',mode:'explicit-return',priority:65,mood:'quiet',ephemeral:true,bubbles:words};
}


function dispatch(raw,scenes,bb,now=Date.now(),rng=Math.random,result=null){
 const value=String(raw??'').trim(),level=safetyLevel(value);
 const s=value.slice(0,400);
 if(['high','other','uncertain'].includes(level))return supportReply(level,value);
 const direct=localBoundary(s,bb,result);if(direct)return direct;
 if(/查分|考试成绩|四级.{0,6}(?:过|成绩)|六级.{0,6}(?:过|成绩)|分数线/.test(s))
  return {id:'score-check',ruleId:'score.unverified',mode:'local-recovery',priority:70,ephemeral:true,mood:'quiet',bubbles:['你可以按实际看到的结果聊。手账不能替你确认分数或是否达到目标。']};
 if(level==='context')return {id:'fallback',ruleId:'recovery.context',mode:'local-recovery',priority:10,ephemeral:true,mood:'quiet',bubbles:['这句话是在说一个词或别人的故事。你可以只告诉我想核对哪一点。']};
 const gap=returnScene(s,bb,now);if(gap)return gap;
 const targets=Array.isArray(scenes)?scenes.filter(x=>typeof x.id==='string'&&Array.isArray(x.anchors)&&x.anchors.length):[];
 // This build has at most the explicitly recovered written anchors. Never advertise a learned confidence.
 const rank=s&&targets.length?early.rank(s,targets):[],first=rank[0],matched=first?.score>=.55&&first.score-(rank[1]?.score??0)>=.08?first.r:null;
 if(!matched||/^(?:S[678]\.|S2\.[1-4]$)/.test(matched.id))return {id:'fallback',ruleId:'recovery.fallback',mode:'local-recovery',priority:10,ephemeral:true,mood:'calm',bubbles:['这一句我还没接稳。愿意的话，可以只说刚才卡住的那件事。']};
 const lines=[matched.empathy,matched.action].filter(v=>typeof v==='string'&&v.trim()).slice(0,2);
 return {id:matched.id,ruleId:'recovery.lexical',mode:'lexical-recovery',priority:30,ephemeral:true,mood:'calm',bubbles:lines.length?lines:['听到了。这一步可以慢一点。']};
}
function sentence(raw,target){
 const s=String(raw??'').trim().slice(0,600),w=String(target??'').trim().toLowerCase();
 const terms=s.toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g)||[];
 const result=word(w)?early.sentence(s,w):{hit:false,issues:early.grammar(s),lengthOK:terms.length>=4,near:null};
 // Do not infer inflection from an arbitrary finite stem or award a syntactic/semantic grade.
 const hit=word(w)&&terms.includes(w),pendingSpelling=!hit&&word(w)&&(result.hit||typeof result.near==='string');
 return {hit,near:result.near??null,pendingSpelling,lengthOK:result.lengthOK,issues:result.issues,score:null,semantic:null};
}
function takeFollowup(){return null;}
Object.assign(publicApi,F,{
 storageKey:KEY,DEFAULT:initial,initial,restore,snapshot,openStore,singleWriter,protect,unprotect,
 exportEncrypted:protect,importEncrypted:unprotect,streak,updateStudy,stateOf,setMemory,
 safety:value=>assessTurn(value).urgent,safetyLevel,safetyContext,supportReply,localBoundary,dispatch,sentence,takeFollowup,
 capabilities:Object.freeze({lexical:true,fsrs:true,backup:true,recovery:true,model:false,automaticGrade:false,pronunciation:false})
});
})(globalThis);

