import {shortcuts,expand,liveLink,record,pinRound,verdict,liveView,tickLive,deck,swipePage,installSwipe} from './live.mjs?v=showcase1';
import {adorn,evolution,evolutionPanel,shopPage,storeAction,boxShelf,boxFeatureState} from './collect.mjs?v=showcase1';
import {portrait,statsPanel,championships,following,socialStrip,conversation,communityBoard,moderation,proposalForm,resolutionForm,buttonIcon,trend} from './social.mjs?v=orbi1';
import {createStudio,roomPreview} from './room.mjs?v=showcase1';
import {install} from './install.mjs?v=league20';
import {landscape} from './sky.mjs?v=petal1';
import {channelLinks,eventBoard,eventDialog,eventHistory,refreshLocks} from './events.mjs?v=league20';
import {icon,coin} from './art.mjs';
import {watchQuotes,paintQuotes} from './ticker.mjs?v=live1';
import {buildHub,questRows,styleFor,styledFace,level} from './progress.mjs?v=orbi1';
import {duelsPage,duelForm} from './duels.mjs?v=orbit1';
import {observe,inbox} from './alerts.mjs?v=rise1';
import {shareCard,saveCard,shareImage} from './share.mjs?v=orbi1';
import {rank,stats,badges,tiers,modes,fmt,coins,esc,stamp,clock,avatar,rounds,medal} from './model.mjs';
import {section,chapter,challengePage,tickOrbits,beatButton,pickJournal,beatPage,division,leagueInfo,gallery,wrappedPage} from './orbits.mjs?v=rise2';
import {drawPost} from './postcard.mjs?v=rise2';
import {companion} from './companion.mjs?v=rise1';
const $=id=>document.getElementById(id);
const url=document.documentElement.dataset.league;
const slot='oracle.league.device.v1';
const names=['SOL','BTC','ETH'];
const titles={SOL:'Solana',BTC:'Bitcoin',ETH:'Ethereum'};
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const json=v=>JSON.stringify(v);
const btn=(act,label,val='',cls='')=>'<button class="'+cls+'" data-do="'+act+'" data-val="'+esc(val)+'">'+label+'</button>';
const label=(name,value)=>'<div><small>'+name+'</small><strong>'+value+'</strong></div>';
const title=(heading,desc,cta='')=>'<div class="line heading"><div><h2>'+heading+'</h2><p>'+desc+'</p></div>'+cta+'</div>';
const pill=(v,cls='')=>'<span class="pill '+cls+'">'+v+'</span>';
const empty=s=>'<p class="empty">'+s+'</p>';
const dollar=n=>'$'+(n/1e6).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:6});
const meter=p=>'<div class="meter"><i style="width:'+p+'%"></i></div>';
const line=(x,y)=>'<div class="line row"><span>'+x+'</span><b>'+y+'</b></div>';
const face=(v=0)=>'<span class="face f'+v+'">'+portrait(v)+'</span>';
const linked=p=>p.verified?' <span class="verified" title="Wallet linked" aria-label="Wallet linked">✓</span>':'';
const player=p=>'<a class="player" href="#player/'+p.id+'">'+styledFace(p)+'<b>@'+esc(p.alias)+linked(p)+'</b></a>';
const baseURL='https://shutdwn.github.io/oracle/';
let key,data,a,me,all,mode,screen='play',focusId,period='season',busy=false,offset=0,noticeTimer,nextRefresh=0,card;
const now=()=>Date.now()+offset;
const tools={btn,title,label,line,empty,player,pill,meter};
const hub=buildHub(tools);
const studio=createStudio();
let category='crypto',eventFilter='all',panel={},chartCheck=0;
const orbi=companion(document.querySelector?.('.meetOrbi'));
let room,ref,selected,layout='focus',chartOpen=true;
try{if(localStorage.getItem('oracle.arenaView')==='grid')layout='grid'}catch{}
let pin=null,wide=false,inline=false,dismissed='',nextPoll=0,currentCard;
const skipped=new Set();
const launchLinks=[['live','activity','Live Arena'],['swipe','go','Oracle Swipe'],['boxes','pool','Mystery Boxes'],['evolution','spark','Orbi Evolution']];
const referralKey='oracle.invite.v1';
function theme(){
 const theme=document.documentElement.dataset.theme==='dark'?'light':'dark';
 document.documentElement.dataset.theme=theme;
 const color=document.querySelector?.('meta[name="theme-color"]');
 if(color)color.content=theme==='dark'?'#121115':'#faf9fc';
 try{localStorage.setItem('oracle.theme',theme)}catch{}
}
const extras = [
  ['insights','insights','Oracle Intelligence','Compare accuracy across coins'],
  ['invite','invite','Invite friends','Earn 50 XP when a friend completes 3 rounds'],
  ['token','token','Token dashboard','Preview the proposed fee split']
];
function more(){
 const links = [
  ...launchLinks,
  ...(a?.hub?.admin?[['admin','quests','Event administration']]:[]),
  ['challenge','arena','Orbi Challenge'],['picks','insights','My Predictions'],['wrapped','pass','Oracle Wrapped'],['room','me','My room'],['cup','ranks','Championship & teams'],['play/saved','arena','Watchlist'],['following','community','Following'],
  ['pass','pass','Season Pass & daily quests'], ['duels','duels','Private duels & PvP'],
  ['community','community','Community'], ['me','me','Profile & history'], ...extras,
  ['./classic.html','clock','Classic & Battles'], ['./rewards/index.html?practice','practice','Practice']
 ];
 show('Explore Oracle','<div class="explore">'+links.map(([id,key,name])=>
   `<a href="${id.startsWith('.')?id:'#'+id}"><span>${icon(key)}</span>${name}${icon('right')}</a>`).join('')+btn('install','Install Oracle','','soft')+'</div>');
}
function strip(){
 $('statsBar').hidden=screen!=='play';
 $('shortcuts').hidden=screen!=='play';
 const q=questRows(a,now());
 $('shortcuts').innerHTML=`<a href="#pass">${icon('pass')}Season Pass <b>Lv. ${level(me.points)}</b></a>
   <a href="#pass">${icon('quests')}Daily quests <b>${q.done}/4</b></a>`;
 $('inviteMsg').hidden=!ref||data.registered;
 if(ref&&!data.registered)$('inviteMsg').innerHTML='You’re using a referral link. After 3 completed rounds the inviter earns 50 XP. '+btn('skipRef','Skip referral','','link');
}
function referralReset(){
 ref=undefined;try{localStorage.removeItem(referralKey)}catch{}
}
function roomChoice(){
 const choices=names.map(name=>$('detail').querySelector('input[name="'+name+'"]:checked')?.value||'').join('');
 check(choices.length===3,'Pick a direction for all three coins.');
 return choices;
}
async function copied(url,msg){
 try{await navigator.clipboard.writeText(url);toast(msg)}
 catch{show('Copy this link','<code>'+esc(url)+'</code>')}
}
function awards(e,r){
 const eligible=e.id==='community'||mode==='weekly'||(a.used?.[mode]||0)<3;
 const available=!r.votes[e.id]&&now()<r.lock;
 const rp=eligible?'<span class="points" title="Reward Points for the test pool">'+icon('token')+'+10 RP</span>':
   '<span title="Daily Reward Points limit reached">XP only</span>';
 return `<div class="awards"><span>${icon('spark')}+${r.xp} XP</span>${available?rp:''}</div>`;
}

