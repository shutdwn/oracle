import {esc,fmt,clock,modes,stamp} from './model.mjs';
import {icon,coin} from './art.mjs';
import {orbi} from './collect.mjs?v=showcase1';
const usd=n=>'$'+(n/1e6).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:6});
const button=(act,name,value='',cls='soft')=>`<button type="button" class="${cls}" data-do="${act}" data-val="${esc(value)}">${name}</button>`;
export const expand='<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/></svg>';
export const shortcuts=`<div class="arenaLinks"><a href="#live"><i></i>Live Arena</a><a href="#swipe">${icon('go')}Swipe</a><a href="#boxes">${icon('pool')}Boxes</a></div>`;
export const liveLink=(m,e)=>`<a class="liveLink" href="#live/${m}/${esc(e.id)}" title="Open live chart" aria-label="Open live chart">${expand}</a>`;
export function record(c){
 if(!c)return '';
 const won=c.wins>0;
 return `<section class="panel against ${won?'earnt':''}"><div class="line"><h2>You vs the Crowd</h2>
 <span>${icon('ranks')} Against the Crowd · ${won?'Unlocked':'Locked'}</span></div>
 <div class="counterGrid"><div><b>${fmt(c.played)}</b><small>Minority picks</small></div>
 <div><b>${fmt(c.wins)}</b><small>Wins</small></div><div><b>${won?c.best+'%':'—'}</b><small>Biggest majority beaten</small></div></div>
 <p>Win on the smaller side to earn the badge. Only settled predictions with at least three votes and a clear majority count.</p></section>`;
}
export function pinRound(all,mode,asset,now){
 const md=Object.hasOwn(modes,mode)&&all[mode]?mode:Object.keys(all).filter(m=>all[m].end>now).sort((a,b)=>all[a].end-all[b].end)[0];
 const r=all[md],e=r?.events.find(x=>x.id===asset)||r?.events.find(x=>r.votes[x.id])||r?.events[0];
 if(!e)return null;
 return {mode:md,event:e,round:r,key:md+':'+r.start,side:r.votes[e.id]?.side};
}
export function verdict(pin,finals,time){
 const row=pin.official||finals?.[pin.key],{round:r,event:e,side}=pin;
 const close=row?.end===r.end&&time>=r.end?row.close?.[e.asset]:null;
 if(!Number.isSafeInteger(close)||close<=0)return null;
 const answer=close>e.level?'yes':'no';
 return {close,answer,won:side?answer===side:null};
}
function split(pin,finals,time){
 const {round:r,event:e,key}=pin;
 if(time<r.lock)return '<p class="blind">'+icon('clock')+' Crowd split appears when entries close.</p>';
 const result=pin.official||finals?.[key];
 if(!result||result.end!==r.end)return '<p class="blind">Checking the final vote…</p>';
 const group=result.split?.[e.id];
 if(!group?.total)return '<p class="blind">No picks on this market.</p>';
 const pct=Math.round(100*group.yes/group.total);
 return `<div class="finalSplit"><div class="line"><b>Yes ${pct}%</b><small>${group.total} ${group.total===1?'pick':'picks'}</small><b>No ${100-pct}%</b></div>
  <div><i style="width:${pct}%"></i></div></div>`;
}
export function liveView(pin,a,me,time,wide=false,auto=false){
 if(!pin)return '<div class="panel empty">Waiting for verified prices. <a href="#play">Return to the arena</a></div>';
 const {mode:m,event:e,round:r,side}=pin;
 const done=verdict(pin,a.finals,time);
 if(done)pin.official??=a.finals[pin.key];
 const last=!done&&r.end-time<=60000;
 const outcome=done?(done.won===null?'Result · '+done.answer.toUpperCase():done.won?'You got it right!':'Missed this round'):'';
 const phase=done?'Settled':time>=r.end?'Checking result':last?'Final minute':time>=r.lock?'Locked':'Accepting picks';
 const wideText=wide?'Exit fullscreen':'Fullscreen';
 const controls=auto?button('leaveFinal','Back to chart','','link'):'<a href="#play">← Arena</a>';
 return `<section class="watch ${last?'last':''} ${wide?'cinema':''} ${done?'settled':''}" id="liveStage" data-end="${r.end}" data-lock="${r.lock}">
  <div class="line watchHeading">${controls}<b><i></i>Live Arena</b>
   <button data-do="wideChart" aria-label="${wideText}" title="${wideText}" aria-pressed="${wide}">${wide?icon('close'):expand}</button></div>
  <div class="panel broadcast">
   <div class="line livePair"><div class="person">${coin(e.asset)}<div><h2>${e.asset} / USD</h2><small>${modes[m].name} · ${stamp(r.end)} UTC</small></div></div>
    <div class="finishTime"><small id="finishPhase">${phase}</small><strong id="finishClock">${done?usd(done.close):time>=r.end?'…':clock(r.end-time)}</strong></div></div>
    <div class="raceBar"><i id="timeBar"></i></div>
    <div class="feedChart">
     ${orbi(me.points,a.shop?.worn,'referee')}
     <div class="expanded" data-quote="${e.asset}" data-target="${e.level}" data-choice="${side||''}" data-cut="${r.end}" data-close="${done?.close||''}"></div>
    </div>
    <div class="line callLine"><b>Above ${usd(e.level)}?</b><small>${side?'Your pick · '+side.toUpperCase():'Spectating'} · Coinbase</small></div>
    ${split(pin,a.finals,time)}
    ${done?`<div role="status" class="resultShow ${done.won===null?'neutral':done.won?'win':'miss'}">${icon(done.won?'spark':'arena')} <strong>${outcome}</strong><span>Official close ${usd(done.close)} · ${done.answer.toUpperCase()}</span>${button('nextLive','Next round →','','soft')}</div>`:
      time>=r.end?'<p class="blind">Waiting for the official close. Live prices are provisional.</p>':
      time<r.lock&&!side?button('joinLive','Make a prediction',m+':'+e.id,'primary'):'<small class="fine">The result is verified after the round ends.</small>'}
   </div>
   <div class="watchTabs">
    <div>${Object.keys(modes).map(k=>`<a href="#live/${k}/${e.asset}" class="${k===m?'chosen':''}">${modes[k].duration}</a>`).join('')}</div>
    <div>${r.events.map(v=>`<a href="#live/${m}/${esc(v.id)}" class="${v.id===e.id?'chosen':''}">${v.id==='community'?'Bonus':v.asset}</a>`).join('')}</div>
   </div></section>`;
}
export function tickLive(pin,done,now){
 const stage=document.getElementById('liveStage');
 if(!stage?.classList||!pin||done)return;
 const r=pin.round,left=r.end-now;
 const status=left<=0?'Checking result':left<=60000?'Final minute':now>=r.lock?'Locked':'Accepting picks';
 stage.classList.toggle('last',left<=60000);
 document.getElementById('finishPhase').textContent=status;
 document.getElementById('finishClock').textContent=left<=0?'…':clock(left);
 document.getElementById('timeBar').style.width=Math.max(0,Math.min(100,left/(left<=60000?60000:r.end-r.start)*100))+'%';
}

