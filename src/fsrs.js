/* Reconstructed FSRS-6 standard parameter schedule; offline recovery. No fuzz. */
(function(g){
'use strict';
const W=Object.freeze([.212,1.2931,2.3065,8.2956,6.4133,.8334,3.0194,.001,1.8722,.1666,.796,1.4835,.0614,.2629,1.6483,.6014,1.8729,.5425,.0912,.0658,.1542]);
const DAY=86400000, MIN=60000, decay=-W[20], factor=.9**(1/decay)-1;
const LEARN=Object.freeze([MIN,10*MIN]), RELEARN=Object.freeze([10*MIN]);
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),d0=g=>W[4]-Math.exp(W[5]*(g-1))+1;
function retention(days,s){return s>0&&Number.isFinite(days)?Math.pow(1+factor*Math.max(0,days)/Math.max(.001,s),decay):0;}
function getRetrievability(card,now=Date.now()){return card&&Number.isFinite(card.last)?retention(Math.floor((now-card.last)/DAY),card.s):0;}
function interval(s,desired=.9,maximum=36500){
 if(!Number.isFinite(s)||s<=0||!Number.isFinite(desired)||desired<=0||desired>1||!Number.isInteger(maximum)||maximum<1)throw new RangeError('无效的复习间隔参数。');
 const x=s/factor*(desired**(1/decay)-1),lo=Math.floor(x);return clamp(x-lo===.5?lo+(lo%2):Math.round(x),1,maximum);
}
function updateMemory(prev,rating,days=0){
 if(!Number.isInteger(rating)||rating<1||rating>4||!Number.isFinite(days))throw new RangeError('复习选择应为1–4档。');
 const g=rating;
 if(!prev)return {s:W[g-1],d:clamp(d0(g),1,10),r:0};
 const {s:p,d:q}=prev;
 if(!Number.isFinite(p)||p<.001||!Number.isFinite(q)||q<1||q>10)throw new RangeError('原词卡的复习参数无效。');
 const d=clamp(W[7]*d0(4)+(1-W[7])*(q-W[6]*(g-3)*(10-q)/9),1,10),r=retention(days,p);
 let s;
 if(days<1){const n=Math.exp(W[17]*(g-3+W[18]))*Math.pow(p,-W[19]);s=p*(g===1?n:Math.max(1,n));}
 else if(g===1)s=Math.min(W[11]*q**-W[12]*(Math.pow(p+1,W[13])-1)*Math.exp(W[14]*(1-r)),p/Math.exp(W[17]*W[18]));
 else s=p*(1+Math.exp(W[8])*(11-q)*p**-W[9]*(Math.exp(W[10]*(1-r))-1)*(g===2?W[15]:1)*(g===4?W[16]:1));
 return {s:Math.max(.001,s),d,r};
}
function inferCardState(prev){
 if(!prev)return 'learning';
 if(['learning','review','relearning'].includes(prev.state))return prev.state;
 if(prev.phase==='again')return prev.lapses>0?'relearning':'learning';
 return 'review';
}
function review(prev,g,now=Date.now(),options={}){
 if(!Number.isFinite(now)||(prev&&!Number.isFinite(prev.last)))throw new RangeError('无效的复习时间。');
 const m=updateMemory(prev,g,prev?Math.floor(Math.max(0,now-prev.last)/DAY):0);
 let state=inferCardState(prev),step=state==='review'?null:Number.isInteger(prev?.step)&&prev.step>=0?prev.step:0;
 const learn=options.learn??LEARN,relearn=options.relearn??RELEARN;
 for(const x of [learn,relearn])if(!Array.isArray(x)||x.some(n=>!Number.isFinite(n)||n<0))throw new RangeError('无效的短间隔。');
 const wasReview=state==='review',long=()=>interval(m.s,options.desired??.9,options.maximum??36500)*DAY;
 let wait;
 if(wasReview){
   if(g===1&&relearn.length){state='relearning';step=0;wait=relearn[0];}else wait=long();
 }else{
   const stages=state==='learning'?learn:relearn;
   if(!stages.length||g===4||(g!==1&&step>=stages.length)||(g===3&&step===stages.length-1)){state='review';step=null;wait=long();}
   else if(g===1){step=0;wait=stages[0];}
   else if(g===2){wait=step>0?stages[step]:stages.length===1?stages[0]*1.5:(stages[0]+stages[1])/2;}
   else{step++;wait=stages[step];}
 }
 return {s:m.s,d:m.d,r:m.r,last:now,due:now+wait,state,step,phase:state==='review'?'review':'again',reps:(prev?.reps??0)+1,lapses:(prev?.lapses??0)+(wasReview&&g===1?1:0)};
}
g.XiaoyaRecoveryFSRS={W,DAY,retention,interval,review,updateMemory,inferCardState,getRetrievability};
})(globalThis);