function storeKey(x){
  try{localStorage.setItem(slot,x);if(localStorage.getItem(slot)!==x)throw Error();key=x}
  catch{throw Error('Enable browser storage to save your profile.')}
}
function getKey(){
  const saved=localStorage.getItem(slot);
  if(key&&saved!==key)throw Error('Your profile changed in another tab. Reload this page.');
  if(!saved)storeKey([...crypto.getRandomValues(new Uint8Array(32))].map(b=>b.toString(16).padStart(2,'0')).join(''));
  else key=saved;
  return key;
}
async function request(action={},id=getKey()){
  check(/^[0-9a-f]{64}$/.test(id),'Enter your 64-character recovery code.');
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),16000);
  try{
    const sent=Date.now(),view=location.hash;
    const response=await fetch(url,{method:'POST',body:json({key:id,action:{type:'state',version:2,season:'zero',focus:focusId,room,ref,...panel,...action}}),
      headers:{'Content-Type':'application/json'},signal:controller.signal,credentials:'omit',cache:'no-store',redirect:'error'});
    const result=await response.json();
    check(response.ok,result.error||'League unavailable. Try again.');
    if(result.arena){result.view=view;result.travel=Math.max(0,(Date.now()-sent)/2)}
    return result;
  }catch(e){
    if(e instanceof TypeError||e.name==='AbortError'||e instanceof SyntaxError)throw Error('No connection to the arena. Check your connection and try again.');
    throw e;
  }finally{clearTimeout(timeout)}
}
function toast(msg){
  clearTimeout(noticeTimer);$('toast').textContent=msg;$('toast').hidden=false;
  noticeTimer=setTimeout(()=>$('toast').hidden=true,4200);
}
function show(head,html){
  $('heading').textContent=head;$('detail').innerHTML=html;$('problem').hidden=true;
  if(!$('modal').open)$('modal').showModal();
}
function close(){
  if($('modal').open)$('modal').close();
  $('detail').replaceChildren();card=null;
}
function issue(e){
  if($('modal').open){$('problem').textContent=e.message;$('problem').hidden=false;return}
  $('error').innerHTML=esc(e.message)+' '+btn('retry','Retry');$('error').hidden=false;
  if(!data)$('screen').innerHTML='<div class="panel">Shared league offline. <a href="./rewards/index.html?practice">Open local practice →</a></div>';
}
function accept(result){
  check(result.arena,'New version loading. Please retry.');
  data=result;a=data.arena;offset=data.now+(data.travel||0)-Date.now();
  all=rounds(data);
  me={...stats,alias:data.alias,...a.account,...a.me};
  if(data.registered&&ref)referralReset();
  if(!a.me&&a.bonus)me.points=a.bonus;
  me.peak=a.division?.peak||0;orbi(me);
  observe(a,me,all,now());
  const open=Object.keys(modes).filter(k=>all[k]?.lock>now());
  if(!mode)mode=open.find(k=>all[k].events.some(e=>!all[k].votes[e.id]))||open[0]||'flash';
  $('error').hidden=true;
  const search=document.querySelector?.('#queryOracle');
  if(search)$('searchResults').innerHTML=results(search.value);
  nextRefresh=Date.now()+(screen==='play'&&category!=='crypto'||['admin','beat','picks'].includes(screen)?20000:60000);
  if(result.view!==location.hash)nextRefresh=0;
  render();
}
function profileSummary(){
 const r=rank(me.points);
 const next=r.next?fmt(r.next.min-me.points)+' XP to '+r.next.name:'Highest rank achieved';
 const amount=coins(BigInt(data.round.pool)+BigInt(data.round.carry));
 return `<a class="profileLink" href="#me" aria-label="View profile">
   ${styledFace(me)}
   <div><h3>${r.name}</h3><small>${fmt(me.points)} XP <i>·</i> ${me.position?'Rank #'+me.position:'Unranked'}</small></div>
   <span>Profile ${icon('right')}</span>
 </a>
 <div class="progress">${meter(r.pct)}<small>${next}</small></div>
 <a class="pool" href="#pool" aria-label="Test pool, ${amount} simulated SOL">
   ${icon('pool')}<span>Test pool</span><b>${amount} SOL</b>${icon('right')}
 </a>`;
}
function predict(e,r,focused=false){
 const vote=r.votes[e.id],pct=vote?Math.round(100*vote.yes/vote.total):0;
 const locked=now()>=r.lock;
 const act=answer=>btn('select',answer==='yes'?icon('up')+'Yes':icon('fall')+'No',[mode,r.start,e.id,answer].join(':'),answer);
 const question=`Will ${e.asset} finish above <b>${dollar(e.level)}</b>?`;
 const sealed=vote?`<div class="sentiment">
   <div class="line"><b>${icon('check')} Sealed · ${vote.side==='yes'?'Yes':'No'}</b><small>${vote.total} ${vote.total===1?'vote':'votes'}</small></div>
   ${meter(pct)}<div class="line"><small>Yes ${pct}%</small><small>No ${100-pct}%</small></div>
   ${locked?'':beatButton(mode+':'+r.start+':'+e.id)}
 </div>`:'';
 const actions=sealed||(locked?'<div class="locked">'+icon('clock')+' Entries closed</div>':'<div class="actions choices">'+act('yes')+act('no')+'</div>');
 if(focused){
   const bonus=e.id==='community';
   return `<div class="instrument">
     <div class="trace">
       <div class="line pair"><h3>${titles[e.asset]} <span>/ USD</span></h3><small>Last hour · Coinbase</small></div>
       <button class="marketSelect" data-do="markets" aria-haspopup="dialog" aria-label="Select market, ${e.asset}${bonus?' bonus':''}">
         ${coin(e.asset)}${e.asset}${bonus?icon('spark'):''}${icon('down')}
       </button>
       <div id="marketChart" class="expanded" data-quote="${e.asset}" data-target="${e.level}" data-choice="${vote?.side||''}"></div>
     </div>
     <button class="chartToggle" data-do="chart" aria-expanded="${chartOpen}" aria-controls="marketChart" aria-label="${chartOpen?'Hide':'Show'} price chart" title="${chartOpen?'Hide':'Show'} price chart">${icon('arrow')}</button>
     <article class="ticket" aria-label="${titles[e.asset]} prediction">
       <div class="forecast">
         <div class="line"><h2>Make a prediction</h2>${timer()}</div>
         <h3 class="question">${question}</h3>
         <p class="hint">${e.shift?'Community target':'Opening price'} · Ties count as No</p>
       </div>
       ${actions}
       <div class="line resolution"><small>Result · ${stamp(r.end)} UTC</small>${awards(e,r)}</div>
     </article>
   </div>`;
 }
 return `<article class="panel market" aria-label="${titles[e.asset]}${e.shift?' community target':''}">
   <div class="marketHead"><div class="person">${coin(e.asset)}<div><h3>${titles[e.asset]}</h3><small>${e.asset} / USD</small></div></div>${awards(e,r)}</div>
   <div class="chart" data-quote="${e.asset}" data-target="${e.level}" data-choice="${vote?.side||''}"></div>
   <div class="decision"><h3 class="question">${question}</h3>
    <p class="hint">${e.shift?'Community target':'Opening price'} · Ties count as No</p></div>
   ${actions}
 </article>`;
}
function activity(x){
  if(x.type==='join')return 'joined Oracle';
  if(x.type==='rank')return 'reached '+rank(x.xp).name;
  if(x.type==='streak')return 'hit a '+x.xp+'-win streak';
  if(x.type==='win')return 'earned '+x.xp+' XP on '+x.asset;
  return 'sealed '+(x.asset==='ETH'?'an ':'a ')+x.asset+' '+modes[x.mode].name+' pick';
}
function recent(limit=6){
 return '<div class="panel activity"><div class="line"><h3>'+icon('activity')+'Live activity</h3>'+pill('Live','live')+'</div>'+
   (a.feed.slice(0,limit).map(x=>'<div class="row feed">'+player(x)+'<span>'+activity(x)+'</span><small>'+stamp(x.time,true)+'</small></div>').join('')||empty('Activity appears when a player joins.'))+
   (a.feed.length>limit?btn('feed','View all activity '+icon('right'),'','link'):'')+'</div>';
}
const timer=()=>'<span class="counter">'+icon('clock')+'<span id="countdown"></span></span>';
function switchView(){
 const list=layout==='grid';
 const label=list?'Show large chart':'Compare all predictions';
 const glyph=list?icon('arena'):'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/></svg>';
 return `<button class="viewSwitch" aria-label="${label}" title="${label}" data-do="layout">${glyph}<span>${list?'Chart':'Grid'}</span></button>`;
}
function chooseEvent(r){
 const event=r.events.find(e=>e.id===selected)||r.events.find(e=>!r.votes[e.id])||r.events[0];
 selected=event.id;
 return event;
}
const destinations=[
 ...launchLinks,
 ['play','arena','Crypto arena'],['play/trending','activity','Trending events'],
 ['play/world','go','Global Events'],['play/sports','ranks','Esports & Sports'],
 ['challenge','spark','Orbi Challenge'],['picks','insights','My Picks'],
 ['pool','pool','Rewards · Test pool'],['ranks','ranks','Leaderboard'],
 ['room','me','My room'],['duels','duels','Duels'],['play/saved','pass','Watchlist'],
 ['cup','ranks','Championship & teams'],['wrapped','pass','Oracle Wrapped'],
 ['invite','invite','Invite friends'],['community','community','Community'],
 ['me','me','My profile'],['pass','pass','Season pass'],['insights','insights','Oracle Intelligence'],
 ['following','community','Following'],['token','token','Token dashboard']
];
function marketRows(match){
 const r=all?.[mode];
 return (r?.events||[]).map(e=>{
   const bonus=e.id==='community'?' · Bonus':'';
   if(!match(titles[e.asset]+' '+e.asset+bonus+' USD crypto'))return '';
   const current=screen==='play'&&category==='crypto'&&layout==='focus'&&e.id===selected;
   const state=r.votes[e.id]?'Sealed':r.lock<=now()?'Locked':'';
   return `<button class="found" data-do="instrument" data-val="${esc(e.id)}" aria-pressed="${current}">
     ${coin(e.asset)}<span><b>${titles[e.asset]}${bonus}</b><small>${e.asset} · ${modes[mode].duration} target ${dollar(e.level)}</small></span>
     ${state?'<small>'+state+'</small>':''}${icon(current?'check':'right')}</button>`;
 }).join('');
}
function results(value){
 const words=value.trim().toLowerCase().split(/\s+/);
 const match=s=>words.every(w=>s.toLowerCase().includes(w));
 const group=(title,items)=>items?'<section><h3>'+title+'</h3>'+items+'</section>':'';
 const markets=marketRows(match);
 const at=now();
 const found=(a?.fixtures||[])
   .filter(e=>!e.outcome&&match([e.question,e.series,e.kind,e.category].join(' ')))
   .sort((x,y)=>Number(x.lock<=at)-Number(y.lock<=at)||x.lock-y.lock);
 const events=(value.trim()?found:found.slice(0,3)).map(e=>{
   const series=e.series||'Event',deadline=stamp(e.lock);
   const sameDate=series.endsWith(deadline.split(' · ')[0]);
   const status=at>=e.lock?'Locked':'Locks '+(sameDate?stamp(e.lock,true):deadline)+' UTC';
   const title='<span><b>'+esc(e.question)+'</b><small>'+esc(series)+' · '+status+'</small></span>';
   return btn('eventInfo',icon(e.category==='sports'?'ranks':'activity')+title+icon('right'),e.id,'found');
 }).join('');
 const links=destinations.filter(([, ,title])=>match(title)).map(([path,glyph,title])=>
   `<a class="found" href="#${path}">${icon(glyph)}<span>${title}</span>${icon('right')}</a>`).join('');
 return group('Markets',markets)+group('Events',events)+group('Explore',links)||empty('No matches. Try a coin, team or event.');
}
function searchOracle(){
 show('Search Oracle',`<div class="searchField"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/></svg><input type="search" id="queryOracle" autocomplete="off" spellcheck="false" aria-label="Search markets, events and pages" placeholder="Coin, event or page"></div>
   <div class="finder" id="searchResults">${results('')}</div>`);
 const input=$('queryOracle'),list=$('searchResults');
 input.focus();
 input.addEventListener('input',()=>{
   list.innerHTML=results(input.value);
   list.scrollTop=0;
 });
 input.addEventListener('keydown',e=>{
   if(e.isComposing)return;
   const first=list.querySelector('.found');
   if(e.key==='Enter'){e.preventDefault();first?.click()}
   if(e.key==='ArrowDown'){e.preventDefault();first?.focus()}
 });
 list.addEventListener('keydown',e=>{
   if(!['ArrowUp','ArrowDown'].includes(e.key))return;
   const items=Array.from(list.querySelectorAll('.found')),index=items.indexOf(e.target.closest('.found'));
   e.preventDefault();
   if(!index&&e.key==='ArrowUp')input.focus();
   else items[index+(e.key==='ArrowUp'?-1:1)]?.focus();
 });
}
function setLayout(view){
 layout=view;
 try{localStorage.setItem('oracle.arenaView',layout)}catch{}
}