export function deck(all,fixtures,now){
 const crypto=[];
 for(const [m,r] of Object.entries(all)){
   if(r.lock<=now)continue;
   for(const e of r.events){
     if(r.votes[e.id])continue;
     crypto.push({key:m+':'+r.start+':'+e.id,market:e.asset,target:e.level,kind:modes[m].name+' · '+modes[m].duration,
      question:'Will '+e.asset+' finish above '+usd(e.level)+'?',lock:r.lock,xp:r.xp});
   }
 }
 const events=(fixtures||[]).filter(x=>!x.side&&!x.outcome&&x.lock>now).map(e=>({
   key:e.id,kind:e.series,lock:e.lock,question:e.question,xp:e.xp,rule:e.rule,category:e.category
 }));
 const result=[];
 crypto.sort((x,y)=>x.lock-y.lock);
 events.sort((x,y)=>x.lock-y.lock);
 for(let i=0;i<Math.max(crypto.length,events.length);i++){
   if(crypto[i])result.push(crypto[i]);
   if(events[i])result.push(events[i]);
 }
 return result;
}
export function gesture(dx,dy){
 if(Math.abs(dx)>Math.abs(dy)*1.2&&Math.abs(dx)>=64)return dx>0?'yes':'no';
 if(-dy>=70&&-dy>Math.abs(dx)*1.2)return 'skip';
 return '';
}
export function swipePage(list,skipped,previous){
 const available=list.filter(x=>!skipped.has(x.key));
 const card=available.find(x=>x.key===previous)||available[0];
 const top=`<div class="line swipeHead"><a href="#play">← Arena</a><h1>Oracle Swipe</h1><small>${available.length} left</small></div>`;
 if(!card)return {html:`<section class="swipePage">${top}<div class="panel empty">${orbi()}<h2>${list.length?'All cards skipped':'All caught up'}</h2>
  <p>${list.length?'Bring skipped cards back into the deck.':'Return for the next open round.'}</p>${list.length?button('replayDeck','Review skipped'):'<a href="#live">Watch Live Arena →</a>'}</div></section>`};
 return {card,html:`<section class="swipePage">${top}<div class="stack">
   <article id="swipeCard" class="panel swipeCard" data-key="${esc(card.key)}">
    <div class="line"><b>${esc(card.kind)}</b><span>+${card.xp} XP</span></div>
    ${card.market?`<div class="swPrice">${coin(card.market)}<div class="chart" data-quote="${card.market}" data-target="${card.target}"></div></div>`:`<div class="swEvent">${icon(card.category==='sports'?'ranks':'activity')}</div>`}
    <h2>${esc(card.question)}</h2><small>Locks ${stamp(card.lock)} UTC</small>
    <p>${card.market?'Coinbase USD · Ties count as No':esc(card.rule)}</p><i aria-hidden="true"></i>
   </article></div>
   <div class="swButtons">${button('swipe','← No','no','no')}${button('swipe','↑ Skip','skip','soft')}${button('swipe','Yes →','yes','yes')}</div>
   <p>Swipe left for No, right for Yes, or up to skip. Review your answer before sealing.</p></section>`};
}
export function installSwipe(select){
 let drag;
 document.addEventListener('pointerdown',e=>{
   const el=e.target.closest?.('#swipeCard');
   if(!el||!e.isPrimary||e.button!==0)return;
   drag={el,x:e.clientX,y:e.clientY,id:e.pointerId};
   el.setPointerCapture(e.pointerId);el.classList.add('dragging');
 });
 document.addEventListener('pointermove',e=>{
   if(!drag||e.pointerId!==drag.id)return;
   const {el,x,y}=drag,dx=e.clientX-x,dy=e.clientY-y;
   el.style.setProperty('--drag-x',Math.max(-110,Math.min(110,dx))+'px');
   el.style.setProperty('--drag-y',Math.max(-110,Math.min(15,dy))+'px');
   el.style.setProperty('--tilt',Math.max(-12,Math.min(12,dx/10))+'deg');
   el.dataset.pick=gesture(dx,dy);
 });
 const finish=e=>{
   if(!drag||e.pointerId!==drag.id)return;
   const {el,x,y}=drag;
   drag=null;el.classList.remove('dragging');el.removeAttribute('style');delete el.dataset.pick;
   const pick=gesture(e.clientX-x,e.clientY-y);
   if(pick&&e.type==='pointerup'&&el.isConnected)select(pick,el.dataset.key);
 };
 for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,finish);
}
