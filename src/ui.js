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
  if(writer.status==='waiting')return '另一页正在编辑手账。本页只供浏览。关闭另一页后，本页会读取最新进度。';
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
  say('desk-title',book.persona+'的温室');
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
  refreshGreeting();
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
  silence();clearOffer();resetResult();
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
  silence();clearOffer();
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
one('.goto-window').addEventListener('click',ev=>{ev.preventDefault();bring(node('companion'),'start')});
one('.goto-book').addEventListener('click',ev=>{ev.preventDefault();bring(node('tab-'+active),'start')});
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
function salutation(){
  if(book.rest)return '书签已经夹好了。今天就让窗边安静一会儿。';
  const latest=marked().at(-1);
  if(latest)return '窗台上长出了 '+latest+'。点一下小苗，就能再看这个词。';
  return ({'小芽':'我在窗台留了一小块土，等你种下第一个词。','林屿':'窗开好了。先翻张词卡，还是在这儿坐一会儿？','苏晚':'刚把书搬到窗边。这页纸还暖着呢。'})[book.persona];
}
function refreshGreeting(){
  const start=one('#chat-feed [data-greeting]');
  if(start)start.textContent=salutation();
}
function greet(){
  node('chat-feed').replaceChildren();
  letter(salutation());
  node('chat-feed').firstElementChild.dataset.greeting='';
  say('why-text','伙伴在本机选一句回应，对话不会记入学习天数。');
}
function help(context){
  clearOffer();silence();resetResult();locked=true;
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
  clearDraft('chat');clearDraft('sentence');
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
  const stamp=turnId;
  const link=action('打开'+names[item.type]+' · '+item.title,()=>{
    if(stamp!==turnId||locked||newDate()||book.rest||!byLevel().includes(item))return;
    clearOffer();silence();chosen=item.id;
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
  const result=X.localBoundary(raw,book)||X.dispatch(raw,content.scenes,book);
  letter(raw,'me');
  const scenes=content.scenes.find(s=>s.id===result.id);
  const fixed=normalize(raw).replace(/[。！!？?]$/,'');
  const listening=result.id==='boundary.listen';
  const reading=result.id==='boundary.reading'||/^(?:我想|请让我|我只想|想)(?:读|看)(?:一篇|一段)(?:英语|英文)?短文$/.test(fixed);
  const negative=/(别|不用|不要|不想|先停|不必|不是|朋友|室友|同学|老师|“|「|‘|”|」|’|如果|假如|翻译|怎么说)/.test(fixed);
  const requested=!book.rest&&result.id!=='boundary.rest-stop'&&(reading||listening);
  const direct=requested&&!negative;
  if(direct){
    const item=byLevel().find(x=>listening?canPlay(x):x.type==='reading'&&x.passage?.trim());
    if(item&&(result.shortcut?.practiceId??item.id)===item.id){
      letter(listening?'只听一遍也好，答案可以留空。':'先读短文就好，想停就停。');
      letter('在「专项练习」选「'+itemName(item)+'」'+(listening?'，点「播放听力材料」。':'。'));
      offer(item);
    }else letter('这个级别还没有合适的'+(listening?'本地录音':'短文')+'。');
  }else if(requested)letter('好，先放在这里。');
  else for(const line of result.bubbles||[])letter(line);
  say('why-text',direct?'你提到了具体练习，我在当前级别查了有没有对应材料。':scenes?'这句话让我想到「'+scenes.title+'」。':'我在本机按这次的内容选择了回应。');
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
writer.start();confirmStore();greet();paint();landscape();reference();
performance.mark('xiaoya-interactive');
})();