function play(){
 if(category!=='crypto')return chapter(category,eventFilter)+eventBoard(a.fixtures,category,eventFilter,now(),btn,a.hub);
 const r=all[mode];
 if(inline&&pin)return liveView(pin,a,me,now(),wide,true);
 const other=Object.keys(modes).find(k=>all[k]?.lock>now()&&all[k].events.some(e=>!all[k].votes[e.id]));
 const switcher=Object.entries(modes).map(([k,m])=>
   `<button data-do="mode" data-val="${k}" aria-pressed="${k===mode}" aria-label="${m.name} ${m.duration}" title="${m.name} · ${m.duration}" class="${k===mode?'active':''}"><span>${m.name}</span><small>${m.duration}</small></button>`).join('');
 const open=r&&r.lock>now();
 const picker=`<div class="switcher" role="group" aria-label="Round duration">${switcher}</div>`;
 const event=r?.events.length?chooseEvent(r):null;
 const focus=layout==='focus';
 const left=focus&&event?'':'<h2>Make a prediction</h2>';
 const controls=`<div class="marketTools">${left}${picker}${focus&&event?liveLink(mode,event):''}${switchView()}</div>`;
 const more=(!open||r.events.every(e=>r.votes[e.id]))&&other&&other!==mode?
   '<p class="more">'+btn('mode','Play '+modes[other].name+' →',other,'soft')+'</p>':'';
 if(!event)return '<div class="desk panel">'+controls+empty('Waiting for updated Coinbase prices.')+'</div>';
 if(focus)return '<div class="desk panel centerTrade">'+controls+predict(event,r,true)+'</div>'+more;
 return `<div class="comparison">
    <div class="desk panel">${controls}
      <div class="gridMeta line">${timer()}<small>Results ${stamp(r.end)} UTC · Coinbase</small></div>
    </div>
    <div class="markets">${r.events.map(e=>predict(e,r)).join('')}</div>
  </div>${more}`;
}
function afterRound(){
 const leaders=a.board.slice(0,5);
 const quick=extras.map(([id,s,name,caption])=>
   `<a href="#${id}"><span>${icon(s)}</span><div>${name}<small>${caption}</small></div>${icon('right')}</a>`).join('');
 return `<div class="below arenaLists">
   <div class="arenaRail">
    <div class="panel">
     <div class="line"><h3>${icon('ranks')}Season leaders</h3><a href="#ranks">Full ranking ${icon('right')}</a></div>
     ${leaderRows(leaders,false,true)}
    </div>
    <div class="panel quick">${quick}</div>
   </div>
   ${recent(leaders.length+3)}
 </div>`;
}
function leaderRows(rows,week=false,compact=false){
  return rows.map(p=>'<div class="standing row '+(p.id===me.id?'mine':'')+'"><b class="place">'+medal(week?p.week_rank:p.position)+'</b>'+player(p)+(p.streak>=3?'<span class="hot" title="Win streak">'+buttonIcon('fire')+p.streak+'</span>':'')+
   (compact?'':'<small>'+rank(p.points).name+'</small>')+'<strong>'+fmt(week?p.weekly:p.points)+' XP</strong></div>').join('')||empty('Seal your first prediction to enter the leaderboard.');
}
function leaders(){
  const wk=period==='week';
  const list=a.board.filter(p=>(!wk||p.active)&&((wk?p.week_rank:p.position)<=100||p.id===me.id)).sort((x,y)=>wk?x.week_rank-y.week_rank:x.position-y.position);
  return title('Leaderboard',a.people+' predictors · Top 100 and your rank. Weekly XP resets Monday at 00:00 UTC.','<a class="primary" href="#cup">Championship &amp; teams →</a>')+
    '<div class="switcher">'+[['season','Season Zero'],['week','This week'],['all','All time']].map(([v,t])=>btn('period',t,v,period===v?'active':'')).join('')+'</div>'+
    hub.podium(list,wk)+'<div class="panel board">'+leaderRows(list,wk)+'</div><p>Season Zero includes all predictions since the league opened. Future seasons will keep your lifetime XP.</p>';
}
function profile(p,mine=false){
  if(!p)return empty('This profile is unavailable.');
  p={...stats,...p};
  const info=statsFor(p),r=rank(p.points),style=styleFor(p.look);
  const league=division((mine?a.division:a.visitorLeague)?.previous);
  const cover=style.step>=2?'':'<img class="orbiCover" src="./arena/orbi-cover.jpg" width="1500" height="500" alt="Oracle · Predict the next move.">';
  return title(mine?'My profile':'Player profile','Season Zero · '+(p.member?'Predictor #'+p.member:'Join a round to rank'),mine?btn('account','Edit profile','','primary'):'<a href="#ranks">← Leaderboard</a>')+
   '<div class="panel profileBanner '+(cover?'withOrbi':style.css)+'"><div class="profileTop"><div class="line"><div class="person big division '+league+'">'+styledFace(p)+'<div><h2>@'+esc(p.alias)+linked(p)+'</h2><p>'+(style.step>=3?style.title+' · ':'')+r.name+' · '+fmt(p.points)+' XP · <a href="#cup">'+league+'</a></p></div></div>'+
    (p.position?'<div class="actions">'+(mine?'<a class="soft" href="#pass">Season Pass</a>':btn('duel','Challenge',p.id,'primary'))+btn('copy','Copy profile link',p.id,'soft')+(mine&&p.wins?btn('share','Share on X','','primary'):'')+'</div>':'')+'</div>'+cover+'</div>'+
    '<div class="numbers">'+label('Global rank',p.position?'#'+p.position:'—')+label('Win rate',info.rate)+label('Wins',p.wins)+label('Losses',p.played-p.wins)+label('Win streak',p.streak)+label('Best streak',p.best)+'</div>'+
    meter(r.pct)+'<p>'+(r.next?fmt(r.next.min-p.points)+' XP to '+r.next.name:'Highest rank achieved')+'</p></div>'+
    (mine?'<div class="actions myLinks"><a href="#picks">My Predictions →</a><a href="#wrapped">Oracle Wrapped →</a></div>':'')+
    record(a.panel===(mine?'me':'player')?a.crowd:null)+
    (mine?evolutionPanel(p.points,a.shop?.worn):'')+roomPreview(p,mine)+statsPanel(p,a.hub||{},mine,btn)+
    '<div class="below"><div class="panel"><h3>Achievements</h3>'+badges(p).map(([name,text,done])=>'<div class="row person '+(done?'earned':'dim')+'"><span class="token">'+(done?'✦':'○')+'</span><div><b>'+name+'</b><small>'+text+'</small></div></div>').join('')+'</div>'+
    '<div class="panel"><h3>Ranks</h3>'+tiers.map(([name,n],i)=>line((r.name===name?'● ':'')+name,fmt(n)+' XP')).join('')+'</div></div>'+
    (mine?historyList():'');
}
function statsFor(p){return {rate:p.played?Math.round(p.wins*100/p.played)+'%':'—'}}
function historyList(){
  return eventHistory(a.fixtures,btn)+'<div class="panel history"><h3>Crypto prediction history</h3>'+
    (a.calls.map((c,i)=>'<div class="row record"><div><b>'+c.asset+' · '+modes[c.mode].name+'</b><small>'+stamp(c.end)+' UTC</small></div>'+
    '<div>Above '+dollar(c.target)+' · '+(c.side==='yes'?'Yes':'No')+'<small>'+(c.close?'Finished at '+dollar(c.close)+(a.history?.[i]?.end===c.end?' · '+a.history[i].rp+' RP':''):'Awaiting result')+'</small></div>'+
    (c.hit===null?pill('Pending'):c.hit?btn('share','+'+c.xp+' XP · Share',i,'soft'):pill('Miss','off'))+'</div>').join('')||empty('Your crypto picks will appear here.'))+'</div>';
}
function pool(){
  const r=data.round,budget=BigInt(r.pool)+BigInt(r.carry);
  const rp=a.rp||{mine:0,total:0};
  const pct=rp.total?100*rp.mine/rp.total:0;
  const est=rp.total?budget*BigInt(rp.mine)/BigInt(rp.total):0n;
  return title('Reward pool','See how today’s test pool is split. No deposits, token purchases or real payouts.',btn('help','How it works','','soft'))+
   '<div class="panel reward"><div class="line"><div>'+pill(icon('pool')+' SIMULATED SOL')+'<h1>'+coins(budget)+' SOL</h1></div><span class="counter">'+icon('clock')+'<span id="countdown"></span></span></div>'+
   '<div class="numbers">'+label('Your Reward Points',fmt(rp.mine))+label('Total RP today',fmt(rp.total))+label('Current share',pct.toFixed(2)+'%')+label('Estimated reward',coins(est)+' SOL')+'</div>'+
   '<p>Your first 3 predictions per mode and settlement day can earn 10 Reward Points each. The daily community question counts separately. XP, quests, duels and referrals never increase your share. Midnight results count toward the day just ended.</p></div>'+
   '<div class="below"><div class="panel"><h3>Test fund</h3>'+line('Simulated daily fees',coins(r.gross)+' SOL')+line('Rewards · 80%',coins(r.pool)+' SOL')+
   line('Development · 15%',coins(r.dev)+' SOL')+line('Reserve · 5%',coins(r.reserve)+' SOL')+line('Carried forward',coins(r.carry)+' SOL')+'</div>'+
   '<div class="panel"><h3>All-time allocations</h3>'+line('Total simulated',coins(a.distributed)+' SOL')+line('Your total',coins(data.balance)+' SOL')+
   '<p>No token is live. Creator fees and on-chain transfers are disabled. XP has no cash value and does not guarantee future rewards.</p><a href="#me">Your predictions →</a> &nbsp; <a href="#token">Token dashboard →</a></div></div>'+
   '<div class="panel history"><div class="line"><h3>Daily allocations</h3>'+btn('export','Export JSON','','soft')+'</div>'+
   (data.history.map(h=>line(stamp(h.start).split(' · ')[0]+' · '+(h.rewardPoints==null?fmt(h.points)+' XP (legacy)':fmt(h.rewardPoints)+' RP')+'<br><small>Your share '+coins(h.mine?.award||0)+' SOL</small>',coins(h.paid)+' SOL '+btn('ledger','Details',h.start,'link'))).join('')||empty('No completed days yet.'))+'</div>';
}
function community(){
  const can=now()<data.round.lock;
  return title('Community','Propose a bonus price target for tomorrow. The most popular target wins. Ties use the sorted target ID.')+
    '<div class="below"><div><div class="panel"><h3>Tomorrow’s challenge</h3>'+
    (can&&!data.proposals.some(x=>x.mine)?'<div class="actions voting"><select id="asset" aria-label="Asset">'+names.map(v=>'<option>'+v+'</option>').join('')+'</select><select id="shift" aria-label="Target">'+[1,3,5,-1,-3,-5].map(v=>'<option value="'+v+'">'+(v>0?'+':'')+v+'%</option>').join('')+'</select>'+btn('propose','Submit & vote','','primary')+'</div>':'')+
    (data.proposals.map(x=>line(x.asset+' '+(x.shift>0?'+':'')+x.shift+'% '+(x.mine?'· yours':''),x.votes+' votes '+(data.voted===x.id?pill('Voted','live'):can?btn('vote','Vote',x.id,'soft'):''))).join('')||empty('No proposals yet.'))+
    '<p>'+(can?'One proposal and one movable vote per profile. Voting closes at 18:00 UTC.':'Voting is closed for today.')+'</p></div></div>'+recent()+'</div>';
}
function watchRound(){
 const [,m,asset]=location.hash.split('/');
 pin??=pinRound(all,m,asset,now());
 return liveView(pin,a,me,now(),wide)+record(a.panel==='live'?a.crowd:null);
}
function swipe(){
 const next=swipePage(deck(all,a.fixtures,now()),skipped,currentCard?.key);
 currentCard=next.card;
 return next.html;
}
function onSwipe(side,key){
 if(screen!=='swipe'||!key||key!==currentCard?.key||$('modal').open)return;
 if(currentCard.lock<=now()){render();return}
 if(side==='skip'){skipped.add(key);render();return}
 if(!['yes','no'].includes(side))return;
 return act(currentCard.market?'select':'chooseEvent',key+':'+side);
}
function render(){
  if(pin&&pin.round.end<now()-3600000&&!pin.official&&!a.finals?.[pin.key]){
    pin=pinRound(all,pin.mode,pin.event.id,now());if(inline){inline=false;wide=false;pin=null}
  }
  if(pin&&all[pin.mode]?.start===pin.round.start)pin.side=all[pin.mode].votes[pin.event.id]?.side;
  const mascot=document.querySelector?.('.meetOrbi');
  if(mascot){
    const progress=evolution(me.points);
    mascot.dataset.stage=progress.index;
    mascot.title=progress.name+' · Lv. '+progress.level;
    $('orbiWear').innerHTML=adorn(a.shop?.worn);
  }
  document.documentElement.classList?.toggle('wideChart',wide);
  $('user').innerHTML=styledFace(me)+'<b>@'+esc(me.alias)+'</b>'+icon('down');
  $('user').disabled=false;
  if($('user').dataset)$('user').dataset.division=division(a.division?.previous);
  $('online').textContent=a.online+' online';
  $('hero').hidden=screen!=='play';
  if(screen==='play'){
    const {hint,cta}=boxFeatureState(a.shop);
    $('boxHint').textContent=hint;
    $('boxCtaText').textContent=cta;
  }
  const total=BigInt(data.round.pool)+BigInt(data.round.carry);
  const compact=(total+5000000n)/10000000n*10000000n;
  $('poolSize').textContent=(compact===total?'':'≈')+coins(compact)+' SOL';
  $('poolSize').title=coins(total)+' simulated SOL';
  $('channels').innerHTML=channelLinks(category);
  $('summary').innerHTML=profileSummary();
  strip();
  document.documentElement.dataset.page=screen;
  document.querySelectorAll('[data-tab]').forEach(n=>{
    const current=n.dataset.tab===screen;
    n.classList.toggle('active',current);
    if(current)n.setAttribute('aria-current','page');else n.removeAttribute('aria-current');
  });
  const needData=['picks','wrapped','challenge','beat','boxes'].includes(screen)&&data.view!==location.hash;
  $('screen').innerHTML=needData?'<div class="empty">Loading…</div>':({play,
   live:watchRound,swipe,boxes:()=>shopPage(a.shop,me),
   evolution:()=>title('Orbi Evolution','Play predictions to grow your companion.', '<a href="#room">My room →</a>')+evolutionPanel(me.points,a.shop?.worn)+record(a.panel==='evolution'?a.crowd:null),
   challenge:()=>challengePage(a.challenge),beat:()=>beatPage(a.beat,panel.beat,now()),
   wrapped:()=>wrappedPage(a.wrapped,me,panel.filter),picks:()=>pickJournal(a.journal,panel.filter,now())+record(a.crowd),
   room:()=>studio.display(a,me,focusId)+gallery(a,me,focusId),ranks:leaders,pool,community:()=>communityBoard(a.hub||{},btn)+community(),cup:()=>leagueInfo(a.division)+championships(a.hub||{},me,btn),following:()=>following(a.hub||{}),admin:()=>moderation(a,btn,now()),duels:()=>duelsPage(a,me,now(),room,tools),pass:()=>hub.pass(a,me,now()),token:hub.token,insights:()=>hub.intelligence(a),invite:()=>hub.invite(a,me),me:()=>profile(me,true),player:()=>profile(a.board.find(p=>p.id===focusId)||(a.focus?.id===focusId&&a.focus),me.id===focusId)})[screen]();
  if(screen==='play')$('screen').insertAdjacentHTML?.('beforeend',shortcuts);
  $('afterRound').hidden=screen!=='play';
  $('afterRound').innerHTML=screen==='play'?socialStrip(a.fixtures||[],a.hub||{},btn,now())+discovery()+afterRound():'';
  paintQuotes();tick();
}
function tick(){
  poolCountdown();
  const over=tickOrbits(now());
  if(screen==='challenge'&&a.challenge&&(over||now()>=a.challenge.reset)&&Date.now()>chartCheck){chartCheck=Date.now()+4000;nextRefresh=0}
  if(screen==='play'&&category!=='crypto'){
    if(refreshLocks(now()))render();
    return;
  }
  if(screen==='swipe'&&currentCard&&now()>=currentCard.lock){render();return}
  if(screen==='live'||inline){
    if(!pin)return;
    const done=verdict(pin,a.finals,now()),r=pin.round;
    tickLive(pin,done,now());
    if(r.lock<=now()&&document.querySelector?.('[data-do="joinLive"]')){render();return}
    if(!done&&now()>=r.lock&&(!a.finals?.[pin.key]||now()>=r.end)&&Date.now()>nextPoll){
      nextPoll=Date.now()+6000;nextRefresh=0;
    }
    return;
  }
  if(screen==='play'&&layout==='focus'&&all[mode]?.end>now()&&all[mode].end-now()<=60000&&
    dismissed!==mode+':'+all[mode].start&&all[mode].lock<=now()){
    pin=pinRound(all,mode,selected,now());
    if(pin){inline=true;render();return}
  }
  const c=$('countdown');if(!c||!data)return;
  const r=screen==='pool'?data.round:all[mode];
  if(!r){c.textContent='Updating prices';return}
  const isPool=screen==='pool',locked=now()>=r.lock,until=(locked||isPool?r.end:r.lock)-now();
  c.textContent=until<=0?'Settling…':(isPool?'Allocation in ':locked?'Results in ':'Locks in ')+clock(until);
  if(!isPool&&locked&&$('screen').querySelector('.choices'))render();
}
function route(){
  pin=null;inline=false;wide=false;nextPoll=0;
  const [hash,id]=location.hash.slice(1).split('/');
  const selectedChannel=hash==='play'&&['live','saved','trending'].includes(id)?'trending':hash==='play'&&['world','sports'].includes(id)?id:'crypto';
  if(category!==selectedChannel||selectedChannel==='trending')eventFilter=['live','saved'].includes(id)?id:'all';
  category=selectedChannel;
  room=hash==='duels'&&/^[0-9a-f-]{36}$/.test(id)?id:undefined;
  try{
    if(hash==='invite'&&/^[1-9][0-9]{0,13}$/.test(id))localStorage.setItem(referralKey,id);
    const saved=localStorage.getItem(referralKey);ref=saved&&/^[1-9][0-9]{0,13}$/.test(saved)?Number(saved):undefined;
  }catch{}
  screen=hash==='invite'&&id?'play':['play','live','swipe','boxes','evolution','challenge','picks','beat','wrapped','cup','following','admin','ranks','pool','community','me','player','room','duels','pass','token','invite','insights'].includes(hash)?hash:'play';
  panel=section(screen,location.hash);
  if(['live','boxes','swipe','evolution'].includes(screen))panel.panel=screen;
  focusId=['player','room'].includes(screen)&&/^[1-9][0-9]{0,13}$/.test(id)?Number(id):undefined;
  $('hero').hidden=screen!=='play';
  if(screen!=='room'||focusId)studio.clear();
  document.documentElement.dataset.page=screen;
  if(data)render();
}
function settings(){
  show('Your profile','<div class="line"><a class="player" href="#me">'+face(me.avatar)+'@'+esc(me.alias)+' →</a>'+pill(rank(me.points).name)+'</div>'+
    '<div class="line myLinks"><a href="#picks">My Predictions →</a><a href="#wrapped">Oracle Wrapped →</a></div><p>Choose an avatar</p><div class="avatars">'+avatar.map((v,i)=>btn('avatar',portrait(i),i,i===me.avatar?'chosen':'')).join('')+'</div>'+
    '<label for="nick">Public name · once every 24 hours</label><div class="actions"><input id="nick" maxlength="18" placeholder="Letters, numbers or _" autocomplete="off">'+btn('rename','Save','','primary')+'</div>'+
    '<hr><h3>Keep your progress</h3><p>'+(data.registered?'Save your private recovery code before clearing site data. Anyone with it can use your profile.':'Save your name or make a prediction to get a recovery code.')+'</p>'+
    '<div class="actions">'+(data.registered?btn('reveal','Show recovery code','','soft'):'')+btn('recover','Restore profile')+'</div><hr>'+
    (me.verified?pill('✓ Solana wallet linked','live'):'<h3>Optional wallet link</h3><p>Sign one message to link one wallet to this profile. Linking is permanent. No transaction, payment or balance check. Keep your recovery code for sign-in.</p><div class="actions">'+btn('wallet','Phantom','Phantom','soft')+btn('wallet','Solflare','Solflare','soft')+'</div>')+
    '<hr><a href="#room">My room →</a><br><a href="#me">Full profile &amp; prediction history →</a>');
}
function meetOrbi(){
  show('Meet Orbi',
   '<div class="orbiSky"><img src="./arena/orbi.png" width="192" height="192" alt="Orbi wearing a violet hood and holding a glowing crystal ball"></div>'+
   '<p>Orbi is the keeper of the Oracle observatory. Spot the mint star on the hood when you visit your room. Your picks unlock new cloaks, companions and treasures.</p>'+
   '<div class="actions"><a class="primary" href="#evolution">Orbi Evolution</a><a class="soft" href="#boxes">Mystery Boxes</a><a href="#room">My room →</a></div>'+
   '<h3>Get the artwork</h3><div class="orbiDownloads">'+
   '<a href="./arena/orbi-512.png" download="Oracle-avatar.png">Avatar</a>'+
   '<a href="./arena/orbi-cover.jpg" download="Oracle-header.jpg">Cover</a>'+
   '<a href="./arena/orbi.png" download="Orbi.png">Mascot</a>'+
   '<a href="./arena/mark.svg?v=orbi1" download="Orbi.svg">Logo</a></div>');
}
function help(){
  show('How to play','<button class="orbiIntro" data-do="orbi"><img src="./arena/orbi.png" width="76" height="76" alt="">Meet Orbi →</button><h3>World events, esports and sports</h3><p>Choose a category and open Rules &amp; source to see what counts. A correct event earns 50 XP or 100 XP for the Daily Challenge. These events are separate from crypto quests and pool shares. A void event has no effect on your score.</p><h3>1. Choose a crypto round</h3><p>Choose a coin or use the grid button to compare all predictions. Pick Yes if you think the next Coinbase opening price will be above the target. A tie counts as No. Times use UTC.</p>'+
   Object.values(modes).map(m=>line(m.name+' · '+m.duration+'<small>Locks after '+m.locks+'</small>',m.xp+' XP')).join('')+
   '<h3>2. Seal your choice</h3><p>One answer per question. You can see the vote split after sealing. Crypto answers become public under your alias after settlement. Event picks stay in your private history.</p>'+
   '<h3>3. Earn XP</h3><p>A correct call adds XP to your Season Zero rank. Crypto calls settle automatically, with a delay if prices are unavailable. Streaks count consecutive correct answers in settlement order.</p>'+
   '<p>Earn 10 Reward Points per correct pick on the first three calls in each mode per settlement day, plus the community question. Your pool share equals your RP divided by total RP. Extra predictions, quests and referrals earn XP only. Unallocated amounts roll over. No real SOL is transferred.</p>'+
   '<a href="./rewards/index.html?practice">Try local practice →</a>');
}
async function wallet(name){
 const w=name==='Phantom'?window.phantom?.solana:window.solflare;
 check(w?.signMessage&&w.connect,'Open this website in a browser with '+name+' installed.');
 const result=await w.connect(),pub=result.publicKey||w.publicKey,address=pub.toString();
 const {nonce}=await request({type:'challenge'});
 const msg='Oracle Arena • shutdwn.github.io/oracle/\nLink this Solana wallet to my Oracle profile.\nNo payment or transaction.\nWallet: '+address+'\nNonce: '+nonce;
 const signed=await w.signMessage(new TextEncoder().encode(msg),'utf8');
 const encode=bytes=>btoa(String.fromCharCode(...bytes));
 await update({type:'verify',nonce,publicKey:encode(pub.toBytes()),signature:encode(signed.signature||signed)},'Wallet linked.');
}
async function update(action,msg){
 const fresh=await request(action);
 close();accept(fresh);toast(msg);
}
async function details(start){
 const h=data.history.find(x=>x.start===+start);
 const {calls}=await request({type:'ledger',round:+start});
 show('Daily ledger', '<p>'+stamp(h.start)+' UTC · '+coins(h.paid)+' simulated SOL allocated · '+coins(h.remaining)+' carried</p>'+
 (calls.map(c=>line('@'+esc(c.player)+' · '+c.asset+' / '+modes[c.mode].name+'<small>Above '+dollar(c.target)+' · '+(c.choice==='yes'?'Yes':'No')+' · Closed '+dollar(c.close)+'</small>','+'+c.xp+' XP'+(c.rp==null?'':' · '+c.rp+' RP'))).join('')||empty('No calls on this day.')));
}
async function share(i,event){
 const win=event||(i===''?a.calls.find(c=>c.hit):a.calls[+i]);
 const link=baseURL+'#player/'+me.id;
 card=await shareCard(me,win,link);
 showPostcard();
}
function showPostcard(){
 show('Share your result','<div id="preview"></div><p>Download the card and attach it to your post on X, or share the image from your device.</p>'+
  '<div class="actions"><a class="primary" target="_blank" rel="noopener noreferrer" href="'+esc(card.href)+'">Post on X ↗</a>'+btn('save','Save PNG','','soft')+(card.native?btn('send','Share image'):'')+'</div>');
 $('preview').append(card.canvas);
}

