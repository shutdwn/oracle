import {clock,esc,fmt,stamp,modes} from './model.mjs';
import {icon} from './art.mjs';
const cash=v=>'$'+(v/1e6).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:6});
const pct=(ok,n)=>n?Math.round(ok/n*100)+'%':'—';
const dt=ms=>new Date(ms).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
const row=(k,v)=>`<div><small>${k}</small><strong>${v}</strong></div>`;
const action=(cmd,label,value='',kind='soft')=>`<button class="${kind}" data-do="${cmd}" data-val="${esc(value)}">${label}</button>`;
const loading='<p class="empty" role="status">Loading…</p>';
const yes=s=>s==='yes'?'Yes':'No';
const timer=(t,after='Checking result…')=>`<time data-until="${t}" data-after="${after}"></time>`;
const prompt=p=>p.question||`Will ${p.series} finish above ${cash(p.target)}?`;
const categories={crypto:'Crypto',sports:'Sports',esports:'Esports',world:'Global Events'};
export const pickTabs={active:'Active',settled:'Settled',wins:'Wins',history:'History',analytics:'Analytics'};
export function section(screen,hash){
 const [tab,n]=hash.split('/').slice(1);
 return {panel:['play','room','player','challenge','picks','cup','wrapped','me','beat','ranks'].includes(screen)?screen:'other',
   filter:screen==='picks'?(Object.hasOwn(pickTabs,tab)?tab:'active'):screen==='wrapped'&&tab==='last'?'last':'current',
   page:screen==='picks'&&/^[0-9]{1,5}$/.test(n)?Number(n):0,
   beat:screen==='beat'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(tab)?tab:undefined};
}
export function chapter(category,filter){
 const topic=category==='trending'&&({live:'Live Events',saved:'Watchlist',results:'Results'})[filter];
 const content={trending:['Trending','Explore the most played questions.'],sports:['Esports & Sports','From the ice to the arena.'],world:['Global Events','Make your call on the world stage.']}[category];
 return content?`<section class="chapter ${category}"><div><small>${category==='trending'&&filter==='all'?'Most picks first':'XP only'} · UTC</small><h2>${topic||content[0]}</h2><p>${topic?'':content[1]}</p></div><i aria-hidden="true"></i></section>`:'';
}
export function historicalLine(r){
 const points=r.chart.concat(r.finish==null?[]:[r.finish]);
 const min=Math.min(...points),span=Math.max(1,Math.max(...points)-min);
 const y=v=>(168-140*(v-min)/span).toFixed(2);
 const curve=r.chart.map((v,i)=>(i?'L':'M')+(18+i*29)+' '+y(v)).join(' ');
 const start=y(r.chart.at(-1)),stop=r.finish!=null?y(r.finish):start;
 return `<svg class="timeGraph" viewBox="0 0 600 205" role="img" aria-label="${esc(r.asset)} historical price chart. Last known price ${cash(r.chart.at(-1))}">
 <defs><linearGradient id="traceFade" x2="0" y2="1"><stop stop-color="#9980ff" stop-opacity=".35"/><stop offset="1" stop-color="#9980ff" stop-opacity="0"/></linearGradient></defs>
 <path d="M18 28H583M18 76H583M18 124H583M18 172H583" stroke="var(--line)" fill="none"/>
 <path d="${curve}V184H18Z" fill="url(#traceFade)"/><path d="${curve}" stroke="var(--purple)" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
 <path d="M482 10V184M482 ${start}H590" stroke="var(--muted)" stroke-dasharray="4 6"/>
 <circle cx="482" cy="${start}" r="6" fill="var(--purple)"/>
 ${r.finish!=null?`<g fill="var(--${r.correct==='up'?'gain':'loss'})"><path class="lastMove" pathLength="1" d="M482 ${start}L578 ${stop}" stroke="var(--${r.correct==='up'?'gain':'loss'})" stroke-width="5" fill="none"/><circle cx="578" cy="${stop}" r="7"/></g>`:'<text x="524" y="105" fill="var(--muted)" font-size="34">?</text>'}
 <g font-size="15" fill="var(--muted)"><text x="17" y="201">−4h</text><text x="455" y="201">Start</text><text x="539" y="201">+15m</text></g></svg>`;
}
export function challengePage(game){
 if(!game)return loading;
 const {plays,reset}=game,r=plays.at(-1),answered=r?.finish!=null,done=answered&&r.slot===5;
 const score=plays.filter(p=>p.choice&&p.choice===p.correct).length;
 const progress=Array.from({length:5},(_,i)=>{const o=plays[i];return `<i class="${o?.finish!=null?o.choice===o.correct?'won':'lost':o?'going':''}"></i>`}).join('');
 const top=`<div class="line"><a href="#play">← Arena</a><small>New charts in ${timer(reset,'Refreshing…')}</small></div>`;
 if(!r)return `<div class="timeTrial">${top}<section class="challengeStart"><i aria-hidden="true"></i><div><small>DAILY &nbsp; ✦ &nbsp; 5 CHARTS</small><h1>Orbi Challenge</h1><p>Five real charts. Ten seconds each. Can you predict the next 15 minutes?</p>
 ${action('beginChart','Start challenge →',1,'primary')}</div></section>
 <div class="panel timeRules"><h3>How to play</h3><p>Each chart shows four hours of past Coinbase prices. Pick up or down before the timer runs out. The last move stays hidden until you answer.</p><p>Everyone sees the same five charts today. A timeout counts as a miss. The clock keeps running if you leave.</p><small>One run per UTC day · No XP or reward points</small></div></div>`;
 const result=!r.choice?'Time’s up':r.choice===r.correct?'Correct!':'Missed this one';
 const reveal=answered?`<div class="roundExplain" role="status"><b class="${r.choice===r.correct?'gain':'loss'}">${result} · ${r.correct==='up'?'↗ Up':'↘ Down'} to ${cash(r.finish)}</b>
 <p>${r.choice?'Your pick · '+r.choice:'No answer'} · ${r.stats[1]?r.stats[0]+' of '+r.stats[1]+' answers correct':'No answers yet'}</p>
 <small>Coinbase · ${stamp(r.time)} UTC · 15m</small></div>`:'';
 return `<div class="timeTrial">${top}<section class="panel timeCard">
 <div class="line"><h2>Orbi Challenge</h2><b>${score} / 5 correct</b></div><div class="timeSteps">${progress}</div>
 <div class="line"><div><small>Chart ${r.slot} / 5 · ${r.asset} / USD</small><h2>${cash(r.chart.at(-1))}</h2></div>
 ${answered?'':`<b class="timeLeft" data-timer="${r.until}">10s</b>`}</div>
 ${historicalLine(r)}${reveal}
 ${!answered?`<h3>Which way in 15 minutes?</h3><div class="actions choices">${action('answerChart','↗ Up',r.slot+':up','yes')+action('answerChart','↘ Down',r.slot+':down','no')}</div>`:
 done?`<div class="finishDaily"><h2>${score} / 5 · ${score===5?'Perfect run!':'Daily complete'}</h2><p>Come back tomorrow for a fresh set.</p><div class="actions">${action('orbitCard','Share my score','challenge','primary')}<a href="#play" class="soft">Arena →</a></div></div>`:action('beginChart','Next chart →',r.slot+1,'primary')}
 </section><p class="empty">Historical challenge · No XP or reward points</p></div>`;
}
export function tickOrbits(now){
 for(const e of document.querySelectorAll('[data-until]'))e.textContent=+e.dataset.until>now?clock(+e.dataset.until-now):e.dataset.after;
 const clockEl=document.querySelector?.('[data-timer]');
 if(!clockEl)return false;
 const ms=+clockEl.dataset.timer-now;
 clockEl.textContent=ms<=0?'0s':Math.ceil(ms/1000)+'s';
 clockEl.classList.toggle('urgent',ms<3500);
 if(ms<=0)for(const b of document.querySelectorAll('[data-do="answerChart"]'))b.disabled=true;
 return ms<=0;
}

