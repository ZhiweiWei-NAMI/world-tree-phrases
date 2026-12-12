/* 掌心温室。页面只持有当前翻页、翻面、音频与输入草稿；学习数据交由核心保存。 */
(() => {
'use strict';
const X = window.Xiaoya;
const content = window.XY_DATA;
const sound = window.XY_OFFLINE;
const node = id => document.getElementById(id);
const one = selector => document.querySelector(selector);
const each = (selector, fn) => document.querySelectorAll(selector).forEach(fn);
const listen = (id,event,fn) => node(id).addEventListener(event,fn);
const say = (id,value) => { node(id).textContent = value; };
const put = (tag,text='',style='') => {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (style) el.className = style;
  return el;
};
const action = (label,activate,style='') => {
  const button=put('button',label,style);
  button.type='button';
  button.addEventListener('click',activate);
  return button;
};
const form = (id,run) => listen(id,'submit',event=>{event.preventDefault();run()});
const bring = (el,block='nearest') => {
  el.focus({preventScroll:true});
  el.scrollIntoView({behavior:'instant',block});
};
const selectState=(b,flag)=>b.setAttribute('aria-pressed',String(flag));
const has=(data,key)=>Object.prototype.hasOwnProperty.call(data,key);
const normalize=value=>String(value).normalize('NFKC').trim().toLowerCase();
const lookup = new Map(content.words.map(word=>[normalize(word.word),word]));
const tests=content.practice.items;
const sourceOf=w=>w.reference?'参考词条 · WordTyper / ECDICT':'原创词卡';
const pronunciation=w=>w.unverified?'注音待核':w.ipa?(w.reference?'词典原注 ':'')+'/'+w.ipa.replace(/^\/+|\/+$/g,'')+'/':'未附音标';
// Keep authored object identity and examples. Reference membership may add a second level.
const extraLevels=new WeakMap();
const dictionaryNotes=new WeakMap();
function addSenses(item,senses){
  if(!senses.length)return;
  dictionaryNotes.set(item,{senses,search:normalize([item.meaning,...senses].join('\n'))});
}
function showSenses(item){
  node('more-meanings')?.remove();
  const extra=dictionaryNotes.get(item);
  if(!extra)return;
  const title=(item.reference?'其他词义':'词典补充')+' · '+extra.senses.length;
  const details=fold(title,...extra.senses.map(text=>put('p',text)),put('small','来自 WordTyper / ECDICT','hint'));
  details.id='more-meanings';
  node('example-box').after(details);
}
const inLevel=(entry,level)=>!!entry&&(Number(entry.level)===level||
  Boolean((entry.reference?entry.mask:extraLevels.get(entry))&(level===4?1:2)));
const pages=['today','sentence','practice','journal'];
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const comfortKey='xiaoya-device-motion-v1';
let memory,less=false;
try { memory=localStorage; less=memory.getItem(comfortKey)==='reduce'; } catch {}
let writerPause=false,writeFailure=false;
let locks=null;
try {locks=navigator.locks;}catch{}
const writer=X.singleWriter(locks,X.storageKey,writerPhase);
const io=X.openStore(memory,X.storageKey,writer);
let date=X.dateKey(), active='today', locked=false;
const forDay=state=>({...state,rest:!!state.days[date]&&state.rest});
let book=forDay(io.state);
const marked=()=>book.work[date]?.rated||[];
const noMotion=()=>less||reduced.matches;
const describeDay=()=>{
  const hour=new Date().getHours();
  return hour<6||hour>=21?'night':hour<11?'morning':hour<17?'afternoon':'evening';
};
const canCommit=()=>!writerPause&&!io.conflict&&!io.readOnly;
function storeMessage(){
  if(writerPause||io.conflict)return '另一个页面已保存更新。本页没有覆盖新记录。请关闭其他手账页面，再刷新本页。';
  if(writer.status==='closed'||writer.status==='acquiring')return '';
  if(writer.status==='waiting')return '另一页在编辑。关闭后本页可继续。';
  if(writeFailure||io.lastError||io.readOnly)return '这次没有写入，原有进度没有被本页改动。请检查打开方式或存储空间，再刷新重试。';
  if(writer.status==='fallback')return '当前浏览器无法锁定其他标签页。请同一时刻只打开一个手账页面。';
  return '';
}
function confirmStore(){
  const label=node('storage-notice'),message=storeMessage();
  label.hidden=!message;
  if(label.textContent!==message)label.textContent=message;
}
function editPermissions(){
  const stop=!canCommit();
  each('[data-grade],[data-level],#rest-toggle,#preferences :is(input,select,button),#backup-choose,#restore-apply',e=>{e.disabled=stop});
  node('pref-sound').disabled=stop||!window.GreenhouseAudio;
  node('sentence-submit').disabled=stop||book.rest||!target;
  const input=node('sentence-input');
  let message=node('sentence-write-status');
  if(!message){
    message=put('p','本页暂不能保存学习进度。聊天和「需要帮助」仍可以使用。','hint');
    message.id='sentence-write-status';message.hidden=true;
    input.before(message);
    input.setAttribute('aria-describedby',(input.getAttribute('aria-describedby')||'')+' sentence-write-status');
  }
  input.readOnly=stop;message.hidden=!stop;
  if(book.rest)node('end-action').disabled=stop;
  else node('end-action').disabled=false;
}
function announceRejectedWrite(){
  confirmStore();
  const message=node('storage-notice');
  if(!binding.open&&!message.hidden){message.tabIndex=-1;bring(message);}
}
function canEdit(){
  if(canCommit())return true;
  announceRejectedWrite();
  return false;
}
function commit(next){
  if(!canEdit())return false;
  if(!io.save(next)){
    writeFailure=true;
    if(io.conflict){writerPause=true;editPermissions();}
    announceRejectedWrite();
    return false;
  }
  book=io.state;writeFailure=false;
  confirmStore();
  return true;
}
function writableDay(){
  const done=book.work[date],work={...book.work};
  if(done)work[date]={...done,rated:[...done.rated]};
  return {...book,days:{...book.days},work};
}
function readLatest(force=false){
  if(!force&&!io.inspect().changed)return true;
  const hadChanges=io.inspect().changed,priorPersona=book.persona;
  const next=io.reload();
  if(!next)return false;
  date=X.dateKey();
  book=forDay(next);
  if(hadChanges){
    dismissCandidate();secret.value='';freeLink();flashStatus('');
    // Keep what the reader is typing. Obsolete resources and recalled details must not be reused.
    silence();clearOffer();resetResult();revealed=false;target=null;inputWord=null;chosen=shown='';
    say('learning-note','');
    if(node('keepsake').open)node('keepsake').close();
    if(binding.open){
      node('pref-persona').value=book.persona;node('pref-art').value=book.visualMode;
      node('pref-exam').value=book.exam;node('pref-target').value=book.target;
    }
    selectedLeaf=null;
    if(!locked){if(priorPersona!==book.persona)greet();else refreshGreeting();paint();landscape();}
  }
  return true;
}
function writerPhase(phase){
  if(phase==='closed')return;
  try{
    if(phase==='owner'||phase==='fallback'){
      writerPause=false;writeFailure=!readLatest(true);
    }
    confirmStore();editPermissions();
  }catch{
    writerPause=true;
    try{confirmStore();editPermissions();}catch{}
  }
}
let stage=null,expression='focus',scene='',dayPhase='';
function landscape(mood=expression,story=scene){
  expression=mood;scene=story;
  dayPhase=describeDay();
  const host=document.body.dataset;
  host.time=dayPhase;host.motion=noMotion()?'off':'on';
  node('paper-date').dateTime=date;
  say('date-label',date.substring(5).replace('-',' / '));
  say('weekday','周'+'日一二三四五六'[new Date(date+'T12:00:00').getDay()]);
  say('period-tag',({morning:'清晨',afternoon:'午后',evening:'黄昏',night:'夜读'})[dayPhase]);
  say('desk-title','世界树');
  reflectTree();
  const options={
    persona:book.persona,mode:book.visualMode,period:dayPhase,mood,sceneId:story,
    stage:X.stateOf(book).R,rest:book.rest,restricted:locked,motion:!noMotion(),
    todayWords:marked().slice(),goal:book.target,openWord:peek
  };
  if(stage) stage.set(options);
  else if(window.XiaoyaVisual) stage=window.XiaoyaVisual.mount(node('pet-art'),options);
}
reduced.addEventListener?.('change',()=>landscape());
/* 每个播放动作有独立序号；一个未完成的旧播放不能接管新页面。 */
let voiceJob=0,disc=null,spoken=null;
function resetDisc(){
  if(!disc)return;
  disc.dataset.playing='false';
  disc.textContent='播放听力材料';
  selectState(disc,false);
  disc=null;
}
window.addEventListener('xy-audio-end',event=>{
  const failed=event.detail?.reason==='media-error'?disc?.nextElementSibling:null;
  resetDisc();window.GreenhouseAudio?.setListening(false);
  if(failed?.getAttribute('role')==='status')failed.textContent='此设备未能播放，可展开听力原文。';
});
function silence(){
  voiceJob++;window.GreenhouseAudio?.setListening(false);
  resetDisc();
  if(spoken){spoken.onend=null;spoken.onerror=null;spoken.onstart=null;spoken=null;}
  window.speechSynthesis?.cancel();
  sound.stopPronunciation();
  say('audio-status','');
}
async function pronounce(){
  if(locked||!displayed||book.rest||newDate())return;
  silence();
  const turn=voiceJob,word=displayed;window.GreenhouseAudio?.setListening(true);
  const note=text=>{if(turn===voiceJob)say('audio-status',text)};
  const useClip=async()=>{
    if(turn!==voiceJob)return;
    let heard=false;
    try{heard=await sound.playPronunciation(word.word)}catch{}
    if(!heard&&turn===voiceJob)window.GreenhouseAudio?.setListening(false);
    note(heard?'内置离线发音':word.unverified?'暂无离线读音，原注待核。':
      word.reference?(word.ipa?'暂无离线读音，可参考词典原注。':'暂无离线读音，词典未附音标。'):
      word.ipa?'此设备暂无离线语音，可以先看音标。':'此词还没有离线读音或音标。');
  };
  const service=window.speechSynthesis;
  const selected=service?.getVoices().find(v=>v.localService&&/^en(?:[-_]|$)/i.test(v.lang));
  note('正在准备发音…');
  if(!selected||!window.SpeechSynthesisUtterance){await useClip();return;}
  const u=new SpeechSynthesisUtterance(word.word);
  spoken=u;u.voice=selected;u.lang=selected.lang;
  u.onstart=()=>note('本机英语语音');
  u.onerror=useClip;u.onend=()=>{if(turn===voiceJob)window.GreenhouseAudio?.setListening(false)};
  try{service.speak(u)}catch{await useClip()}
}
async function listenTo(item,button,hint){
  if(locked||newDate())return;
  const toggled=disc===button;
  silence();
  if(toggled){hint.textContent='已停止。';return;}
  const turn=voiceJob;
  window.GreenhouseAudio?.setListening(true);disc=button;hint.textContent='正在打开录音…';
  let ok=false;
  try{ok=await sound.playListening(item.id)}catch{}
  if(turn!==voiceJob||button!==disc)return;
  if(!ok){resetDisc();window.GreenhouseAudio?.setListening(false);hint.textContent='这个浏览器暂时无法播放，请展开听力原文。';return;}
  button.dataset.playing='true';
  selectState(button,true);
  button.textContent='停止播放';
  hint.textContent='本地合成录音 · 可重复收听';
}
/* 真实词卡与窗台成长；只有评分动作写入复习记录。 */
let displayed=null,inputWord=null,revealed=false,cardEffect=0,drag=null,swiped=false;
const paper=node('word-card');
function pick(){
  if(book.rest)return null;
  if(inputWord&&inLevel(inputWord,book.level))return inputWord;
  const available=entry=>inLevel(entry,book.level);
  let candidate=null,minimum=Infinity;
  const now=Date.now();
  for(const [word,review] of Object.entries(book.cards)){
    const entry=lookup.get(word);
    if(review.due<=now&&review.due<minimum&&available(entry)){
      candidate=entry;minimum=review.due;
    }
  }
  if(candidate||marked().length>=book.target)return candidate;
  for(const item of lookup.values())if(available(item)&&!has(book.cards,item.word))return item;
  return null;
}
function nextVisit(when){
  const delay=(when-Date.now())/60000;
  if(delay<=0)return '可以复习了';
  if(delay<90)return '约 '+Math.max(1,Math.round(delay))+' 分钟后复习';
  if(delay<720)return '约 '+Math.round(delay/60)+' 小时后复习';
  return X.dateKey(when).slice(5).replace('-',' 月 ')+' 日复习';
}
function makeShelf(target){
  target.replaceChildren();
  for(const word of marked()){
    if(!lookup.has(word))continue;
    const leaf=action(word,()=>peek(word));
    leaf.dataset.word=word;leaf.lang='en';
    leaf.setAttribute('aria-label','回看 '+word);
    target.append(leaf);
  }
}
function garden(){
  reflectTree();
  const length=marked().length;
  say('progress',length+' / '+book.target+' 张');
  const track=node('progress-track');
  track.max=book.target;track.value=Math.min(length,book.target);
  say('sprout-count','今日词苗 · '+length);
  node('leaf-progress').hidden=!length;
  makeShelf(one('#leaf-progress .leaf-shelf'));
}
function peek(word){
  if(newDate()||locked||!marked().includes(word)||!lookup.has(word))return;
  const info=lookup.get(word);
  say('leaf-name',word);
  say('leaf-meaning',info.meaning);
  const line=node('leaf-example');
  line.hidden=!info.example;
  line.replaceChildren(put('p',info.example),put('p',info.translation));
  say('leaf-due',nextVisit(book.cards[word].due));
  node('keepsake').showModal();
}
listen('leaf-close','click',()=>node('keepsake').close());
function effect(kind){
  clearTimeout(cardEffect);
  delete paper.dataset.turn;
  if(noMotion()||!kind)return;
  paper.dataset.turn=kind;
  cardEffect=setTimeout(()=>{delete paper.dataset.turn},300);
}
function face(){
  paper.dataset.side=revealed?'back':'front';
  node('word-front').hidden=revealed;
  node('word-back').hidden=!revealed;
}
function pageCard(){
  const choice=pick();
  if(choice!==displayed){revealed=false;say('audio-status','');}
  displayed=choice;
  garden();
  say('rest-toggle',book.rest?'恢复学习':'今天休息');
  each('[data-level]',el=>selectState(el,Number(el.dataset.level)===book.level));
  paper.hidden=!choice;
  node('word-end').hidden=!!choice;
  if(!choice){
    const done=marked().length>=book.target;
    say('end-title',book.rest?'今天让温室歇一歇。':done?'今天的词苗种好了。':'这一级的词卡翻完了。');
    say('end-note',book.rest?'以前的记录还在。':done?'可以回看窗台上的词，或者用它写一句话。':'下次有到期的词，会先出现在这里。');
    say('end-action',book.rest?'恢复学习':'写个句子');
    return;
  }
  const entry=choice.word,again=has(book.cards,entry);
  say('word',entry);
  say('word-tag',(again?'复习 · ':'')+sourceOf(choice));
  say('word-index','CET '+book.level);
  say('ipa',pronunciation(choice));
  say('meaning',choice.meaning);
  showSenses(choice);
  say('collocation',choice.collocation||'');
  node('collocation').hidden=!choice.collocation;
  node('example-box').hidden=!choice.example;
  say('example',choice.example||'');
  say('translation',choice.translation||'');
  face();
}
function flip(event){
  if(newDate()||locked||book.rest||!displayed||revealed)return;
  revealed=true;
  face();effect();void window.GreenhouseAudio?.play('flip',event);
  // 不抢键盘焦点以外的控件；背面出现在窄屏时让四个档位同时可见。
  const first=one('[data-grade="1"]');
  const group=one('.memory-grades');
  first.focus({preventScroll:true});
  // 量平放后的真实按键，透视中的临时外框不能参与滚动计算。
  const overflow=group.getBoundingClientRect().bottom-innerHeight+16;
  if(overflow>0)window.scrollBy({top:Math.ceil(overflow),behavior:'instant'});
  effect('flip');
}
function grade(value,event){
  if(locked||newDate()||!revealed||!displayed||book.rest||!canEdit())return;
  const time=Date.now(),prior=displayed,key=prior.word;
  const after=X.review(has(book.cards,key)?book.cards[key]:null,value,time);
  const next=writableDay();next.cards={...book.cards,[key]:after};
  X.updateStudy(next,'study',time,key);
  if(!commit(next))return;
  // 打分后词卡会收短。仅拦住浏览器判为同一双击、且原地落到词典标题的第二击。
  const {pointerType,clientX,clientY}=event;
  if(event.type==='click'&&event.detail===1&&pointerType){
    document.addEventListener('click',e=>{
      if(e.detail===2&&e.pointerType===pointerType&&e.clientX===clientX&&e.clientY===clientY&&
        e.target.closest('#dictionary > summary'))e.preventDefault();
    },{capture:true,once:true});
  }
  revealed=false;
  inputWord=null;
  silence();
  if(prior.example&&!node('sentence-input').value)target=prior;
  pageCard();
  effect();void window.GreenhouseAudio?.play('plant',event);
  landscape(value>2?'celebrate':'focus','');
  // 词苗紧贴当前卡落下，继续记词时不回卷整页；点小苗才能回看。
  const leaf=action('',()=>peek(key),'quiet');
  leaf.id='seed-recall';
  leaf.setAttribute('aria-label','回看 '+key+'，'+nextVisit(after.due));
  leaf.append(node('tiny-sprout').content.cloneNode(true),put('span','回看 '+key+' · '+nextVisit(after.due)));
  node('learning-note').replaceChildren(leaf);
  node(displayed?'word-reveal':'end-action').focus({preventScroll:true});
  if(displayed)effect('next');
  treePick(key);refreshGreeting();
}
listen('word-speak','click',pronounce);
listen('word-reveal','click',flip);
each('[data-grade]',b=>b.addEventListener('click',e=>grade(+b.dataset.grade,e)));
const overControl=e=>e.target.closest('button, a, input, select, textarea, summary');
paper.addEventListener('click',e=>{
  if(!overControl(e)&&!swiped&&!window.getSelection()?.toString())flip(e);
});
paper.addEventListener('pointerdown',e=>{
  swiped=false;drag=null;
  if(e.isPrimary&&e.button===0&&!overControl(e)&&!revealed)drag={x:e.clientX,y:e.clientY,id:e.pointerId};
});
paper.addEventListener('pointercancel',()=>{drag=null});
paper.addEventListener('pointerup',e=>{
  const start=drag;drag=null;
  if(!start||e.pointerId!==start.id)return;
  const dx=Math.abs(e.clientX-start.x);
  if(dx>=36&&dx>Math.abs(e.clientY-start.y)*1.7){swiped=true;flip(e);}
});
document.addEventListener('keydown',e=>{
  if(e.repeat&&['Enter',' '].includes(e.key)&&e.target.closest('#word-card button'))e.preventDefault();
  if(locked||active!=='today'||document.querySelector('dialog[open]')||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
  if(e.target.closest('input,textarea,select,summary,a,[contenteditable],form,details'))return;
  if(!revealed&&[' ','Enter'].includes(e.key)&&!overControl(e)&&e.target===document.body){e.preventDefault();flip(e);}
  if(revealed&&/^[1-4]$/.test(e.key)&&e.target.closest('#word-card')){e.preventDefault();grade(Number(e.key),e);}
});
function pickFromShelf(entry){
  if(locked||newDate()||book.rest)return;
  if(!inLevel(entry,book.level)){
    switchLevel(book.level===4?6:4);
    if(!inLevel(entry,book.level))return;
  }
  silence();node('dictionary').open=false;inputWord=entry;revealed=false;
  changePage('today');
  bring(node('word-reveal'));
}
function restOrResume(){
  if(locked||newDate()||!canEdit())return;
  const next=writableDay();next.rest=!book.rest;
  if(next.rest)X.updateStudy(next,'rest',Date.now());
  if(!commit(next))return;
  selectedLeaf=null;silence();clearOffer();resetResult();
  inputWord=null;revealed=false;
  say('learning-note',book.rest?(book.days[date]==='study'?'已学过的词都留好了。':'今天休息，不计入学习。'):'回到词卡。');
  paint();landscape(book.rest?'comfort':'focus','');refreshGreeting();
}
listen('rest-toggle','click',restOrResume);
listen('end-action','click',()=>book.rest?restOrResume():changePage('sentence',true));
/* 词典只负责查询。浏览和查看详情不会替用户作评分。 */
let matches=[],rowIndex=0;
const pageSize=12;
function drawRows(){
  const list=node('dictionary-results');
  list.replaceChildren();
  const rows=matches.slice(rowIndex,rowIndex+pageSize);
  const query=normalize(node('dictionary-query').value);
  for(const item of rows){
    const li=put('li'),head=put('div'),label=put('strong',item.word);label.lang='en';
    const other=query&&!item.word.includes(query)&&!normalize(item.meaning).includes(query)
      ?dictionaryNotes.get(item)?.senses.find(text=>normalize(text).includes(query)):null;
    head.append(label,put('small',other?'词典补充 · '+other:item.meaning),put('small',pronunciation(item)+' · '+sourceOf(item)));
    const add=action('学这个',()=>pickFromShelf(item));add.disabled=book.rest;
    li.append(head,add);list.append(li);
  }
  const controls=node('lookup-controls');
  controls.replaceChildren();
  if(!rows.length){
    controls.append(action('清除搜索',()=>{node('dictionary-query').value='';search();node('dictionary-query').focus()}));
    say('dictionary-count','这本词典里还没有这个词。');
    return;
  }
  const q=node('dictionary-query').value.trim();
  say('dictionary-count',(q?'找到 ':'共 ')+matches.length+' 条，显示 '+(rowIndex+1)+'–'+(rowIndex+rows.length)+'。');
  if(matches.length>pageSize){
    const jump=step=>{rowIndex+=step*pageSize;drawRows();list.scrollTop=0;bring(node('dictionary-count'))};
    const last=action('上一页',()=>jump(-1)),next=action('下一页',()=>jump(1));
    last.disabled=rowIndex===0;next.disabled=rowIndex+pageSize>=matches.length;
    controls.append(last,next);
  }
}
function search(){
  const q=normalize(node('dictionary-query').value),piles=[[],[],[],[]];
  for(const [k,item] of lookup){
    if(k===q)piles[0].push(item);
    else if(k.startsWith(q))piles[1].push(item);
    else if(k.includes(q))piles[2].push(item);
    else if((dictionaryNotes.get(item)?.search??normalize(item.meaning)).includes(q))piles[3].push(item);
  }
  matches=piles.flat();rowIndex=0;drawRows();
}
listen('dictionary','toggle',()=>{if(node('dictionary').open)search()});
listen('dictionary-query','input',search);
async function reference(){
  let rows=[];
  try{rows=await sound.getVocabulary()}catch{}
  for(const [mask,head,ipa,meaning,extra=[]] of rows||[]){
    const word=normalize(head);
    const bits=Number(mask);
    if(!/^[a-z][a-z'-]{0,39}$/.test(word)||!meaning||![1,2,3].includes(bits))continue;
    const prior=lookup.get(word);
    if(prior){
      if(!prior.reference){
        extraLevels.set(prior,(extraLevels.get(prior)||0)|bits);
        addSenses(prior,[meaning,...extra].filter(text=>text!==prior.meaning));
      }
      continue;
    }
    // This source uses a legacy transcription. Don't guess missing or damaged symbols.
    const unverified=/[\\^?@]/.test(ipa);
    const item={word,ipa:unverified?'':ipa,unverified,meaning,mask:bits,reference:true};
    addSenses(item,extra);
    lookup.set(word,item);
  }
  say('dictionary-note',lookup.size+' 词');
  if(node('dictionary').open)search();
  reflectTree();
  if(!revealed&&!inputWord&&lookup.size>content.words.length&&active==='today'){pageCard();landscape()}
}
/* 写一句：词形核对与实际语义分开，不把命中单词当整句得分。 */
let target=null,guided=false;
const linesForLevel=()=>content.words.filter(w=>w.example&&inLevel(w,book.level));
function resetResult(){
  node('sentence-cue').hidden=true;
  node('sentence-feedback').hidden=true;
  node('sentence-feedback').replaceChildren();
}
function writing(){
  const pool=linesForLevel();
  if(!pool.includes(target)){
    const reviewed=marked().map(w=>lookup.get(w)).filter(entry=>pool.includes(entry));
    target=reviewed.at(-1)||(pool.includes(displayed)?displayed:pool[0]);
    resetResult();
  }
  const blocked=book.rest||!target;
  say('sentence-word',target?.word||'暂无原创例句');
  selectState(node('free-mode'),!guided);
  selectState(node('guided-mode'),guided);
  node('guided-copy').hidden=!guided||!target;
  say('guided-copy',target?.translation?'译成英文：'+target.translation:'');
  each('#sentence-form textarea,#sentence-form button,#sentence-change,.writing-mode button',el=>{el.disabled=blocked});
  node('sentence-submit').disabled=blocked||!canCommit();
  if(blocked){
    resetResult();
    say('sentence-feedback',book.rest?'正在休息。想练习时，在今日词卡恢复学习。':'这个级别还没有练习词。');
    node('sentence-feedback').hidden=false;
  }
}
function startLine(mode){
  if(locked||book.rest||newDate())return;
  if(mode==='another'){
    const pool=linesForLevel();
    target=pool[(pool.indexOf(target)+1)%pool.length];
  }else if(guided===mode)return;
  else guided=mode;
  clearDraft('sentence');resetResult();writing();
  if(mode==='another')node('sentence-input').focus();
}
listen('free-mode','click',()=>startLine(false));
listen('guided-mode','click',()=>startLine(true));
listen('sentence-change','click',()=>startLine('another'));
listen('sentence-input','input',resetResult);
listen('sentence-cue','click',()=>{
  const msg=node('sentence-feedback');
  if(msg.hidden||locked)return;
  msg.focus({preventScroll:true});
  (msg.offsetHeight>innerHeight*.84?msg.firstElementChild:msg).scrollIntoView({block:'nearest',behavior:'instant'});
});
form('sentence-form',()=>{
  if(locked||book.rest||!target)return;
  const raw=checkedDraft('sentence');
  if(!raw||newDate()||!canEdit())return;
  const check=X.sentence(raw,target.word),notes=[...check.issues];
  const other=check.near!==target.word&&lookup.has(check.near)?check.near:null;
  const verified=check.hit&&check.lengthOK&&!check.issues.length&&!check.pendingSpelling;
  let badge='有处可调整',lead='再试着改一处。';
  if(verified){
    badge='用上目标词';lead='句子里找到了 '+target.word+'。';
    if(!book.work[date]?.sentences){
      const next=writableDay(),task=next.work[date]??(next.work[date]={rated:[],sentences:0});
      task.sentences=1;X.updateStudy(next,'study');
      if(!commit(next))return;
    }
    notes.push('已核对用词和常见句式。再读一遍，看看意思对不对。');
  }else if(!check.hit&&other){
    notes.unshift('「'+other+'」是另一个词。这次的目标词是 '+target.word+'。');
  }else if(check.pendingSpelling){
    badge='词形待核';lead='这个词形还需要核对。';
    notes.unshift('先不计入进度。可以对照例句里的 '+target.word+'。');
  }else if(!check.hit)notes.unshift('试试把 '+target.word+' 放进句子里。');
  if(!check.lengthOK)notes.push('写满四个英文单词，让句子说完一件事。');
  if(guided)notes.push('一种参考译法：'+target.example,'这里只核对用词，不给翻译打分。');
  const detail=node('sentence-feedback'),cue=node('sentence-cue');
  cue.textContent=badge+' ↓';cue.setAttribute('aria-label',badge+'，查看详细反馈');
  detail.replaceChildren(put('strong',lead),...notes.map(v=>put('p',v)));
  cue.dataset.kind=detail.dataset.kind=verified?'ok':'review';
  cue.hidden=detail.hidden=false;
});
/* 练习册；即时核对选择题，开放题只给原稿与要点。 */
const names={listening:'听力',reading:'阅读',translation:'翻译',writing:'写作',speaking:'口语'};
const byLevel=()=>tests.filter(t=>Number(t.level)===book.level);
const itemName=item=>names[item.type]+' · '+item.title;
const hasTranscript=item=>item?.type==='listening'&&!!item.transcript;
const canPlay=item=>window.XY_RECOVERY_CAPS?.listening===true&&item?.type==='listening'&&item.transcript&&content.listeningIDs?.[item.id];
let chosen='',shown='';
function fold(title,...contents){
  const entry=put('details');entry.append(put('summary',title),...contents);return entry;
}
function paperTest(){
  const options=byLevel(),q=options.find(x=>x.id===chosen)||options[0];
  const picker=node('practice-select'),work=node('practice-work');
  if(!q){picker.disabled=true;work.replaceChildren(put('p','当前级别没有可用练习。'));return;}
  if(shown===q.id)return;
  chosen=shown=q.id;
  picker.disabled=false;
  picker.replaceChildren(...options.map(item=>new Option(itemName(item),item.id)));
  picker.value=chosen;
  work.replaceChildren();
  if(q.transcript){
    const hint=put('p','离线合成录音 · 点按播放','hint');
    hint.setAttribute('role','status');
    if(canPlay(q)){
      const button=action('播放听力材料',()=>listenTo(q,button,hint),'player');
      button.dataset.playing='false';selectState(button,false);
      work.append(button);
    }else hint.textContent='公开版不附录音，可展开听力原文。';
    work.append(hint,fold('听力原文',put('p',q.transcript,'passage')));
  }
  if(q.passage)work.append(put('p',q.passage,'passage'));
  work.append(put('p',q.prompt,'prompt'));
  if(Array.isArray(q.options)&&Number.isInteger(q.answerIndex)){
    const choices=put('div','','letter-presets'),result=put('p','','callout');
    let selected=-1;
    result.hidden=true;result.setAttribute('role','status');
    q.options.forEach((v,i)=>{
      const b=action(v,()=>{
        selected=i;result.hidden=true;
        for(const current of choices.children)selectState(current,current===b);
      });
      selectState(b,false);choices.append(b);
    });
    const verify=action('核对答案',()=>{
      result.textContent=selected<0?'先选一个答案。':
        (selected===q.answerIndex?'选对了。':'参考答案：'+q.options[q.answerIndex]+'。')+(q.explanation||'');
      result.hidden=false;result.scrollIntoView({block:'nearest',behavior:'instant'});
    },'primary');
    work.append(choices,verify,result);
  }else{
    const trial=put('textarea');trial.rows=3;trial.maxLength=1200;
    trial.placeholder='可以先写，再打开下面的参考。';
    trial.autocomplete='off';trial.setAttribute('aria-label','你的专项练习作答');
    const criteria=put('ul');
    for(const line of q.rubric||[])criteria.append(put('li',line));
    work.append(trial,fold('看参考与要点',put('p',q.reference),criteria));
  }
}
listen('practice-select','change',e=>{
  if(newDate())return;
  silence();chosen=e.target.value;paperTest();
});
function diary(){
  const days=Object.values(book.days).filter(x=>x==='study').length;
  const figures=[['学习天数',days],['连续学习',X.streak(book.days,date)],['见过的词',Object.keys(book.cards).length]];
  node('metrics').replaceChildren(...figures.map(([s,n])=>{
    const cell=put('div');cell.append(put('dt',s),put('dd',String(n)));return cell;
  }));
  const week=node('week');week.replaceChildren();
  for(let ago=6;ago>=0;ago--){
    const key=X.dayShift(date,-ago),status=book.days[key]||'empty',cell=put('li');
    cell.dataset.day=status;
    cell.setAttribute('aria-label',key+' '+(status==='study'?'已学习':status==='rest'?'休息':'没有学习记录'));
    cell.append(put('span',key.slice(5).replace('-','/')),put('b',status==='study'?'❧':status==='rest'?'●':'·'));
    week.append(cell);
  }
  makeShelf(node('all-leaves'));
  if(!marked().length)say('all-leaves',book.rest?'今天在休息。':'今天还没留下词苗。');
  const due=Object.entries(book.cards).filter(([key,r])=>lookup.has(key)&&(r.lapses||r.due<=Date.now()));
  const weak=node('weak-words');weak.replaceChildren();
  for(const [k] of due.sort((a,b)=>a[1].due-b[1].due).slice(0,12)){
    const b=action(k,()=>pickFromShelf(lookup.get(k)));b.disabled=book.rest;weak.append(b);
  }
  if(!due.length)weak.append(put('p','还没有到期或曾经忘记的词。','hint'));
}
/* 一页一入口；保留正在编辑的正文，但离页即停止声音。 */
function paint(){
  if(locked)return;
  for(const slug of pages){
    const current=active===slug,b=node('tab-'+slug);
    node('panel-'+slug).hidden=!current;
    b.setAttribute('aria-selected',String(current));
    b.tabIndex=current?0:-1;
  }
  each('[data-level]',b=>selectState(b,+b.dataset.level===book.level));
  if(active==='today'){
    pageCard();if(node('dictionary').open)drawRows();
  }else if(active==='sentence')writing();
  else if(active==='practice')paperTest();
  else diary();
  editPermissions();
}
function changePage(value,focus=false){
  if(locked||!pages.includes(value))return;
  if(active!==value){silence();clearOffer();active=value;}
  paint();
  if(focus)bring(node('tab-'+active));
}
function switchLevel(n){
  if(locked||book.level===n||newDate()||!canEdit()||!commit({...book,level:n}))return;
  selectedLeaf=null;silence();clearOffer();
  inputWord=null;revealed=false;target=null;chosen=shown='';
  clearDraft('sentence');
  say('learning-note','');resetResult();
  paint();
}
each('[data-level]',el=>el.addEventListener('click',()=>switchLevel(+el.dataset.level)));
each('[data-tab]',el=>el.addEventListener('click',()=>changePage(el.dataset.tab)));
node('leaves').addEventListener('keydown',event=>{
  const idx=pages.indexOf(active),which=({Home:0,End:pages.length-1,ArrowLeft:(idx+pages.length-1)%pages.length,ArrowRight:(idx+1)%pages.length})[event.key];
  if(Number.isInteger(which)){
    event.preventDefault();changePage(pages[which],true);
  }
});
one('.goto-window').addEventListener('click',ev=>{ev.preventDefault();treeHomeSpeech(ev.currentTarget)});
one('.goto-book').addEventListener('click',ev=>{
  selectedLeaf=null;clearOffer();
  ev.preventDefault();
  if(treeDialog.open){
    undockTreeChat();treeBody.scrollTop=treeChatOrigin||0;node('world-dialog-talk').focus({preventScroll:true});return;
  }
  if(treeChatReturn){
    const origin=treeChatReturn;treeChatReturn=null;delete treeChat.dataset.treeReturn;
    origin.opener?.focus({preventScroll:true});window.scrollTo({left:origin.x,top:origin.y,behavior:'instant'});return;
  }
  bring(node('tab-'+active),'start');
});
/* 同一条对话只能有一个当前入口。停下、换人或换级后，旧按钮失效。 */
let turnId=0;
function clearOffer(){
  turnId++;node('chat-action').replaceChildren();node('chat-action').hidden=true;
}
function letter(text,who='partner'){
  const feed=node('chat-feed'),line=put('p',text);
  line.dataset.speaker=who;feed.append(line);
  while(feed.childElementCount>16)feed.firstElementChild.remove();
  feed.scrollTop=feed.scrollHeight;
}
/* 一轮只保留已验证的词典 ID、另一个词典 ID 或已就绪练习 ID 和动作枚举。
 * 从不放到 book、备份或 Worker。关闭树、清空、明确停止和安全抢占都撤销上下文。 */
let selectedLeaf=null;
function treePick(word){
 selectedLeaf=!locked&&!book.rest&&lookup.has(word)&&has(book.cards,word)?{op:'picked',word:lookup.get(word).word}:null;
}
function treeFollow(text,reply){
 const state=selectedLeaf;
 const key=state?.word,entry=lookup.get(key);
 const another=/^(?:那|还有|那换|换|再来|来|能不能再来)?(?:另外一?|另一个|另一|下一个|下一|再一|一个)(?:个|篇|句|段|题|点|词|个词|个单词|种|道|个例子|个例句)?(?:呢|吧|吗|怎么样|怎么说|怎么用)?$/.test(text);
 const that=/^(?:那|那么|说说|还有)?(?:它|这个|这个词|刚刚那个|刚才那个|第一个|第二个)(?:呢|呀|怎么用|是什么意思)?$/.test(text);
 const resume=/^(?:我想|我|可以|现在|可以帮我|请|那就)?(?:恢复学习|继续学习|恢复练习|回到学习|我想继续|从刚才继续|回到刚才|继续刚才的练习|继续|再来一次|再来一遍|再听一遍|再听一次|再读一次)(?:吧|吗|了)?$/.test(text);
 if(/^(?:请|我想|今天|现在|我们|先|就)?(?:暂停|停止|不想继续|停一下|先等等|先停停|停|结束|别问|打住|不聊了|不学了|先这样|不用了)(?:吧|了|一下|到这里)?$/.test(text)){
   selectedLeaf=null;return {...reply('pause','quiet','好，就到这里。'),id:'boundary.rest-stop'};
 }
 if(book.rest){
   return resume?{...reply('resume','calm'),resumeStudy:true}:null;
 }
 if(state?.task&&(another||that||resume||/^(?:再来一段|换一段|再听一段|换一篇|再来一篇|重听|接着来|接着呢)$/.test(text))){
   const items=byLevel().filter(x=>state.op==='listen'?hasTranscript(x):x.type===state.op&&(x.type!=='reading'||x.passage?.trim()));
   const where=items.findIndex(x=>x.id===state.task);
   if(where<0){selectedLeaf=null;return reply('missing','calm','当前级别找不到刚才那份材料。可以说「听一句」或「读一篇」。');}
   const change=another||/^(?:换|再来一|再听一段)/.test(text)&&!resume;
   if(change&&items.length===1)return reply('only','calm','这个级别只有这份材料。可以说「再来一次」重看，或换一种练习。');
   const item=items[(where+(change?1:0))%items.length];
   return {...reply('again','calm'),id:'boundary.'+state.op,treeAction:state.op,task:item.id};
 }
 if(state?.op==='chat'&&resume)return reply('chat','calm','刚才那只松鼠又回来了。它把叶子扶正，还在门前摆了块小石头。');
 if(resume){
   if(state?.word&&entry)return wordReply(entry,'meaning',state.alt);
   return {...reply('words','calm'),id:'boundary.words',wordIntent:true};
 }
 const pair=text.match(/^(?:请|帮我|我|想|说说|比较|解释|比较一下|区分|分辨|怎么区分|如何区分|分不清|辨析|我分不清|我总是分不清|我总是搞混){0,3}\s*([a-z][a-z'-]{0,39})\s*(?:和|与|跟|还是|、|\/|vs\.?|and)\s*([a-z][a-z'-]{0,39})\s*(?:的|怎么|如何|哪里|有|什么|啥|又|不一样|哪里不同|差别|差异|老是|我|总是|总|老|还是|会|有什么|区别|不同|区分|辨别|分不清|搞混|搞反|记混|弄混|混|分辨|用|了|呢|呀|啊|吧){0,8}$/);
 if(pair){
   const a=lookup.get(pair[1]),b=lookup.get(pair[2]);
   if(!a||!b||a===b){selectedLeaf=null;return reply('pair-missing','calm','还没查到两个不同的词。可以在词典里确认一下拼写。');}
   selectedLeaf={op:'pair',word:a.word,alt:b.word};
   return reply('pair','calm',[a,b].map(x=>x.word+' · '+x.meaning+(x.collocation?'（'+x.collocation+'）':'')).join('\n'),'先说 '+a.word+'。想看用法可以说「举个例子」，问「另一个呢」就换到 '+b.word+'。');
 }
 const single=text.match(/^(?:(?:请|帮我|查一下|查查|查|看看|解释一下|解释|我想知道|告诉我|说说|说一下|请教一下){0,3})\s*([a-z][a-z'-]{0,39})\s*(?:这个词|的)?(什么意思|是什么意思|意思|释义|的意思|怎么用|举个例子|怎么读|的例句|例句|呢)$/);
 if(single){
   const item=lookup.get(single[1]);
   if(!item){selectedLeaf=null;return reply('missing','calm','本机词典里还没查到这个词。');}
   return wordReply(item,/例|用/.test(single[2])?'example':/读/.test(single[2])?'ipa':'meaning',key!==item.word&&entry?key:state?.alt);
 }
 const want=/^(?:那|再|可以|能不能|能|请|给我|帮我|再来|给|来|看看|换|告诉我|说说|讲讲|我想看|有没有|能否|能再|给|来个|举|举一个){0,5}(?:刚才|刚刚|那|这|个|它|一|片|词|叶|的|树|子|选中|选了|我点|点过|单){0,14}(例子|例句|举例|举例子|举个例子|举个例句|举一个例子|举一个例句|用法|造句|怎么用|怎么造句|搭配|读音|音标|怎么读|其他意思|别的意思|次义|其他含义|第二个意思|另一种意思|其他词义|别的词义|其他的意思|还有什么含义|还有什么意思|还有别的意思|还有什么别的意思|有没有别的意思|什么时候再复习|什么时候复习|下次什么时候复习|什么时候该复习|哪天复习|下次复习时间|什么时候复习它|什么时候要复习|释义|什么意思|是什么意思|意思|含义)(?:呢|吗|吧|呀|啊|看看)?$/.exec(text);
 if(state?.op==='chat'&&/^(?:那|然后|后来|接下来|接着|还有|再说|再讲|给我|说点|再来|它|会|怎么样|是什么|一个|另一个|别的|继续|呢|啊|呀|吧|吗|个|一个呢|可以|再|了|怎么了|听|故事|举个例子|例子|比如|还有什么){1,7}$/.test(text)){
   return reply('chat','calm','树下还有张小板凳。天一凉，松鼠就来这里捧着松果晒太阳。');
 }
 if(!another&&!that&&!want)return null;
 if(!entry)return reply('empty','calm',another||that?'刚才指的是哪个词，还是哪段练习？':'请先选一片词叶，或告诉我想查哪个英文词。');
 const alternate=lookup.get(state.alt);
 if((another||text==='第二个呢')&&alternate)return wordReply(alternate,state.op==='example'?'example':'meaning',key);
 const op=another||/其他|次义|第二个|另一种|别的|还有/.test(text)?'sense':
   /例句|举例|例子|用法|怎么用|造句/.test(text)?'example':
   /读音|音标|怎么读/.test(text)?'ipa':/搭配/.test(text)?'collocation':/复习/.test(text)?'due':'meaning';
 return wordReply(entry,op,state.alt);
 function wordReply(item,op,alt){
   const w=item.word;
   selectedLeaf={word:w,op,...(alt&&lookup.has(alt)&&w!==alt?{alt}:{})};
   const line=t=>reply(op,'calm',w+' · '+t);
   if(op==='example')return item.example?line(item.example+(item.translation?'\n'+item.translation:'')):line('这条词典释义没有配套例句。'+item.meaning);
   if(op==='ipa')return line(pronunciation(item));
   if(op==='collocation')return line(item.collocation||'这条词典释义没有配套搭配。');
   if(op==='due')return line(has(book.cards,w)?nextVisit(book.cards[w].due)+'。':'还没给这个词做过学习标记，暂时没有复习日期。');
   if(op==='sense'){
     const list=item.meaning.split(/[；;]/).map(t=>t.trim()).filter(Boolean);
     const more=list.slice(1).concat(dictionaryNotes.get(item)?.senses??[]).filter(t=>t!==list[0]&&t!==item.meaning);
     return line(more.length?'词典补充：'+more.slice(0,2).join('；'):'这条词典记录没有列出其他含义。');
   }
   return line(item.meaning+'\n'+(item.example?'还可以问我「举个例句」。':'也可以问我「还有别的意思吗」。'));
 }
}
function offerResume(){
  const stamp=turnId;
  letter('今天还在休息。点一下「恢复学习」就能回到词卡。');
  const btn=action('恢复学习',()=>{
    if(stamp!==turnId||locked||newDate()||!book.rest)return;
    clearOffer();
    if(treeDialog.open){treeDialog.close();teardownTree(false)}
    restOrResume();
    if(!book.rest)changePage('today',true);
  });
  node('chat-action').replaceChildren(btn);node('chat-action').hidden=false;
}

/* 仅在前一节明确搁置旧任务、末节明确请求某个动作时改变路线。 */
function switchSection(text,reply){
 if(!text||text.length>100||/[“”‘’「」『』"'《》]|(?:英文怎么|用英语|怎么说|引用|原话|例如|比如|举例|假设|假如|如果|万一|要是|朋友|同事|同桌|同学|老师|舍友|室友|小说|故事里|台词|他说|他想|她|昨天|明天|改天|以前|想过|刚才说|别人|最近)/.test(text))return null;
 const verbs=/(?:先|暂时)?(?:不想|不做|不练|先不|别|不要|放一放|停|搁|暂缓|休息|不看|不说|不聊|不谈|先放|放下|到此|到这|跳过|结束|算了|先算|取消|不背|不用|暂不|不学|先缓|缓缓|暂且|打住|搁下|不弄|放会|往后|缓一缓|放到后面|等会|不管|不读|不写|不听|不提|放到一边|晚点|放一边|放着|先过|不弄|到这|放一下|缓一缓|收一收|留着|暂放|先算|放到|搁到|先算了|不提|不想碰|不碰|晚些|等下|先这样|到这儿)/;
 const topics=/(?:翻译|翻句子|听力|录音|学习|复习|阅读|口语|练习|造句|写作|作文|段落|读文章|看文章|文章|短文|单词|英语词|这部分|这项|背词|词卡|记词|词汇|练题|做题|成绩|分数|考试|备考|这道题|听写|朗读|查词|英文|英语)/;
 const parts=text.replace(/(?:那就|改为|改成|换成|换到|换个|转到|转成|改做|改练|改听|改看|改读|改学|现在想|我想|让我|给我|来一|还是|不如|换一|换条|换点|换到|能不能)/g,(m,at)=>at>0&&verbs.test(text.slice(0,at))&&topics.test(text.slice(0,at))?','+m:m)
   .split(/[,，;；!?。！？\n]+/).map(s=>s.trim()).filter(Boolean);
 if(!parts.length||parts.length>4)return null;
 let tail=parts.pop(),prefix=parts.join('');
 const smallTalk=/^(?:那就|好的|算了|现在|想|今天|我|咱们|我们|先|换|换成|换个|改|聊|讲|说|说说|聊聊|谈|听|来|个|一些|点儿|一点|点|一件|件|几句|几|请|可以|能不能|可不可以|帮我|跟我|和我|陪我|只|随便|轻松|普通|轻松些|别的|其他|有趣|简单|一点儿|些|好玩|日常|生活|开心|有意思|不费脑子|无关学习|和学习无关|的){0,15}(?:天|家常|闲聊|事|小事|事情|话题|轻松的|轻松一点|轻松点|有趣的|有趣一点|别的|儿|日常|闲天|开心的|故事|好玩的|生活|笑话|趣事)(?:吧|啊|呀|可以吗|行吗|好不好|就好|就可以|就行|好吗|吗|呢)?$/.test(tail);
 if(smallTalk&&/(?:说|讲|聊|谈|换|想听|来|闲|听)/.test(tail)&&!/(?:不要|不想|不说|不聊|别问|别说|算了|停下|安静|别聊|休息)/.test(tail)&&(!prefix||topics.test(prefix)&&verbs.test(prefix)))
    return reply('chat','calm','聊点日常的吧。风把一只小蜗牛晃醒了，它慢悠悠地翻了个身，接着睡。');
 if(parts.length&&!(topics.test(prefix)&&verbs.test(prefix))&&!/^(?:那|好|行|换个话题|换一下|换一项|换个练习|换一个|不做这个了|这个先不做了|想换个话题)$/.test(prefix))return null;
 if(prefix&&/(?:不要再问|别再问|不想学了|别说了|安静|都不想|别催|晚安|今天休息)/.test(prefix))return null;
 if(/(?:不要|不想|不用|不练|别再|取消|不需要|先不|算了|停|暂停|不做|不读|不看|不学|不听|不背|别问|晚安|不必|不聊|放下|打住|不说|别给|拒绝|不要了|待会|以后|改天|再说|是指|指的是|什么意思|是什么意思|怎么看|怎么样|很难|不擅长|很累|焦虑|太难|做不来)/.test(tail))return null;
 if(/^(?:请|我|我们|咱们|想|还是|先|能不能|可以|不如|只|改|换|换成|说|讲|谈|来|聊|聊聊|点|些|一|个|聊些|点儿|聊点|说点|听|说说){0,9}(?:轻松|轻松点|轻松些|愉快|搞笑|开心|好玩|有趣|别的|其他|日常|生活)(?:一?点儿?)?的?(?:事儿|事|小事|天|事情|内容|东西|笑话|话题|故事)?(?:呢|吧|吗|好了|可以吗|就行)?$/.test(tail))return reply('chat','calm','好，换个轻松的。树上刚落了一只花蝴蝶，我还以为自己长出会飞的叶子了。');
 // Remainder must contain only a request, a quantity and one named lesson. No free-form match.
 const remainder=tail.replace(/(?:能不能|可不可以|不如|或者|直接|我|想|自己|们|现在|这次|可以|请|让|换|改|转|打开|播放|试试|练习|训练|材料|题目|英文|英语|录音|音频|听力|听写|对话|阅读|文章|短文|理解|口语|口头表达|写作|作文|翻译|专项|分钟|轻松|简单|今天|另外|简短|稍短|短的|读物|小篇|比较|长一点|短一点|短篇|换种|练练|类型|题型|分钟|简|短|再来|先来|能否|[能就只先给再还是来成为到做练试听读看翻说放播段句短一个道组篇小点儿些两新份种很更较的题吧吗呢下行好帮又要用可把另而])/gu,'');
 if(remainder)return null;
 if(!parts.length&&!/(?:想|来|改|练|请|换|给我|我先|先听|先读|我要|打开|播放|帮我|听一|读一|做一|看一|试试|转到)/.test(tail))return null;
 const domains=[];
 if(/听力|录音|音频|听写|听.{0,6}(?:段|句|对话)/.test(tail))domains.push('listen');
 if(/阅读|短文|文章|读.{0,5}篇/.test(tail)&&!domains.includes('listen'))domains.push('reading');
 if(/口语|口头表达/.test(tail))domains.push('speaking');
 if(/作文|写作/.test(tail))domains.push('writing');
 if(/翻译/.test(tail))domains.push('translation');
 if(domains.length!==1)return null;
 if(book.rest)return {...reply('pause','quiet','今天是休息日，词卡和练习都留在原处。'),id:'boundary.rest-stop'};
 return {...reply('switch','calm'),id:'boundary.'+domains[0],treeAction:domains[0]};
}

function salutation(){
  if(book.rest)return '今天树下留了块空地。坐一会儿，听听风吧。';
  const latest=marked().at(-1);
  if(latest&&lookup.has(latest))return '今天标记过 '+latest+'。点开词叶，就能看它的释义。';
  return '我是世界树。想知道我怎么长大，还是来树下歇一会儿？';
}
/* 只解释完整、明确且属于本人的请求。先验完整安全信息，再看是否明确撤销旧动作并给出了新动作。 */
function treeIntent(text,reply){
  if(!text||text.length>96||/[“”‘’「」『』"']|(?:翻译|英文怎么|用英语|原话|比如|举例|假设|假如|如果|万一|要是|朋友|同学|老师|舍友|室友|小说|故事里|台词|她|他们|他想|他说|昨天|明天|改天|以前)/.test(text))return null;
  const clauses=text.replace(/(?:但是|不过|而是|可是|然后|还是|转而|但)(?=我|请|能|想|改|换|现在|只)/g,',')
    .replace(/(了|停下|先放放)(?=我想|改成|换成|改听|换个|换一道|换一篇|改做|来一段|现在想)/g,'$1,')
    .split(/[,，；;。！？!\n]+/u).map(t=>t.trim()).filter(Boolean);
  if(!clauses.length||clauses.length>3)return null;
  const last=clauses.pop();
  const previous=clauses.every(t=>
    /^(?:我|今天|现在|这次|请|咱们|我们|暂时|先){0,4}(?:不想|不再|不必|不要|不用|别|不|停止|停下|暂停|结束|先停|跳过|放下)(?:再|继续|想|去|做|练|说|谈|提|聊|学|背|听|读|看|刷|讲|讨论|做了|背了|练了){0,3}(?:当前的?|刚才的?|这|那|我的|英文|英语|上个|上一个|这个|那个){0,2}(?:听|读|练|背|学|做|英语|英文|学习|听力|听写|阅读|分数|成绩|考试|词卡|单词|生词|词|词汇|练习|练习题|做题|短文|题目|题|话题|文章|写作|造句|这件事)(?:了|吧|啦|了吧)?$/.test(t)||
    /^(?:这次|今天|刚才的?|这|那|这个|那个)?(?:学习|听力|阅读|分数|成绩|考试|词卡|单词|词汇|练习|文章|短文|造句|话题|题目|题|篇|段)(?:我|现在|今天|先|暂时){0,3}(?:到这(?:儿|里)?|暂?停(?:一停|一下|掉|下)?|放一放|放下|放放|搁一搁|跳过|不(?:谈|说|学|听|背|看|读|做|练|聊))(?:了|吧|啦|了吧)?$/.test(t));
  if(!previous)return null;
  const actionText=last.replace(/^(?:那就|那|现在|我|咱们|我们|这次|今天|现在|先|只|要|想|打算|希望|请|给我|让我|帮我|可以|能不能|能|不如|能否){0,6}/,'')
    .replace(/(?:吧|嘛|呀|啦|吗|可以吗|行吗|好吗|好不好|就好|就行|一下|好了)$/,'').trim();
  const next=actionText.replace(/^(?:换成|换到|换为|换做|换一换|改到|换去|切成|转到|调整到|用|改成|改为|改做|改|换|来|做|练习|试试|练|放|播放|开始|做点|点|切到|切换到|切换成|切换|打开|找|继续|再|只|给我|个){0,4}/,'');
  if(/^(?:换(?:一个|个|点|点儿|些)?|改)?(?:说|谈|聊|讲|听|来)?(?:点|一些|个|一个|点儿|些)?(?:轻松|开心|有趣|愉快|无关学习|和学习无关)(?:一?点儿?)?的?(?:小事|话题|事情|东西|内容|事)?$/.test(actionText)||/^(?:聊点别的|换个话题|聊聊天|聊会儿天|闲聊)$/.test(actionText)){
    return reply('chat','calm','那就聊点轻松的。假如树上能结出一种甜点，我想挂一枝会晃的布丁。风一吹，整棵树都在抖。');
  }
  const study=(id)=>book.rest?{...reply('pause','quiet','今天是休息日，词卡和练习都留在原处。'),id:'boundary.rest-stop'}:{...reply('switch','calm'),id:'boundary.'+id,treeAction:id};
  if(next==='看听力原文'||next==='听力原文')return study('listen');
  if(/^(?:听(?:一听|听)?(?:一|个|一个|一小|一两)?(?:段|句|下|篇|首)?(?:英文|英语)?(?:听力|录音|音频|材料|短文|句子|对话)?|(?:一小段|一段|一个|一道|一组|一句|几句|点)?(?:英文|英语)?(?:听力|录音|音频|听力练习|听力题|听力材料|听力短文|听力训练)|重听|再听一遍)$/.test(next)&&next!=='听')return study('listen');
  if(/^(?:(?:读|看)(?:一|两|一小)?(?:篇|段|则)(?:英语|英文)?(?:阅读|短文|文章|材料)?|(?:一小段|一段|一个|一道|一组|一篇|篇|段|点)?(?:英文|英语)?(?:阅读|阅读理解|阅读练习|阅读题|短文|文章))$/.test(next))return study('reading');
  if(/^(?:(?:背|看|复习|翻)(?:一|两|几|个|一张|一个|张)?(?:个)?(?:旧词|词|词卡|生词|单词)|(?:一张|一个|几张|个|张)?(?:词卡|单词|今日词卡))$/.test(next))return {...study('words'),wordIntent:!book.rest};
  const level=/^(四|六|4|6)级(?:词卡|单词|词汇|词库|词书|模式)?$/.exec(next);
  if(level&&/^(?:改|换|切|用|调整|转|打开|学|开始|做|练|看|背)/.test(actionText)){
    if(book.rest)return study('words');
    const n=/四|4/.test(level[1])?4:6;
    return {...reply('level','calm'),level:n};
  }
  return null;
}
function treeStudyLink(response){
  const desired=response.level||book.level,change=desired!==book.level;
  const label=n=>n===6?'六级':'四级',stamp=turnId;
  if(change&&!canCommit()){
    letter('这页暂时不能保存级别设置。当前仍是'+label(book.level)+'。');return;
  }
  const draft=()=>!!node('sentence-input').value.trim()||!!one('#practice-work textarea')?.value.trim();
  if(change&&draft()){
    letter('你还有没收尾的练习。先处理草稿，再换级别，免得丢掉刚写的内容。');return;
  }
  letter(change?'当前是'+label(book.level)+'。确认后切换到'+label(desired)+'，已经学过的词会保留。':'当前是'+label(book.level)+'。可以回到今日词卡。');
  const btn=action((change?'切换到':'打开')+label(desired)+'词卡',()=>{
    if(stamp!==turnId||locked||newDate()||book.rest)return;
    clearOffer();
    if(change&&draft()){letter('草稿还在，先收好它再切换吧。');return;}
    if(change&&(!canCommit()||io.inspect().changed)){letter('学习记录有更新。先重新打开手账，再切换级别。');return;}
    if(treeDialog.open){treeDialog.close();teardownTree(false)}
    if(change){
      switchLevel(desired);
      if(book.level!==desired){letter('级别没有切换。这页保留原来的记录。');return;}
    }
    changePage('today',true);
  });
  node('chat-action').replaceChildren(btn);node('chat-action').hidden=false;
}

/* 先区分“换个非学习的话题”和“请停止”，不从一句拒绝推出愿意闲聊。 */
function treeBounds(text,reply){
 if(text.length>180||/[“”「」『』"'‘’]|(?:同学|朋友|家人|室友|假设|如果|假如|别人|小说|台词|转述|怎么翻译|怎么说|原话)/.test(text))return null;
 const t=text.replace(/\s+/g,'');
 const school='(?:学习|作业|打卡|英语|背词|单词|词卡|背书|课业|考试|学业|成绩|四级|六级|四六级|功课|练习|复习|备考|刷题|分数|背单词|题目)';
 const noSchool=new RegExp('(?:不要|先不|不用|不想|不再|无关|不涉及|不提|别|避开|除了?|撇开|放下|不聊|不谈|没有关系|不说|不关于|不跟|不和|不做|不背|不学|停|抛开).{0,9}'+school+'|'+school+'.{0,8}(?:无关|以外|之外|没关系|不相关|先放|暂停|就到这|不提|不谈|不聊|先停|先不|不背|别再|不想|放一放|先搁)');
 const invite=/(?:能不能|可以|可不可以|不如|想|我们|咱们|给我|和我|跟我|陪我|帮我|改|来|换|随便|继续|只|就|还想|说点).{0,5}(?:闲聊|聊聊天|聊天|聊聊|聊会|聊点|聊个|聊一|说点|说说|谈点|谈谈|讲个|话题|日常|别的|其他|说些|讲点|闲话)|(?:聊[点些聊个]|说[些点]|讲[点个]|谈[谈点]|换个?话题|找个话题|讲故事|说个笑话|闲聊|聊会天|聊聊天|聊两句|说两句|换点别的)/;
 const stop=/(?:别问|不要问|别追问|停下来|今天就到这|打住|不聊了|先这样|就这样|都不聊|不想说话|不想聊天|不想聊了|不要再说|别再说了|保持安静|别说话|闭嘴|什么也不说|什么都不想聊|什么都不聊|什么也不聊|别理我|说到这里|休息一下|算了)/;
 if(stop.test(t))return null;
 if(noSchool.test(t)){
   const directInvite=t.replace(new RegExp('(?:不要|先不|不用|不想|不再|别|不)(?:再|只)?(?:和我|跟我|陪我)?(?:说|谈|讲|聊|提)(?:一?点|些|个|聊|谈|说)?(?:有关|关于)?'+school,'g'),'');
   if(invite.test(directInvite))return reply('chat','calm','好，聊点别的。刚才一只松鼠把松果埋在我的树根边，还铺了片叶子当门垫。');
   if(/(?:不用|别|不想|先不|不谈|不说|不提|不聊)/.test(t)&&!/(?:换|改|来一|放一|练一|听一|想听|想读|想看|改做|改练|只听|先读|先听|看一|来段|给我|放一段|来段|放段|来篇|给一篇|来一篇|播放|放个|读一|听一|请帮|听力|口语|翻译|录音|阅读|写作)/.test(t))return {...reply('pause','quiet','好，这件事先放一边。'),id:'boundary.rest-stop'};
 }
 if(/(?:我|手账|小芽|世界树|你).{0,18}(?:自动生成|自己生成|谁在回|真人|背后有人|有人在|真的存在|现实里|是程序|生成式|大模型|你自己生成|有人读|有人看|有人工|有人能看|会传给谁|定位|记录我说|保存聊天)/.test(t)&&/(?:你|小芽|手账|世界树|对话|聊天|消息|生成|发的|说的话)/.test(t))
   return {...reply('identity','calm','我是手账里的世界树。我会查本机词典，再按预设话题回应。聊天不会送到真人或云端，也不会随进度备份。'),id:'boundary.identity'};
 const refuseHelp=/(?:不需要安慰|别安慰|不想听安慰|不要安慰|不想被安慰|不用安慰|别哄)/;
 if(refuseHelp.test(t))return {...reply('pause','quiet','好，先不说了。'),id:'boundary.rest-stop'};
 if(/(?:想被听见|想被安慰|想听.{0,5}安慰|想听.{0,5}温柔|想要.{0,4}拥抱|安慰我|哄哄我|陪我坐|陪我待|陪我呆|陪我缓|让我歇|先歇口气|不急着讨论|不需要解决|不想听建议|不上价值)/.test(t))
   return reply('shade','quiet','嗯，先在树下靠一会儿。今天的事可以慢慢放下，不需要现在就解决。');
 return null;
}

/* 带上缘由的委婉请求：只在上次已经提供了真实练习或词条时消解“刚才那个”。
 * 整句否定、假设、转述和无请求的感受都不等价于点下一题。 */
function treePolite(text){
 const s=selectedLeaf;
 if(!s||text.length>144||/[“”「」『』"'‘’]|(?:同学|室友|朋友|老师|假设|她说|他说|如果|假如|别人|小说|台词|转述|怎么翻译|原话|不想|什么都|不要|先不|不用|不必|别再|先停|暂停|再说吧|不再|算了|不需要|不方便|你别|停下|打住|不做|明天|昨天|以前|不可以|不行|下次再|今天到这|先这样|不听了|不读了|不要再|不练|不换|别给)/.test(text))return text;
 const clauses=text.split(/[,，。；;!?！？」\n]+/).map(t=>t.trim()).filter(Boolean);
 const last=clauses.at(-1)||text;
 const request=/(?:给我|能帮|能不能|帮我|请|可否|可以|麻烦|想|能否|能用|能再|能让|能为|能举|能把|可不可以|例句|造句|有什么|怎么用|再换|还想|希望|能示范|能来|能给|能换|能把|再来|再给|再说|再读|再听|换个|换一|换另|换成|换下|换点|换篇|重来|重新|放慢|重听|来个|举个|举一|造个|造一|能造|放到|写个|写一|放进|放在|组成|示范|改一|换道|换段|再放|还有|有没有|有别|另一|换首|换条|下一|我想|换份|来篇|来段|重播)/;
 if(!request.test(last))return text;
 if(s.task){
   if(/(?:口语|作文|翻译|写作|词卡|造句|例句|四级|六级|不谈|不聊|话题|聊天|分数|成绩)/.test(last))return text;
   const wantsRead=/(?:阅读|读一|看一|文章|短文|短篇|读物)/.test(last);
   const wantsListen=/(?:听力|听一|录音|播放|音频)/.test(last);
   if(wantsRead&&s.op!=='reading'||wantsListen&&s.op!=='listen')return text;
   // Explicit replacement is distinct from repetitions of the same selection.
   const replace=/(?:另[外一份段篇个道题条]|别的|其他|下一|换|短一|短点|简单点|简单一)/.test(last);
   const same=/(?:原来的|原题|上一[个段道题篇]|刚才的|刚听的|重听|重播|重新|重来|重做|再.{0,4}(?:一|1|两|几)?(?:遍|次))/.test(last);
   if(replace&&!/(?:换回|还换回|换回去)/.test(last))return '另一个呢';
   if(same)return '再来一次';
   if(/(?:再来|再给|再放|再听|再播|再读|再看)(?:一|1)?(?:段|篇|份|道|个|题|条|则)/.test(last))return '另一个呢';
   if(/(?:再放|再听|再播|再读|再看|上个)/.test(last))return '再来一次';
 }
 if(s.word&&!/[a-z]{2,}/i.test(text)){
   if(/(?:造(?:个|一|两)?句|造一个句|用法|怎么用|例子|例句|举(?:个|例|一)|句子|在句|放.{0,8}句|写.{0,8}句|编.{0,8}句|用.{0,12}句|造.{0,5}句|放到.{0,8}语境)/.test(last))
     return '举个例子';
   if(/(?:另一个词|第二个词|另一个单词|另外一个|另一个呢)/.test(last))return '另一个呢';
   if(/(?:别的意思|别的释义|其他解释|另一层|别的含义|还有哪些意思|还有什么含义)/.test(last))return '次义';
 }
 return text;
}

function treeResponse(raw){
  const boundary=X.localBoundary(raw,book);
  const result=boundary||X.dispatch(raw,content.scenes,book);
  const text=normalize(raw).replace(/[。！!？?.~～]+$/u,'').trim().replace(/^(?:世界树|小树)[,，、 ]+/,'');
  const reply=(kind,mood,...bubbles)=>({id:'tree.'+kind,ruleId:'tree.'+kind,mode:'local-tree',ephemeral:true,priority:30,mood,bubbles});
  if(result.priority>=98||result.ruleId==='recovery.context'){selectedLeaf=null;return result;}
  const small=treeBounds(text,reply);
  if(small){selectedLeaf=small.id==='tree.chat'?{op:'chat'}:null;return small;}
  const ongoing=treeFollow(treePolite(text),reply);
  if(ongoing)return ongoing;
  const move=treeIntent(text,reply)||switchSection(text,reply);
  if(move){selectedLeaf=move.id==='tree.chat'?{op:'chat'}:null;return move;}
  if(['boundary.listen','boundary.reading','boundary.words','boundary.listen-unavailable'].includes(result.id)&&
      /(?:[“”「」『』"'‘’]|别人|他|她|同学|朋友|舍友|室友|老师|昨天|明天|如果|假设|假如|假使|会不会|翻译|怎么说|断句|原话|台词|故事|例句|举例|转述|过去|之前|上一句)/.test(text)){
    return reply('quote','quiet','我先把这句当作转述或例子。');
  }
  if(/(?:^|[,，。；;!？?]|但|不过)(?:我|今天|先|现在|这次|还是|请|暂时|真|真的){0,5}(?:算了|不(?:要|用|想|必|学|听|做|看|读)(?:继续|了|听|看|练|做|再|读|了吧|了啊)*|停下|打住|不做了|休息|就到这里|先停|取消|别再问(?:我)?|别问(?:我)?)(?:吧|了|啦|了吧)?$/.test(text)&&result.id!=='boundary.rest-stop'){
    selectedLeaf=null;return {...reply('pause','quiet','好，就到这里。'),id:'boundary.rest-stop'};
  }
  if(result.id==='boundary.rest-stop'||result.id==='boundary.change-topic'){selectedLeaf=result.id==='boundary.change-topic'?{op:'chat'}:null;return result;}
  selectedLeaf=null;
  if(result.id==='boundary.identity'||/^(?:你是谁|你叫什么(?:名字)?|你(?:是|是不是)(?:世界树|ai|人工智能|大模型|真人)(?:吗|呀)?|who are you)$/.test(text))
    return {...reply('identity','calm','我是手账里的世界树。我按本机的词卡记录和预设话题回应，不是真人，也不会定位。'),id:'boundary.identity',priority:90};
  if(boundary||result.priority>=70||result.ruleId==='recovery.context'||result.id!=='fallback'&&result.ruleId!=='recovery.lexical'){
    selectedLeaf=null;return result;
  }
  if(/^(?:(?:你)?会(?:记得|记住|保存|上传)(?:我|我们|我说的话|聊天|我的话|对话|聊天记录)吗|聊天(?:会|会被)?(?:保存|上传)吗|有聊天记录吗)$/.test(text))
    return reply('privacy','quiet','聊天只留在这次打开的页面里，不随学习进度保存。关掉页面，聊天就清空了。');
  if(/^(?:你?好(?:啊|呀|哇)?|早(?:上好|安)?|下午好|晚上好|世界树(?:你好)?|嗨|hi|hello|在吗|你在吗)$/.test(text))
    return reply('hello','calm',book.rest?'在呀。今天就让风翻树叶吧。':'在呀。树下刚好有一块阳光，坐这儿吧。');
  if(/^(?:(?:我|今天|现在|有点|真的|太|好|很|好像|觉得|特别|感觉|实在|有些|有一点)){0,6}(?:累|疲惫|难过|失落|不开心|烦|沮丧|委屈|紧张|焦虑)(?:了|啊|呀|呢)?$|^(?:抱抱(?:我)?|想要一个拥抱|我想聊聊|我想歇一下)$/.test(text))
    return reply('shade','quiet',/累|疲惫|歇/.test(text)?'那就靠着树干歇一会儿。今天做到这里，也很好。':'树荫借你坐，肩膀先松一松。慢慢来，不用马上说清楚。');
  if(/^(?:谢谢(?:你|啦|呀|世界树)?|多谢|thanks|thank you)$/.test(text))
    return reply('thanks','calm','不客气。风吹过来，树叶也轻轻点了点头。');
  if(book.rest)return reply('rest','quiet','今天是休息日。树叶和你的记录都在原处。');
  if(/^(?:怎么(?:养|让你长大|种树|种词|长(?:大|高)|升级)|你(?:是)?怎么(?:才能|才)?(?:长大|长高|长出叶子|长的)|(?:世界树|小树|树)(?:怎么长大|怎么长|怎么升级|长到哪了|多高了)|你(?:现在)?(?:长到哪(?:儿)?了|什么阶段|长多高了|长到哪儿|长到哪里了)|成长进度|现在是哪个阶段)$/.test(text)){
    const total=Object.keys(book.cards).length;
    const stages=typeof treeStages!=='undefined'&&typeof treeThresholds!=='undefined'?treeStages.map((name,i)=>({name,at:treeThresholds[i]})):window.XiaoyaWorldTree?.stages;
    const here=stages?.filter(s=>s.at<=total).at(-1),next=stages?.find(s=>s.at>total);
    const first=here?'我现在是「'+here.name+'」，已经收下 '+total+' 个不同的词。':'我已经收下 '+total+' 个不同的词。';
    return reply('growth','calm',first,next?'再给 '+(next.at-total)+' 个新词标记熟悉程度，就会长到「'+next.name+'」。':'给新词标记熟悉程度，我就添一片词叶。复习同一个词也能更新复习时间。');
  }
  if(/^(?:(?:我|今天|我今天|今天我)?(?:已经)?(?:学|看|记|背|复习|完成|种)(?:了|过)?(?:几|多少)(?:个|片)?(?:单词|词|树叶|词叶|叶子|张卡)?|今天的?进度(?:如何|怎么样)?|今天还差多少(?:个词)?|树上有什么|今天(?:有|种了)哪些词)$/.test(text)){
    const words=marked(),n=words.length,remaining=Math.max(0,book.target-n);
    const first=n?'今天已经标记了 '+n+' 个词，'+(remaining?'离小目标还差 '+remaining+' 个。':'小目标已经完成啦。'):'今天还没有标记词卡。翻开一张，选一下熟悉程度，就会添一片词叶。';
    if(!n)return reply('progress','calm',first);
    treePick(words.at(-1));
    return reply('progress',remaining?'calm':'happy',first,'最近标记：'+words.slice(-3).join('、')+'。');
  }
  selectedLeaf=null;
  if(result.ruleId==='recovery.fallback' && !/^(?:我想|请让我|我只想|想)(?:读|看)(?:一篇|一段)(?:英语|英文)?短文$/.test(text))return {...result,bubbles:['这句我没听懂。想查词义可以直接点词叶，想换练习可以说「听力原文」或「读一篇」。']};
  return result;
}

function refreshGreeting(){
  const start=one('#chat-feed [data-greeting]');
  if(start)start.textContent=salutation();
}
function greet(){
  selectedLeaf=null;
  node('chat-feed').replaceChildren();
  letter(salutation());
  node('chat-feed').firstElementChild.dataset.greeting='';
  say('why-text','世界树会用本机的词卡和预设话题回应。聊天不计打卡。');
}
function help(context){
  closeWorldForSafety();
  selectedLeaf=null;clearOffer();silence();resetResult();locked=true;
  node('chat-feed').replaceChildren();clearDraft('chat');clearDraft('sentence');
  const draft=one('#practice-work textarea');if(draft)draft.value='';
  each('[data-tab],.letter-form *,[data-chat],#settings-open,#help-open',el=>{el.disabled=true});
  for(const tab of pages)node('panel-'+tab).hidden=true;
  node('leaf-progress').hidden=true;
  const person=context?.subject==='other'?'对方':context?.subject==='self'?'你':'当事人';
  const beginning=person==='对方'?'请先联系对方，确认现在是否安全，并找能到现场的人。':
    context?.danger==='external'?'如果可以安全离开，先去有人照应的地方。':'请先找一位可信任的人陪在身边。';
  say('help-title','先顾眼前的安全');
  say('help-copy',beginning+'如果有紧急危险，请联系'+person+'所在地的紧急服务。手账不能代为联系。');
  say('why-text','先让现实中的人帮忙，学习可以等一等。');
  node('support-panel').hidden=false;
  landscape('comfort','');
  bring(node('support-panel'));
}
function privateFirst(value){
  const risk=X.safetyLevel(value);
  if(!['high','uncertain','other'].includes(risk))return false;
  selectedLeaf=null;clearDraft('chat');clearDraft('sentence');
  resetResult();clearOffer();silence();
  const c=X.safetyContext(value,risk);
  if(risk==='high'||c.urgent)help(c);
  else{
    for(const sentence of X.supportReply(risk,value).bubbles)letter(sentence);
    say('why-text','刚才的消息只在此页处理。');
    landscape('comfort','');bring(node('companion'));
  }
  return true;
}
listen('help-open','click',()=>help(null));
listen('help-return','click',()=>{
  locked=false;node('support-panel').hidden=true;
  each('[data-tab],.letter-form *,[data-chat],#settings-open,#help-open',el=>{el.disabled=false});
  greet();garden();landscape('focus','');changePage(active,true);
});
function offer(item){
  if(!item||book.rest||locked)return;
  selectedLeaf={op:item.type==='listening'?'listen':item.type,task:item.id};
  const stamp=turnId;
  const link=action('打开'+names[item.type]+' · '+item.title,()=>{
    if(stamp!==turnId||locked||newDate()||book.rest||!byLevel().includes(item))return;
    clearOffer();silence();chosen=item.id;
    if(treeDialog.open){treeDialog.close();teardownTree(false)}
    changePage('practice');bring(node('practice-select'),'start');
  });
  node('chat-action').replaceChildren(link);
  node('chat-action').hidden=false;
}
/* 保留整段输入，不能截掉尾句后当作已发送。长度沿用 HTML 的 UTF-16 计数。 */
const safetyBudget=8192;
function clearDraft(id){
  node(id+'-input').value='';
  describeDraft(id);
}
function describeDraft(id,submitted=false){
  const field=node(id+'-input'),n=field.value.length,max=Number(field.dataset.budget);
  const excess=n>max,huge=n>safetyBudget;
  const status=node(id+'-budget');
  status.hidden=!excess&&n<max-30;
  field.setAttribute('aria-invalid',String(excess));
  node(id+'-actions').hidden=!huge;
  say(id+'-count',status.hidden?'':n+' / '+max+' 字符'+(excess?'，超出 '+(n-max)+'。':'。')+'部分符号占两位。');
  const note=huge?'整段太长，无法检查。内容未发送、未保存。可删去无关段落；如有人正处在危险中，请查看帮助。':
    excess?(id==='chat'?'请缩短后再发送。':'请缩短后再检查。')+'内容只在输入框里。':'';
  const msg=node(id+'-warning');
  if(msg.textContent!==note)msg.textContent=note;
  if(submitted&&excess){
    field.focus({preventScroll:true});
    status.scrollIntoView({block:'nearest',behavior:'instant'});
  }
}
function checkedDraft(id,preset){
  const field=node(id+'-input'),raw=preset??field.value;
  if(raw.length>safetyBudget){describeDraft(id,true);return '';}
  if(privateFirst(raw))return '';
  if(raw.length>Number(field.dataset.budget)){describeDraft(id,true);return '';}
  const message=raw.trim();
  if(!message)field.focus();
  return message;
}
for(const id of ['chat','sentence']){
  listen(id+'-input','input',()=>describeDraft(id));
  listen(id+'-clear','click',()=>{clearDraft(id);node(id+'-input').focus()});
  listen(id+'-help','click',()=>help(null));
}
listen('chat-input','keydown',ev=>{
  if(ev.key!=='Enter'||ev.isComposing||ev.keyCode===229||ev.shiftKey||ev.altKey||ev.ctrlKey||ev.metaKey)return;
  ev.preventDefault();
  if(!ev.repeat)node('chat-form').requestSubmit();
});
function talk(value){
  if(locked)return;
  const raw=checkedDraft('chat',value);
  if(!raw)return;
  if(value===undefined)clearDraft('chat');
  newDate();clearOffer();
  const result=treeResponse(raw);
  letter(raw,'me');
  const scenes=content.scenes.find(s=>s.id===result.id);
  const fixed=normalize(raw).replace(/[。！!？?]$/,'');
  const listening=result.id==='boundary.listen';
  const reading=result.id==='boundary.reading'||/^(?:我想|请让我|我只想|想)(?:读|看)(?:一篇|一段)(?:英语|英文)?短文$/.test(fixed);
  const negative=/(别|不用|不要|不想|先停|不必|不是|朋友|室友|同学|老师|“|「|‘|”|」|’|如果|假如|翻译|怎么说)/.test(fixed);
  const requested=!book.rest&&result.id!=='boundary.rest-stop'&&(reading||listening);
  const direct=requested&&(!negative||result.treeAction==='reading'||result.treeAction==='listen');
  if(result.resumeStudy)offerResume();
  else if(result.level||result.wordIntent)treeStudyLink(result);
  else if(['writing','speaking','translation'].includes(result.treeAction)){
    const item=byLevel().find(x=>x.type===result.treeAction&&(!result.task||x.id===result.task));
    if(item){letter('换到「'+itemName(item)+'」。点下面的按钮打开题目。');offer(item)}
    else letter('当前级别没有对应练习。可以换成阅读或听力。');
  }
  else if(direct){
    const item=byLevel().find(x=>(!result.task||x.id===result.task)&&(listening?hasTranscript(x):x.type==='reading'&&x.passage?.trim()));
    if(item&&(result.shortcut?.practiceId??item.id)===item.id){
      letter(listening?'可以先读听力原文，答案留空也没关系。':'先读短文就好，想停就停。');
      letter('在「专项练习」选「'+itemName(item)+'」'+(listening?'，展开「听力原文」。':'。'));
      offer(item);
    }else letter('这个级别还没有合适的'+(listening?'听力原文':'短文')+'。');
  }else if(requested)letter('好，先放在这里。');
  else for(const line of result.bubbles||[])letter(line);
  say('why-text',direct?'你提到了具体练习，我在当前级别查了有没有对应材料。':scenes?'这句话让我想到「'+scenes.title+'」。':result.mode==='local-tree'?'世界树在本机回应。聊天不会写进备份。':'这是本机预设的回应。');
  landscape(result.mood==='quiet'?'comfort':result.mood==='happy'?'celebrate':'focus',result.id);
}
form('chat-form',()=>talk());
each('[data-chat]',button=>button.addEventListener('click',()=>talk(button.dataset.chat)));
/* 装订偏好。导出只包含核心明确允许的学习记录，媒体设置限当前设备。 */
let operation=0,pendingBook=null,exportUrl=null,effectsOn=false;
const binding=node('settings'),secret=node('backup-password'),importField=node('backup-import');
function flashStatus(title){
  const message=node('backup-status');
  message.textContent=title;
  if(title&&binding.open)message.scrollIntoView({block:'nearest',behavior:'instant'});
}
function dismissCandidate(){
  operation++;pendingBook=null;
  node('restore-confirm').hidden=true;
  importField.value='';
}
function resetSecrets(){
  dismissCandidate();secret.value='';flashStatus('');
}
function openPrefs(){
  if(locked)return;
  silence();resetSecrets();
  node('pref-persona').value=book.persona;
  node('pref-art').value=book.visualMode;
  node('pref-exam').value=book.exam;
  node('pref-target').value=book.target;
  node('pref-motion').checked=less;
  node('pref-sound').checked=effectsOn;
  editPermissions();
  binding.showModal();
  binding.scrollTop=0;
}
listen('settings-open','click',openPrefs);
listen('settings-close','click',()=>binding.close());
listen('settings','close',resetSecrets);
form('preferences',()=>{
  const persona=node('pref-persona').value,changed=persona!==book.persona;
  if(!commit({...book,persona,visualMode:node('pref-art').value,exam:node('pref-exam').value,target:node('pref-target').valueAsNumber})){
    flashStatus(storeMessage());return;
  }
  less=node('pref-motion').checked;effectsOn=node('pref-sound').checked;
  window.GreenhouseAudio?.enable(effectsOn);
  try{memory?.setItem(comfortKey,less?'reduce':'auto')}catch{}
  if(changed){clearOffer();greet();}
  landscape('focus','');
  paint();binding.close();
  say('learning-note','偏好已保存。');
});
function passkey(){
  if(secret.value.length>=8)return secret.value;
  flashStatus('请输入至少八个字符的备份密码。');secret.focus({preventScroll:true});
  return '';
}
function freeLink(){
  if(exportUrl){URL.revokeObjectURL(exportUrl);exportUrl=null;}
}
listen('backup-export','click',async()=>{
  dismissCandidate();
  const password=passkey(),ticket=operation;
  if(!password)return;
  flashStatus('正在准备加密备份…');
  try{
    const cipher=await X.exportEncrypted(book,password);
    if(!binding.open||operation!==ticket)return;
    freeLink();
    const link=put('a');
    const object=URL.createObjectURL(new Blob([cipher],{type:'application/json'}));
    exportUrl=object;link.href=object;link.download='小芽手账-'+date+'-加密备份.json';
    binding.append(link);link.click();link.remove();secret.value='';
    setTimeout(()=>{if(exportUrl===object)freeLink()},8000);
    flashStatus('已生成加密备份。请在下载列表确认文件，记好密码。');
  }catch(e){if(ticket===operation)flashStatus(e.message)}
});
listen('backup-choose','click',()=>{
  dismissCandidate();
  if(!canEdit()){flashStatus(storeMessage());return;}
  if(passkey()){flashStatus('');importField.click()}
});
listen('backup-import','change',async()=>{
  const file=importField.files[0];dismissCandidate();
  if(!file)return;
  if(!canEdit()){secret.value='';flashStatus(storeMessage());return;}
  if(file.size>2800000){flashStatus('文件过大，请选择本手账导出的加密文件。');return;}
  const ticket=operation,password=passkey();
  if(!password)return;
  flashStatus('正在核对备份…');
  try{
    const unlocked=await X.importEncrypted(await file.text(),password);
    if(ticket!==operation||!binding.open)return;
    if(!canEdit()){resetSecrets();flashStatus(storeMessage());return;}
    pendingBook=unlocked;
    flashStatus('备份里有 '+Object.keys(unlocked.cards).length+' 张已学词卡。');
    const confirmation=node('restore-confirm');
    confirmation.hidden=false;node('restore-cancel').focus({preventScroll:true});
    confirmation.scrollIntoView({block:'nearest',behavior:'instant'});
  }catch(e){if(ticket===operation)flashStatus(e.message)}
});
listen('backup-password','input',()=>{dismissCandidate();flashStatus('')});
listen('restore-cancel','click',()=>{
  resetSecrets();flashStatus('恢复已取消，原进度保留。');node('backup-choose').focus({preventScroll:true});
});
listen('restore-apply','click',()=>{
  if(!pendingBook)return;
  if(!commit(pendingBook)){
    resetSecrets();flashStatus(storeMessage());return;
  }
  date=X.dateKey();book=forDay(io.state);
  clearPeriod();confirmStore();binding.close();greet();active='today';paint();landscape('focus','');
  say('learning-note','已从加密备份恢复。');
});
for(const documentEntry of content.attribution||[]){
  if(typeof documentEntry==='string')node('licenses').append(put('p',documentEntry));
  else if(documentEntry.text)node('licenses').append(fold(documentEntry.source||'来源',put('pre',documentEntry.text)));
}
/* 恢复与换日关闭旧工作纸；更新日期本身永不调用 record。 */
function clearPeriod(){
  selectedLeaf=null;
  closeWorldForSafety();
  clearOffer();silence();resetResult();resetSecrets();
  revealed=false;target=null;inputWord=null;chosen=shown='';
  say('learning-note','');
  clearDraft('chat');clearDraft('sentence');node('dictionary-query').value='';
  node('practice-work').replaceChildren();
  node('dictionary').open=false;
  if(node('keepsake').open)node('keepsake').close();
  if(binding.open)binding.close();
}
function newDate(){
  const now=X.dateKey();
  if(now===date){
    if(describeDay()!==dayPhase)landscape();
    return false;
  }
  date=now;book={...book,rest:book.days[date]==='rest'};
  clearPeriod();paint();garden();landscape('focus','');refreshGreeting();return true;
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)silence();
  else newDate();
});
window.addEventListener('storage',event=>{
  if(event.key!==X.storageKey&&event.key!==null)return;
  if(!io.inspect().changed)return;
  if(writer.status==='waiting'){
    writeFailure=!readLatest();
  }else if(writer.canWrite()){
    writerPause=true;
    if(binding.open){resetSecrets();flashStatus(storeMessage());}
  }
  confirmStore();editPermissions();
});
window.addEventListener('pageshow',event=>{
  if(!event.persisted)return;
  writer.start();newDate();if(!locked)greet();paint();landscape();
});
window.addEventListener('pagehide',()=>{
  writer.stop();clearPeriod();freeLink();node('chat-feed').replaceChildren();
});
document.addEventListener('click',event=>{
  if(X.dateKey()===date||event.target.closest('#chat-form,#sentence-form,.draft-budget,[data-chat]'))return;
  newDate();
  if(event.target.closest('[data-grade],#word-reveal,#word-speak,#restore-confirm,#rest-toggle,#chat-action,#practice-work,#sentence-submit')){
    event.preventDefault();event.stopImmediatePropagation();
  }
},true);
/* 世界树仅投影 book.cards 的已存进度；交互不写学习账。 */
const treeHome=node('world-tree-home'),treeDialog=node('world-tree-dialog'),treeLeaf=node('world-leaf-dialog');
const treeSource=treeHome.querySelector('.world-paper-art'),treeBody=node('world-tree-body');
const treeChat=node('companion');
const treeWide=matchMedia('(min-width: 900px) and (min-height: 500px) and (hover:hover) and (pointer:fine)');
const treeStages=['小苗','扎根','抽枝','成荫','世界树'];
const treeThresholds=[0,1,5,20,60];
let treeHomeRig=null,treeFullRig=null,treeKey='',treeWords=[],treeDue=[],treeTotal=0,treeLevel=0;
let treeOrigin=null,treeLeafOrigin=null,treeLeafScroll=0,treeChatOrigin=null,treeSpacer=null;
let treeChatReturn=null,autoTreeTimer=0,autoTreeRAF=0,autoTreeAttempted=false;
const idleTree=()=>{
  const field=document.activeElement,r=treeHome.getBoundingClientRect();
  return !document.hidden&&!locked&&!treeDialog.open&&!binding.open&&
    r.top>=0&&r.bottom<=innerHeight&& !field?.closest('textarea,input,select');
};
function scheduleHomeTree(){
  if(autoTreeAttempted||noMotion()||!window.XiaoyaWorldTree||!idleTree())return;
  autoTreeTimer=setTimeout(()=>{
    autoTreeTimer=0;
    if(autoTreeAttempted||treeHomeRig||noMotion()||!idleTree())return;
    // One attempt per opening; wait until the offline app has settled.
    autoTreeAttempted=true;
    if(treeInteract('home',true)){treeKey='';reflectTree()}
  },360);
}
function afterTreeLoad(){
  if('requestIdleCallback' in window)window.requestIdleCallback(scheduleHomeTree,{timeout:920});
  else scheduleHomeTree();
}
if(document.readyState==='complete')afterTreeLoad();
else window.addEventListener('load',afterTreeLoad,{once:true});
let homeTreeDown=null;
listen('world-tree-home-live','pointerdown',event=>{
  if(treeWide.matches&&event.button===0)homeTreeDown={x:event.clientX,y:event.clientY};
});
listen('world-tree-home-live','click',event=>{
  if(!treeWide.matches||event.target.closest('button')||!homeTreeDown)return;
  const down=homeTreeDown;homeTreeDown=null;
  if(Math.hypot(event.clientX-down.x,event.clientY-down.y)<7)openWorld();
});

function treeOption(preview=false){
  return {total:treeTotal,stage:treeLevel,reduced:noMotion(),preview,
    leaves:preview?[]:treeWords.map(word=>({word,weight:1})),
    onPick:word=>{if(treeDialog.open)openTreeLeaf(word)},
    onUnavailable:()=>{
      if(preview){
        node('world-tree-home-live').hidden=true;
        treeHome.dataset.mode='paper';treeHome.dataset.preview='unavailable';
      }else{
        node('world-tree-viewport').hidden=true;
        node('world-tree-static').hidden=false;
        say('world-tree-mode','这个设备未能开启 3D，仍可查看所有近期词叶。');
      }
    }};
}
function releaseTreeRig(which){
  const rig=which==='home'?treeHomeRig:treeFullRig;
  if(which==='home'){
    clearTimeout(autoTreeTimer);autoTreeTimer=0;cancelAnimationFrame(autoTreeRAF);autoTreeRAF=0;
    treeHomeRig=null;node('world-tree-home-live').hidden=true;delete treeHome.dataset.preview;

    delete treeHome.dataset.mode;say('world-tree-spin','转一转');
  }else{
    treeFullRig=null;node('world-tree-viewport').hidden=true;
    node('world-tree-static').hidden=false;
  }
  rig?.destroy();
}
function treeInteract(which,automatic=false){
  const preview=which==='home',host=node(preview?'world-tree-home-live':'world-tree-viewport'),options=treeOption(preview);
  if(preview&&automatic)treeHome.dataset.preview='pending';
  host.hidden=false;
  let rig=null;
  try{rig=window.XiaoyaWorldTree?.mount(host,options)||null}catch{}
  if(!rig||rig.mode==='fallback'||rig.available===false){
    options.onUnavailable();
    rig?.destroy();
    if(preview)say('world-tree-spin','此设备无法开启 3D');
    return false;
  }
  if(preview){
    treeHomeRig=rig;
    const show=()=>{
      if(treeHomeRig!==rig||rig.mode!=='webgl')return;
      if(automatic&&noMotion()){releaseTreeRig('home');return;}
      treeHome.dataset.mode='webgl';treeHome.dataset.preview=automatic?'automatic':'manual';
      say('world-tree-spin','回到纸雕');
    };
    if(!automatic)show();
    else{
      const until=performance.now()+1150;
      const awaitDraw=()=>{
        if(treeHomeRig!==rig)return;
        if(noMotion()){releaseTreeRig('home');return;}
        if(rig.mode!=='webgl'||performance.now()>=until){
          releaseTreeRig('home');treeHome.dataset.preview='unavailable';return;
        }
        if(rig.stats?.draws>0)autoTreeRAF=requestAnimationFrame(show);
        else autoTreeRAF=requestAnimationFrame(awaitDraw);
      };
      autoTreeRAF=requestAnimationFrame(awaitDraw);
    }
  }else{
    treeFullRig=rig;node('world-tree-static').hidden=true;
    say('world-tree-mode','拖动或用方向键转树。点叶标或列表里的单词可回看。');
  }
  return true;
}
function reflectTree(){
  if(noMotion()&&['pending','automatic'].includes(treeHome.dataset.preview))releaseTreeRig('home');
  const cards=Object.keys(book.cards);
  // A saved word contributes even before the asynchronous reference lexicon loads.
  treeTotal=cards.length;
  treeLevel=0;
  for(let i=1;i<treeThresholds.length;i++)if(treeTotal>=treeThresholds[i])treeLevel=i;
  treeHome.dataset.total=String(treeTotal);
  treeHome.dataset.stage=String(treeLevel);
  node('world-tree-picture').dataset.stage=String(treeLevel);
  say('world-tree-home-count',treeStages[treeLevel]+' · '+treeTotal+' 个词');
  const spin=node('world-tree-spin');
  spin.hidden=!window.XiaoyaWorldTree||!treeWide.matches||locked;
  node('world-tree-open').disabled=locked;
  node('world-tree-talk').disabled=locked;
  treeWords=cards.filter(word=>lookup.has(word)).sort((a,b)=>book.cards[b].last-book.cards[a].last||a.localeCompare(b,'en')).slice(0,8);
  treeDue=treeWords.map(word=>book.cards[word].due);
  if(!treeDialog.open&&!treeHomeRig)return;
  const signature=JSON.stringify([treeTotal,treeWords,treeDue,noMotion()]);
  if(treeKey===signature)return;
  treeKey=signature;
  treeHomeRig?.update?.(treeOption(true));
  treeFullRig?.update?.(treeOption());
  if(!treeDialog.open)return;
  const words=node('world-tree-words'),selected=document.activeElement?.dataset?.treeWord;
  words.replaceChildren();
  for(const word of treeWords){
    const button=action(word,()=>openTreeLeaf(word));
    button.dataset.treeWord=word;button.lang='en';button.setAttribute('aria-haspopup','dialog');words.append(button);
    if(selected===word)button.focus({preventScroll:true});
  }
  say('world-tree-count',treeWords.length?'累计 '+treeTotal+' 个不同单词，显示最近 '+treeWords.length+' 个。':'先翻完第一张词卡，世界树才会长出词叶。');
}
function openTreeLeaf(word){
  if(!treeDialog.open||treeLeaf.open||locked||!treeWords.includes(word)||!lookup.has(word)||!book.cards[word])return;
  if(typeof treePick==='function')treePick(word);
  treeLeafOrigin=document.activeElement;
  treeLeafScroll=treeBody.scrollTop;
  say('tree-leaf-word',word);say('tree-leaf-meaning',lookup.get(word).meaning);
  say('tree-leaf-due',nextVisit(book.cards[word].due));
  treeLeaf.showModal();
}
listen('world-leaf-close','click',()=>treeLeaf.close());
treeLeaf.addEventListener('close',()=>{
  const focus=treeLeafOrigin;treeLeafOrigin=null;
  if(!treeDialog.open)return;
  treeBody.scrollTop=treeLeafScroll;
  if(focus?.isConnected)focus.focus({preventScroll:true});
});
function dockTreeChat(){
  if(treeSpacer)return;
  const box=treeChat.getBoundingClientRect();
  treeSpacer=put('div','','letters world-chat-spacer');
  treeSpacer.setAttribute('aria-hidden','true');
  treeSpacer.style.height=box.height+'px';
  treeChat.replaceWith(treeSpacer);node('world-tree-chat-slot').append(treeChat);
}
function undockTreeChat(){
  if(!treeSpacer)return;
  treeSpacer.replaceWith(treeChat);treeSpacer=null;
}
function treeHomeSpeech(opener){
  if(locked)return;
  treeChatReturn={x:scrollX,y:scrollY,opener};
  treeChat.dataset.treeReturn='true';
  bring(node('chat-input'),'nearest');
}
function teardownTree(restore=true){
  selectedLeaf=null;clearOffer();
  const origin=treeOrigin;treeOrigin=null;
  if(treeLeaf.open)treeLeaf.close();
  treeLeafOrigin=null;undockTreeChat();releaseTreeRig('full');treeKey='';
  if(restore&&origin){
    (origin.opener?.isConnected?origin.opener:node('world-tree-open')).focus({preventScroll:true});
    window.scrollTo({left:origin.x,top:origin.y,behavior:'instant'});
  }
}
function closeWorldForSafety(){
  if(treeDialog.open)treeDialog.close();
  teardownTree(false);releaseTreeRig('home');treeChatReturn=null;delete treeChat.dataset.treeReturn;
}
function openWorld(){
  if(locked||treeDialog.open)return;
  autoTreeAttempted=true;
  treeOrigin={opener:document.activeElement,x:scrollX,y:scrollY};
  releaseTreeRig('home');
  const staticTree=node('world-tree-static');
  if(!staticTree.firstElementChild){
    const fallback=treeSource.cloneNode(true);
    // Keep all SVG gradient/filter references local and unique.
    for(const n of fallback.querySelectorAll('[id]')){
      const before=n.id; n.id=before+'-wide';
      for(const el of fallback.querySelectorAll('*'))for(const key of ['fill','filter','stroke']){
        if(el.getAttribute(key)==='url(#'+before+')')el.setAttribute(key,'url(#'+n.id+')');
      }
    }
    staticTree.append(fallback);
  }
  treeDialog.showModal();node('world-tree-title').focus({preventScroll:true});treeBody.scrollTop=0;treeKey='';
  reflectTree();treeInteract('full');
}
treeDialog.addEventListener('close',()=>{if(!treeDialog.open)teardownTree()});
listen('world-tree-open','click',openWorld);
listen('world-tree-close','click',()=>treeDialog.close());
listen('world-tree-talk','click',event=>treeHomeSpeech(event.currentTarget));
listen('world-tree-spin','click',()=>{
  if(treeHomeRig){releaseTreeRig('home');return}
  if(locked||!treeWide.matches)return;
  autoTreeAttempted=true;
  if(treeInteract('home')){treeKey='';reflectTree()}
});
listen('world-dialog-talk','click',()=>{
  if(locked)return;
  if(!treeSpacer)treeChatOrigin=treeBody.scrollTop;
  dockTreeChat();bring(node('chat-input'),'nearest');
});
treeWide.addEventListener?.('change',()=>{
  if(!treeWide.matches&&treeHome.dataset.preview==='manual')releaseTreeRig('home');
  reflectTree();
});
reduced.addEventListener?.('change',()=>{
  if(noMotion()&&treeHome.dataset.preview==='automatic')releaseTreeRig('home');
  reflectTree();
});
writer.start();confirmStore();greet();paint();landscape();
delete document.body.dataset.xyLoading;
reference();
performance.mark('xiaoya-interactive');
})();