function poolCountdown(){
 const timer=$('poolTime');
 if(data&&timer)timer.textContent=data.round.end<=now()?'Calculating':clock(data.round.end-now());
}
function discovery(){
 const list=trend(a.fixtures||[],now()).slice(0,3);
 if(!list.length||category!=='crypto')return '';
 return `<section class="panel discovery"><div class="line"><h3>${buttonIcon('trend')} Trending</h3><a href="#play/trending">All events →</a></div>${list.map(e=>`<button data-do="eventInfo" data-val="${e.id}"><span>${esc(e.question)}</span><small>${e.total} picks · +${e.xp} XP</small>${icon('right')}</button>`).join('')}</section>`;
}
function adminReview(item){
 return show('Review event',resolutionForm(item,now(),btn));
}
function input(id){return $(id)?.value?.trim()||''}
async function socialAction(op,fields={},message='Saved'){
 const response=await request({type:'social',op,...fields});
 close();accept(response);toast(message);
}
async function onSocial(t,v){
 const h=a?.hub||{};
 const item=a?.fixtures?.find(e=>e.id===v);
 const value=yes=>yes?'no':'yes';
 switch(t){
  case 'thread':show('Comments',conversation(item,h,me,btn));break;
  case 'watch':{
   const saved=h.watched?.includes(v);
   await socialAction(t,{id:v,value:value(saved)},saved?'Removed from watchlist.':'Saved to Watchlist.');break;
  }
  case 'follow':{
   const active=h.following?.some(p=>p.id===+v);
   await socialAction(t,{id:v,value:value(active)},active?'Unfollowed.':'Following. See updates in your inbox.');break;
  }
  case 'comment':{
   const msg=input('commentBox');check(msg.length>0&&msg.length<=280,'Enter a comment up to 280 characters.');
   await socialAction(t,{id:v,message:msg},'Comment posted.');
   show('Comments',conversation(item,a.hub,me,btn));break;
  }
  case 'hide':await socialAction(t,{id:v},'Comment removed.');break;
  case 'shareEvent':if(item?.side&&item.side===item.outcome)await share('',item);break;
  case 'clubForm':
    show('Create a team','<p>You join as the first member until Monday UTC. One team per week and one team name per founder.</p><label>Public team name<input id="clubName" maxlength="24" placeholder="3–24 characters"></label>'+btn('club','Create & join','','primary'));break;
  case 'club':await socialAction(t,{message:input('clubName')},'Team created.');break;
  case 'joinForm':{
   const team=h.teams.find(x=>x.id===v);
   show('Join '+team.name+'?','<p>Your spot is locked until the weekly reset. Your next eligible championship picks will also count for the team.</p>'+btn('joinClub','Join team',v,'primary'));break;
  }
  case 'joinClub':await socialAction(t,{id:v},'You joined the team.');break;
  case 'publisher':
  case 'proposeEvent':show(t==='publisher'?'Publish an event':'Propose an event',proposalForm(t==='publisher',btn));break;
  case 'publish':
  case 'suggest':{
    const topic=input('topic'),spec={category:topic==='world'?'world':'sports',sport:topic,question:input('question'),source:input('proof'),rule:input('rule'),lock:Date.parse(input('closing')+'Z'),review:Date.parse(input('review')+'Z')};
    check(spec.question.length>=10&&spec.rule.length>=12&&/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/i.test(spec.source),'Use a full question, clear rules and an HTTPS source.');
    check(spec.lock>now()&&spec.review>=spec.lock,'Choose a future lock and a later review time in UTC.');
    await socialAction(t,{spec},t==='publish'?'Event queued for publication.':'Community proposal added.');break;
  }
  case 'support':await socialAction(t,{id:v,value:value(h.proposals.find(x=>x.id===v)?.supported)},'Vote updated.');break;
  case 'resolveForm':adminReview(item);break;
  case 'resolve':{
    const verdict=input('verdict'),message=input('note'),url=input('proof');
    check(verdict&&message.length>=3&&/^https:\/\//.test(url),'Choose a result and supply a note with an HTTPS source.');
    await socialAction(t,{id:v,value:verdict,message,url},'Result queued for review.');break;
  }
  case 'approve':
  case 'reject':await socialAction(t,{id:v},'Review queued. Check recent operations.');break;
  case 'install':await install(show);break;
  default:return false;
 }
 return true;
}

async function act(t,v){
 if(['inspectBox','checkout','buyBox','checkBox','wearItem'].includes(t)){
   check(screen==='boxes'&&a?.shop,'Open the shop to refresh your collection.');
   return storeAction(t,v,{shop:a.shop,me,show,request,refresh,close,toast});
 }
 if(t==='swipe')return onSwipe(v,currentCard?.key);
 if(t==='replayDeck'){skipped.clear();render();return}
 if(t==='wideChart'&&pin){
   wide=!wide;
   $('liveStage').classList.toggle('cinema',wide);
   document.documentElement.classList.toggle('wideChart',wide);
   const b=document.querySelector('[data-do="wideChart"]');
   b.setAttribute('aria-pressed',String(wide));
   b.setAttribute('aria-label',b.title=wide?'Exit fullscreen':'Fullscreen');
   b.innerHTML=wide?icon('close'):expand;
   return;
 }
 if(t==='leaveFinal'||t==='nextLive'){
   if(pin)dismissed=pin.key;
   if(t==='nextLive'&&pin)pin=pinRound(all,pin.mode,pin.event.id,now());
   if(inline){inline=false;pin=null}
   wide=false;render();return;
 }
 if(t==='joinLive'){
   const [m,id]=v.split(':');
   check(pin&&all[m]?.start===pin.round.start&&all[m].lock>now(),'Entries closed.');
   mode=m;selected=id;setLayout('focus');location.hash='play';return;
 }
 if(t==='beginChart'||t==='answerChart'){
   const [value,side]=v.split(':');
   check(a.challenge&&screen==='challenge','Open today’s challenge first.');
   const buttons=document.querySelectorAll('[data-do="'+t+'"]');
   buttons.forEach(b=>{b.disabled=true});
   try{
     const response=await request({type:'social',op:t,id:a.challenge.day,value,side});
     chartCheck=0;accept(response);
   }finally{buttons.forEach(b=>{b.disabled=false})}
   return;
 }
 if(t==='orbitCard'){
   card=await drawPost(v,a,me,baseURL);
   showPostcard();return;
 }
 if(t==='beatAsk'){
   show('Beat My Prediction','<p>Invite one player to answer this question. Your pick stays hidden until the result. Both players can then see and share the comparison, including your names and choices.</p><p>No extra points. The first friend to answer takes the seat.</p><div class="actions">'+btn('close','Cancel')+btn('beatMake','Create invite',v,'primary')+'</div>');return;
 }
 if(t==='beatMake'){
   const response=await request({type:'social',op:'makeBeat',id:v});
   const f=response.arena?.beat;
   check(f?.token,'This challenge is unavailable.');
   close();accept(response);
   show('Beat My Prediction',f.guest?'<p>A friend accepted your challenge.</p><a href="#beat/'+f.token+'">View challenge →</a>':
     '<p>Send this link to one friend before '+stamp(f.lock)+' UTC.</p><code>'+baseURL+'#beat/'+f.token+'</code><div class="actions">'+btn('beatCopy','Copy invite link',f.token,'primary')+'<a href="#beat/'+f.token+'" class="soft">View challenge</a></div>');
   return;
 }
 if(t==='beatCopy')return copied(baseURL+'#beat/'+v,'Challenge link copied.');
 if(t==='beatChoose'){
   show('Seal '+(v==='yes'?'Yes':'No')+'?', '<p>Your answer is final. Both players can see and share your names and choices after settlement. This friendly match is separate from your regular picks.</p><div class="actions">'+btn('close','Go back')+btn('beatConfirm','Seal answer',v,'primary')+'</div>');return;
 }
 if(t==='beatConfirm')return socialAction('respondBeat',{id:panel.beat,side:v},'Answer sealed.');
 if(t==='roomHeart'){
   check(+v===focusId&&a.visit?.id===focusId,'Open a saved room.');
   return socialAction('roomHeart',{id:v,value:a.gallery?.liked?'no':'yes'},a.gallery?.liked?'Like removed.':'Room liked.');
 }

 if(t==='studio'){
   check(screen==='room'&&a,'Open your room to edit.');
   const visiting=focusId&&focusId!==me.id;
   if(v.startsWith('share:')){
     const id=visiting?a.visit?.id:me.id;
     check(id&&(!visiting||id===focusId),'Save your room first.');
     return copied(baseURL+'#room/'+id,'Room link copied.');
   }
   check(!visiting,'Only the owner can change this room.');
   if(v.startsWith('save:')){
     const response=await request(studio.payload());
     check(response.arena?.studio?.design===studio.payload().value,'Save unavailable. Retry.');
     studio.saved();accept(response);toast('Room saved.');return;
   }
   studio.edit(v,me,a.studio);
   $('screen').innerHTML=studio.display(a,me,focusId)+gallery(a,me,focusId);
   $('screen').querySelector('[data-do="studio"][data-val="'+v+'"]')?.focus({preventScroll:true});
   return;
 }
 if(await onSocial(t,v))return;
 switch(t){
 case 'more':more();break;
 case 'feed':show('Live activity',a.feed.map(x=>'<div class="row feed">'+player(x)+'<span>'+activity(x)+'</span><small>'+stamp(x.time,true)+'</small></div>').join(''));break;
 case 'theme':theme();break;
 case 'alerts':show('Notifications',inbox());break;
 case 'skipRef':referralReset();strip();break;
 case 'style':await update({type:'style',look:Number(v)},'Style updated.');break;
 case 'ref':await copied(baseURL+'#invite/'+me.id,'Referral link copied.');break;
 case 'roomLink':await copied(baseURL+'#duels/'+v,'Private duel link copied.');break;
 case 'duel':show(v?'Challenge a player':'Create a private duel',duelForm(btn,v,''));break;
 case 'joinRoom':show('Accept duel',duelForm(btn,'',v));break;
 case 'joinNow':
 case 'createNow':{
   const choices=roomChoice();
   const fresh=await request(t==='createNow'?{type:'duel',opponent:v?Number(v):undefined,choices}:{type:'join',room:v,choices});
   close();accept(fresh);location.hash='duels/'+fresh.arena.createdRoom;
   toast(t==='createNow'?'Duel created. Your picks are sealed.':'Challenge accepted.');break;
 }
 case 'close':close();break;
 case 'orbi':meetOrbi();break;
 case 'help':help();break;
 case 'retry':accept(await request());break;
 case 'account':settings();break;
 case 'eventFilter':eventFilter=v;render();break;
 case 'chooseEvent':
 case 'eventInfo':
 case 'sealEvent':{
   const [id,side,deadline]=v.split(':');
   const item=a.fixtures?.find(e=>e.id===id);
   check(item,'Refresh to see the latest events.');
   if(t!=='eventInfo'){
     check(!item.side&&!item.outcome&&item.lock>now(),'Entries closed or already sealed.');
     check(side==='yes'||side==='no','Invalid choice');
   }
   if(t==='sealEvent'){
     check(+deadline===item.lock,'The schedule changed. Please refresh.');
     await update({type:'pick',mode:'event',id,round:item.lock,side},'Prediction saved. Challenge a friend from My Picks.');
   }else show(side?'Seal prediction?':'Event details',eventDialog(item,now(),side,btn));
   break;
 }
 case 'play':{
   if(screen!=='play'){location.hash='play';break}
   if(data&&category!=='crypto'){
     if(eventFilter==='results'||eventFilter==='mine'){eventFilter='all';render()}
     $('screen').scrollIntoView({block:'start',behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
     $('screen').focus({preventScroll:true});break;
   }
   if(!data){$('screen').scrollIntoView({block:'start'});break}
   const available=Object.keys(modes).find(k=>all[k]?.lock>now()&&all[k].events.some(e=>!all[k].votes[e.id]));
   if(available&&(!all[mode]||now()>=all[mode].lock||all[mode].events.every(e=>all[mode].votes[e.id]))){mode=available;render()}
   $('screen').scrollIntoView({block:'start',behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});$('screen').focus({preventScroll:true});break;
 }
 case 'search':searchOracle();break;
 case 'markets':
   show('Select a market','<div class="finder">'+marketRows(()=>true)+'</div>');
   $('detail').querySelector('[aria-pressed="true"]')?.focus();
   break;
 case 'chart':{
   chartOpen=!chartOpen;
   const button=document.querySelector?.('.chartToggle');
   if(button){
     button.setAttribute('aria-expanded',String(chartOpen));
     button.setAttribute('aria-label',button.title=(chartOpen?'Hide':'Show')+' price chart');
   }
   break;
 }
 case 'layout':setLayout(layout==='grid'?'focus':'grid');render();break;
 case 'instrument':{
   check(all?.[mode]?.events.some(e=>e.id===v),'Market unavailable. Refresh and try again.');
   selected=v;
   if(layout!=='focus')setLayout('focus');
   const fromSearch=!!document.querySelector?.('#queryOracle');
   close();
   if(screen!=='play'||category!=='crypto')location.hash='play';
   else{
     render();
     document.querySelector?.('.marketSelect')?.focus({preventScroll:true});
   }
   if(fromSearch)window.scrollTo(0,0);
   break;
 }
 case 'mode':mode=v;render();if(!all[v]||now()>=all[v].end)accept(await request());break;
 case 'period':period=v;render();break;
 case 'select':{
  const [md,ts,id,s]=v.split(':'),r=all[md];
  check(r?.start===+ts&&r.lock>now(),'Round closed. Refresh for the next round.');
  const e=r.events.find(x=>x.id===id);
  show('Seal prediction?', '<p>'+modes[md].name+' · '+stamp(r.end)+' UTC · +'+r.xp+' XP</p><h3>Will '+e.asset+' finish above '+dollar(e.level)+'?</h3>'+
   '<p>You chose <b>'+(s==='yes'?'Yes':'No')+'</b>. Your choice is final. Your alias and answer become public after settlement. Entry is free.</p>'+
   '<div class="actions">'+btn('close','Go back')+btn('seal',s==='yes'?'Seal Yes':'Seal No',v,'primary')+'</div>');
  break;
 }
 case 'seal':{
  const [md,ts,id,side]=v.split(':');
  await update({type:'pick',mode:md,round:+ts,id,side},'Prediction saved. Open your profile to save your recovery code.');break;
 }
 case 'rename':await update({type:'rename',alias:$('nick').value.trim()},'Name saved.');break;
 case 'avatar':await update({type:'avatar',avatar:Number(v)},'Avatar saved.');break;
 case 'copy':await copied(baseURL+'#player/'+v,'Profile link copied.');break;
 case 'reveal':show('Private recovery code','<p>Store this in a password manager. Never share it. Anyone with this code can use your profile.</p><code>'+esc(getKey())+'</code>');break;
 case 'recover':show('Restore profile','<p>This switches profiles on this device. Save your current recovery code first. Scores cannot be merged.</p><label for="recovery">Recovery code</label><input type="password" autocomplete="off" spellcheck="false" maxlength="64" id="recovery">'+btn('restore','Restore profile','','primary'));break;
 case 'restore':{
  const code=$('recovery').value.trim().toLowerCase();
  const fresh=await request({type:'restore'},code);
  check(fresh.registered&&fresh.arena,'Profile not found');storeKey(code);close();accept(fresh);location.hash='me';break;
 }
 case 'wallet':await wallet(v);break;
 case 'vote':await update({type:'vote',round:data.round.start,id:v},'Vote saved.');break;
 case 'propose':await update({type:'propose',round:data.round.start,asset:$('asset').value,shift:Number($('shift').value)},'Target proposed.');break;
 case 'ledger':await details(v);break;
 case 'export':{
   const ledger=await request({type:'audit'});
   const file=document.createElement('a');
   file.href=URL.createObjectURL(new Blob([JSON.stringify(ledger,null,2)],{type:'application/json'}));
   file.download='oracle-settlements.json';file.click();setTimeout(()=>URL.revokeObjectURL(file.href),3000);
   break;
 }
 case 'share':await share(v);break;
 case 'save':saveCard(card);break;
 case 'send':await shareImage(card);break;
 }
}
async function run(fn){
 if(busy)return;
 busy=true;$('problem').hidden=true;
 try{await fn()}catch(e){if(e.name!=='AbortError')issue(e)}
 finally{busy=false}
}
installSwipe((side,key)=>run(()=>onSwipe(side,key)));
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&wide&&!$('modal').open){act('wideChart','').catch(issue);return}
 if(e.key!=='/'||e.defaultPrevented||e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.isComposing||$('modal').open)return;
 if(e.target.isContentEditable||e.target.closest?.('input,textarea,select,[contenteditable]'))return;
 e.preventDefault();
 searchOracle();
});
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-do]');
 if(e.target.closest('a.logo')&&screen==='play')window.scrollTo(0,0);
 if(button){
   const {do:action,val=''}=button.dataset;
   if(busy&&(['more','theme','alerts','help','orbi','close','account','feed','play','search'].includes(action)||data&&['instrument','layout','markets','chart'].includes(action)))act(action,val).catch(issue);
   else run(()=>act(action,val));
 }
 if(e.target.closest('a[href^="#"]')&&$('modal').open)close();
});
$('modal').addEventListener('cancel',()=>{$('detail').replaceChildren();card=null});
window.addEventListener('hashchange',()=>{
 const oldScreen=screen,oldCategory=category;
 close();route();
 const stage=$('screen');
 if(stage.classList){
   stage.classList.remove('screenEntrance');void stage.offsetWidth;stage.classList.add('screenEntrance');
 }
 if(oldScreen!=='play'||screen!=='play'||oldCategory===category)window.scrollTo(0,0);
 if(['wrapped','beat','picks','challenge','live','swipe','boxes','evolution'].includes(screen)){
   nextRefresh=0;
   if(!busy)run(refresh);
 }
 else if(focusId||room||screen==='room'||screen==='admin'||screen==='me'||category!=='crypto'||Date.now()>nextRefresh-40000)nextRefresh=0;
});
window.addEventListener('storage',e=>{if(!e.key||e.key===slot)location.reload()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)nextRefresh=0});
async function refresh(){
 nextRefresh=Date.now()+30000;
 const asset=$('asset')?.value,shift=$('shift')?.value;
 const fresh=await request();
 accept(fresh);
 if(asset&&$('asset')){$('asset').value=asset;$('shift').value=shift}
 if(!all.flash||!all.hourly||!all.weekly||all.flash.end<=now()||data.round.end<=now())nextRefresh=Date.now()+15000;
}
landscape($('sky'));
$('boxShelf').innerHTML=boxShelf();
watchQuotes(()=>({prices:a?.prices,now:now()}));
route();run(refresh);
setInterval(()=>{
 if(screen==='challenge'&&data&&!document.hidden&&!busy&&document.querySelector('[data-timer]')&&tickOrbits(now())&&Date.now()>chartCheck){
   chartCheck=Date.now()+4000;run(refresh);
 }
},150);
setInterval(()=>{
 if(!data||document.hidden||busy||$('modal').open)return;
 tick();
 if(['asset','shift'].includes(document.activeElement?.id)||$('swipeCard')?.classList?.contains('dragging'))return;
 if(Date.now()>=nextRefresh&&!(screen==='challenge'&&a.challenge?.plays.at(-1)?.until>now()&&!a.challenge.plays.at(-1).finish))run(refresh);
},1000);