export const beatButton=(id)=>action('beatAsk','Beat My Prediction ↗',id,'link invitePick');
export function pickJournal(log,filter,now){
 const heading=`<div class="line heading"><div><h2>My Predictions</h2><p>Your private history across all categories.</p></div><a class="soft" href="#wrapped">Oracle Wrapped ↗</a></div>
 <div role="navigation" class="pickTabs" aria-label="Filter predictions">${Object.entries(pickTabs).map(([id,name])=>`<a href="#picks/${id}" ${id===filter?'aria-current="page"':''}>${name}</a>`).join('')}</div>`;
 if(!log||log.filter!==filter)return heading+loading;
 const {analytics,links,rows,total,page}=log;
 const games=links.length?`<section class="panel myGames"><h3>Friend challenges</h3>${links.map(g=>`<a class="line row" href="#beat/${g.token}"><b>${esc(g.series)}</b><small>${g.settled?'Compare':g.joined?'Both sealed':'Open invite'} →</small></a>`).join('')}</section>`:'';
 if(filter==='analytics'){
  const sum=k=>analytics.reduce((n,x)=>n+x[k],0);
  return heading+`<section class="panel"><h3>All time</h3><div class="numbers">${row('Resolved',sum('total'))+row('Accuracy',pct(sum('hits'),sum('total')))+row('Pending',sum('active'))+row('Prediction XP',fmt(sum('xp')))}</div>
   ${Object.entries(categories).map(([key,label])=>{const r=analytics.find(a=>a.category===key)||{hits:0,total:0};return `<div class="line row"><b>${label}</b><span>${r.hits} / ${r.total} correct · ${pct(r.hits,r.total)}</span></div>`}).join('')}<small>Void and pending picks are excluded from accuracy.</small></section>`+games;
 }
 const entries=rows.map(p=>{
  const open=!p.result&&now<p.lock;
  const outcome=p.result==='win'?`<b class="gain">+${p.xp} XP${p.rp?' · +'+p.rp+' RP':''}</b>`:p.result==='miss'?'<b class="loss">Miss</b>':p.result==='void'?'<b>Void</b>':timer(p.end,p.mode==='event'?'Awaiting verification':'Awaiting price');
  return `<article class="predictionEntry"><div class="line"><small>${esc(p.series)} · ${modes[p.mode]?.name||categories[p.category]} · ${stamp(p.time)} UTC</small>${outcome}</div>
  <h3>${esc(prompt(p))}</h3><div class="line"><span>You chose <b>${yes(p.side)}</b>${p.close!=null?' · Closed at '+cash(p.close):p.result&&p.result!=='void'?' · Result '+yes(p.result==='win'?p.side:p.side==='yes'?'no':'yes'):''}</span>${open?beatButton(p.ref):''}</div></article>`;
 }).join('');
 const turn=(n,title)=>`<a class="soft" href="#picks/${filter}/${n}">${title}</a>`;
 const pages=total>25?`<div class="line pager">${page?turn(page-1,'← Previous'):''}<small>${page+1} / ${Math.ceil(total/25)}</small>${(page+1)*25<total?turn(page+1,'Next →'):''}</div>`:'';
 return heading+`<div class="panel logList">${entries||`<div class="empty"><p>${filter==='active'?'No picks waiting for results.':'No predictions in this view yet.'}</p><a href="#play">Make a prediction →</a></div>`}${pages}</div>`+games;
}
export function beatPage(f,token,now){
 if(!f||f.token!==token)return '<p class="empty">Challenge unavailable. <a href="#picks">My Predictions →</a></p>';
 const player=f.mine||f.joined,canJoin=!f.guest&&!f.mine&&now<f.lock&&!f.done;
 const result=side=>f.void?'Void':f.answer===side?'Correct':'Miss';
 let body='';
 if(player&&f.done&&f.guest){
  body=`<h2>${f.void?'Voided':f.first===f.second?'Draw':'@'+esc(f.first===f.answer?f.host:f.guest)+' wins'}</h2>
  <div class="versusResult">${[[f.host,f.first],[f.guest,f.second]].map(([name,side])=>`<div><b>@${esc(name)}</b><strong>${yes(side)}</strong><small>${result(side)}</small></div>`).join('')}</div>
  <p>${f.void?'No score':(f.answer==='yes'?'Yes':'No')+(f.close!=null?' · '+cash(f.close):'')}</p>${action('orbitCard','Share comparison','beat','primary')}`;
 }else if(f.guest)body=player?`<h3>Both picks sealed</h3><p>@${esc(f.host)} vs @${esc(f.guest)} · ${timer(f.end)}</p>`:'<p>This challenge is already taken.</p>';
 else if(now>=f.lock||f.done)body='<p>This invitation has expired.</p>';
 else if(f.mine)body=`<p>One open seat · ${timer(f.lock,'Closed')}</p>${action('beatCopy','Copy invite link',f.token,'primary')}`;
 else if(canJoin)body=`<p>Your friend’s choice is hidden. Locks in ${timer(f.lock,'Closed')}</p>
 <div class="actions choices">${action('beatChoose','Yes','yes','yes')+action('beatChoose','No','no','no')}</div>`;
 return `<section class="panel headToHead"><small>FRIEND CHALLENGE</small><h1>Beat My Prediction</h1><p>@${esc(f.host)} · ${esc(f.series)} · ${stamp(f.end)} UTC</p>
 <h3>${esc(prompt(f))}</h3>${body}<p><small>Friendly match · No XP or RP. Only participants can compare picks after the result.</small></p><a href="#picks">My Predictions →</a></section>`;
}
const levels=[['Bronze',0,''],['Silver',5,'Comet'],['Gold',10,'Stardrake'],['Diamond',17,'Phoenix'],['Oracle',25,'Supernova']];
export const division=n=>levels.findLast(([,min])=>n>=min)?.[0]||'Bronze';
export function leagueInfo(d){
 if(!d)return '';
 const level=division(d.previous),forecast=division(d.current);
 return `<section class="panel divisions"><div class="line"><h2 class="division ${level}">${level} League</h2><small>Resets in ${timer(d.reset,'Updating…')}</small></div>
 <p>${d.current} pts this week · On track for <b>${forecast}</b> next Monday</p>
 <div class="ladder">${levels.map(([name,min,prize])=>`<div class="${name} ${d.current>=min?'reached':''}"><b>${name}</b><strong>${min}+</strong><small>${prize||'Start'}</small></div>`).join('')}</div>
 <small>Each Monday your previous week’s points set your frame and league. Higher or lower scores move you up or down. Room prizes stay unlocked. Best completed week · ${d.peak} pts.</small>
 <div class="line"><a href="#room">View collection →</a><a href="#wrapped">Weekly recap ↗</a></div></section>`;
}
export function gallery(a,me,id){
 const g=a.gallery,mine=!id||id===me.id,saved=mine?a.studio?.rev:a.visit?.id===id&&a.visit?.rev;
 if(!g)return '';
 return `<section class="panel gallery"><div class="line"><h3>Room rankings</h3><div class="actions">
 ${saved?(mine?`<b>♡ ${g.hearts} likes</b>`:action('roomHeart',(g.liked?'♥ Liked':'♡ Like')+' · '+g.hearts,id,g.liked?'primary':'soft')):''}
 ${g.random?`<a href="#room/${g.random}" class="soft">Random room ↗</a>`:''}</div></div>
 ${g.top.length?g.top.map((r,i)=>`<a class="line row" href="#room/${r.id}"><b>${i+1}. @${esc(r.alias)}</b><span>♥ ${r.hearts} →</span></a>`).join(''):'<p>Save your room to open the gallery. Other players can then visit and leave a like.</p>'}
 </section>`;
}
export function wrapData(w){
 return [[fmt(w.total),'PREDICTIONS'],[pct(w.won,w.total),'ACCURACY'],[String(w.streak),'BEST STREAK'],['+'+fmt(w.xp),'PICK XP'],[w.place?'#'+w.place+' / '+w.entrants:'—','CUP RANK']];
}
export function wrappedPage(w,p,filter){
 const head=`<div class="line heading"><h2>Oracle Wrapped</h2><div class="pickTabs"><a href="#wrapped" ${filter==='current'?'aria-current="page"':''}>This week</a><a href="#wrapped/last" ${filter==='last'?'aria-current="page"':''}>Last week</a></div></div>`;
 if(!w||w.prior!==(filter==='last'))return head+loading;
 return head+`<section class="weeklyPoster"><div><small>${dt(w.start)} – ${dt(w.end-1)} UTC</small><h1>@${esc(p.alias)}</h1><p>${w.won} correct predictions</p></div><img src="./arena/orbi.png" alt="Orbi">
 <div class="weeklyNumbers">${wrapData(w).map(([v,k])=>row(k,v)).join('')}</div></section>
 <div class="line wrapInfo"><small>Settled picks only · Excludes voids, quest and referral bonuses.</small>
 ${w.total?action('orbitCard','Save or share on X','wrapped','primary'):'<a href="#play" class="soft">Make a prediction →</a>'}</div>`;
}
