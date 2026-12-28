import {icon} from './art.mjs';
import {buttonIcon,trend,isLive} from './social.mjs?v=league20';
import {esc,clock,fmt,stamp} from './model.mjs';

const channels={crypto:'Crypto',trending:'Trending',world:'Global Events',sports:'Esports & Sports'};
const globe='<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4.2" ry="9"/><path d="M3 12h18M4.5 7.5h15M4.5 16.5h15"/>';
const glyph=k=>k==='world'?'<svg class="icon" aria-hidden="true" viewBox="0 0 24 24">'+globe+'</svg>':icon(k==='crypto'?'arena':'ranks');
export function channelLinks(current){
 return Object.entries(channels).map(([key,label])=>
  `<a aria-label="${label}" href="#play${key==='crypto'?'':'/'+key}" ${key===current?'aria-current="page"':''}>${key==='trending'?buttonIcon('trend'):glyph(key)}<span>${label}</span></a>`).join('');
}

// Original vector badges. Decorative graphics never encode the forecast or its outcome.
const badges={
 space:`<g transform="rotate(-23 60 48)"><circle cx="60" cy="48" r="31" fill="#9cf8f1"/><path d="M35 30q28 12 46-4M30 42q35 14 60-1M40 69q19-6 39 3" stroke="#359bdb" stroke-width="7"/><path d="M29 39Q-7 47 16 54Q60 69 104 54Q128 45 91 39" stroke="white" stroke-width="6"/></g><path d="M22 16h10m-5-5v10m65 48h14m-7-7v14"/>`,
 cinema:`<g transform="rotate(-9 60 48)"><rect x="23" y="38" width="73" height="44" fill="#251b45" rx="6"/><path d="M23 48h73M23 39h73M35 38l8 10m11-10 8 10m11-10 8 10" stroke="#ffbddd"/><g transform="rotate(-13 22 37)"><rect x="23" y="25" width="73" height="12" rx="2" fill="white"/><path d="M36 26l8 10m11-10 8 10m11-10 8 10" stroke="#492060" stroke-width="6"/></g><path d="M54 58v15l14-8z" fill="white"/></g>`,
 esports:`<g transform="rotate(-12 60 49)"><path d="M41 25h38q16 0 20 17l6 24q3 19-14 13L75 64H45L29 79Q12 85 15 66l6-24q4-17 20-17Z" fill="#f7faff"/><path d="M31 45h18m-9-9v18" stroke="#302253" stroke-width="6"/><circle cx="78" cy="49" r="5" fill="#7543ef" stroke="none"/><circle cx="89" cy="39" r="5" fill="#ee5088" stroke="none"/></g><path d="M19 14h12m-6-6v12m74 56h10m-5-5v10"/>`,
 football:`<g transform="rotate(-33 60 48)"><path d="M9 48q49-57 102 0Q60 105 9 48z" fill="#fd894d"/><path d="M27 34v28m66-28v28" stroke-width="7"/><path d="M42 42h36m-27-5v10m9-10v10m9-10v10"/></g>`,
 nhl:`<path d="M19 19l32 49h29M101 19 69 68H40" stroke-width="9"/><path d="M24 27l5 8m67-8-5 8" stroke-width="10" stroke="#88f6fd"/><g transform="rotate(-8 62 55)"><path fill="#161b40" d="M37 51v13a25 11 0 0 0 50 0V51Z"/><ellipse cx="62" cy="51" rx="25" ry="11" fill="#414373"/></g>`
};
const art=e=>`<svg class="eventArt" viewBox="0 0 120 94" aria-hidden="true" fill="none" stroke="white" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${badges[e.kind]||''}</svg>`;
badges.dota=badges.esports;badges.world=badges.space;badges.sport=badges.football;
const tags={dota:'Daily Challenge',world:'World',sport:'Sports',space:'Space',cinema:'Film',esports:'Esports',nhl:'Hockey',football:'Football'};
const label=s=>({yes:'Yes',no:'No',void:'Void'})[s]||'Pending';
const open=(e,time)=>!e.outcome&&time<e.lock;
const link=(src,text)=>/^https:\/\//.test(src)?`<a href="${esc(src)}" target="_blank" rel="noopener noreferrer">${esc(text)} ↗</a>`:esc(text);
const clockText=(e,time)=>e.lock-time>86400000?stamp(e.lock)+' UTC':clock(e.lock-time);
function decision(e,time,btn){
 if(e.outcome){
   const win=e.side===e.outcome;
   const score=e.outcome==='void'?'No score':e.side?(win?'+'+e.xp+' XP':'Miss'):'Closed';
   return `<div class="eventResult"><b>Result · ${label(e.outcome)}</b><span class="${win?'gain':''}">${score}</span></div>`;
 }
 if(e.side){
   const pct=Math.round(100*e.yes/Math.max(1,e.total));
   return `<div class="eventResult"><b>${icon('check')} Sealed · ${label(e.side)}</b><span>Yes ${pct}% · No ${100-pct}%</span></div>`;
 }
 if(!open(e,time))return '<div class="eventResult">Entries closed · Awaiting result</div>';
 return '<div class="actions choices">'+btn('chooseEvent',icon('up')+'Yes',e.id+':yes','yes')+btn('chooseEvent',icon('fall')+'No',e.id+':no','no')+'</div>';
}
function tile(e,time,btn,h={},hot=false){
 const saved=h.watched?.includes(e.id);
 const inPlay=isLive(e,h,time);
 const caption=h.live?.[e.id]?.text||'Tracking now';
 const live=open(e,time);
 const when=e.outcome?(e.outcome==='void'?'Void':'Settled'):'Awaiting result';
 return `<article class="panel eventCard${hot?' buzzing':''}" aria-label="${esc(e.series)}">
   <div class="eventCover ${esc(e.kind)}">${art(e)}
    <div><span>${hot?'Popular · ':''}${tags[e.kind]}</span><h3>${esc(e.series.replace('Counter-Strike 2','CS2'))}</h3></div>
   </div>
   <div class="eventBody">
    <div class="line"><span class="eventWhen">${icon('clock')}${live?
       `<span data-until="${e.lock}">${e.lock-time>86400000?'Locks ':'Locks in '}${clockText(e,time)}</span>`:when}</span><span class="pill">+${e.xp} XP</span></div>
    ${inPlay?'<div class="liveScore"><i></i> LIVE · '+esc(caption)+'</div>':''}
    <h3>${esc(e.question)}</h3>
    ${decision(e,time,btn)}
    <div class="line eventFoot"><div class="quickActions"><button class="link savePick" data-do="watch" data-val="${e.id}" aria-pressed="${saved}" aria-label="${saved?'Remove from watchlist':'Save to watchlist'}" title="Watchlist">${buttonIcon('watch')}</button><button class="link" aria-label="Comments" data-do="thread" data-val="${e.id}">${buttonIcon('talk')}${h.comments?.[e.id]?.length||0}</button></div><small>${fmt(e.total)} ${e.total===1?'pick':'picks'}</small>
    ${btn('eventInfo','Rules &amp; source '+icon('right'),e.id,'link')}</div>
   </div>
 </article>`;
}
export function eventBoard(fixtures,category,filter,time,btn,h={}){
 if(!Array.isArray(fixtures))return '<div class="panel">Events are loading. '+btn('retry','Refresh')+'</div>';
 const discover=category==='trending';
 const list=fixtures.filter(e=>discover||e.category===category);
 const game=e=>['esports','dota'].includes(e.kind);
 const ranked=trend(fixtures,time);
 const choices=discover?{all:'Trending',live:'Live Events',saved:'Watchlist',results:'Results'}:{all:'All',...category==='sports'?{esports:'Esports',sport:'Sports'}:{},mine:'My picks',results:'Results'};
 const cards=list.filter(e=>{
   if(filter==='live')return isLive(e,h,time);
   if(filter==='saved')return h.watched?.includes(e.id);
   if(discover&&filter==='all')return open(e,time);
   if(filter==='mine')return e.side;
   if(filter==='results')return e.outcome;
   return !e.outcome&&(filter==='all'||(filter==='esports'?game(e):!game(e)));
 }).sort((a,b)=>discover&&filter==='all'?b.total-a.total||a.lock-b.lock:filter==='mine'?b.at-a.at:filter==='results'?b.settled-a.settled:Number(open(b,time))-Number(open(a,time))||a.lock-b.lock);
 // Feature an open esports question beside the first live match.
 if(category==='sports'&&filter==='all'){
   const i=cards.findIndex(e=>game(e)&&open(e,time));
   if(i>1)cards.splice(1,0,cards.splice(i,1)[0]);
 }
 const tabs=Object.entries(choices).map(([id,name])=>`<button data-do="eventFilter" data-val="${id}" aria-pressed="${filter===id}">${name}</button>`).join('');
 const none=filter==='live'?'No events are live right now. Scores appear when the source reports a game in progress.':filter==='saved'?'Save an event with the bookmark on its card.':filter==='mine'?'Your sealed picks will appear here.':filter==='results'?'Results appear after verification.':'No events in this category right now.';
 return `<section aria-label="${channels[category]}"><div class="panel eventHead"><div><h2>${discover&&choices[filter]?choices[filter]:channels[category]}</h2>
     <small>${discover&&filter==='all'?'Most picks first · UTC':'<span>Free to play · </span>XP only · UTC'}</small></div><div class="eventFilters" role="group" aria-label="Filter events">${tabs}</div></div>
     <div class="eventGrid">${cards.map(e=>tile(e,time,btn,h,e.total>0&&ranked.slice(0,3).includes(e))).join('')||'<p class="panel empty">'+none+'</p>'}</div></section>`;
}
export function eventDialog(e,time,side,btn){
 const automatic=['space','nhl','dota'].includes(e.kind);
 const status=e.outcome?`<p><b>Result · ${label(e.outcome)}</b> ${esc(e.evidence)} ${link(e.proof,'Evidence')}</p>`:
  `<p>${automatic?'Automatic check':'An Oracle moderator checks the official result'} after ${stamp(e.review)} UTC. If no result can be verified in seven days, the question is void.</p>`;
 const choice=side?`<p>You chose <b>${label(side)}</b>. Your answer is final. Correct answers earn ${e.xp} XP. Event picks do not affect the test pool.</p>
  <div class="actions">${btn('close','Go back')}${btn('sealEvent','Seal '+label(side),e.id+':'+side+':'+e.lock,'primary')}</div>`:
  (e.side?'<p>Your pick · <b>'+label(e.side)+'</b></p>':'')+decision(e,time,btn);
 return `<div class="eventDialog"><small>${esc(e.series)} · ${link(e.source,e.publisher)}</small>
   <h3>${esc(e.question)}</h3><p>${esc(e.rule)}</p>
   <b>${time>=e.lock?'Locked':'Locks'} · ${stamp(e.lock)} UTC</b>${status}${choice}${!side&&e.outcome&&e.side===e.outcome?btn('shareEvent','Share result on X',e.id,'soft'):''}</div>`;
}
export function eventHistory(fixtures,btn){
 const list=(fixtures||[]).filter(e=>e.side).sort((a,b)=>b.at-a.at);
 if(!list.length)return '';
 return '<div class="panel history"><h3>Event predictions</h3>'+list.map(e=>
   '<div class="row eventRecord"><div><b>'+esc(e.question)+'</b><small>'+stamp(e.at)+' UTC · You chose '+label(e.side)+'</small></div>'+
   btn('eventInfo',(!e.outcome?'Pending':e.outcome==='void'?'Void':e.side===e.outcome?'+'+e.xp+' XP':'Miss')+icon('right'),e.id,'soft')+'</div>').join('')+'</div>';
}
export function refreshLocks(time){
 let expired=false;
 document.querySelectorAll('[data-until]').forEach(node=>{
   const lock=Number(node.dataset.until);
   if(lock<=time)expired=true;
   else node.textContent=(lock-time>86400000?'Locks ':'Locks in ')+clockText({lock},time);
 });
 return expired;
}
