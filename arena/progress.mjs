import {portrait} from './social.mjs?v=league20';
import {coin,icon} from './art.mjs';
import {esc,stamp,fmt,avatar,rank} from './model.mjs';

const colors=['Dawn','Lagoon','Orchid','Aurora','Nova','Eclipse'];
const signs=['🌅','🪸','🦋','🌌','☄️','🌘'];
export const level=xp=>Math.min(Math.floor(xp/100),30);
export function styleFor(n){
 const theme=colors[Math.ceil(n/5)-1],step=(n-1)%5;
 if(!theme)return {};
 return {theme,step,name:theme+' '+['avatar','frame','banner','title','card'][step],emoji:signs[Math.ceil(n/5)-1],
   title:theme+' '+['Seeker','Navigator','Reader','Scout','Sage','Master'][Math.ceil(n/5)-1],css:'look'+Math.ceil(n/5)};
}
export function styledFace(p){
 const s=styleFor(p.look);
 return `<span class="face tier${rank(p.points||0).name} f${p.avatar||0} ${s.css||''} ${s.step>=1?'rim':''} ${p.points>=5000?'shine':''}">${portrait(p.avatar,p.look)}</span>`;
}
export function questRows(a,t){
 const q=a.tasks||{},required=q.required||(new Date(t).getUTCDay()%6===0?3:4);
 const rows=[
  ['Seal 5 predictions',q.calls||0,5,25,'play'],
  ['Win 3 calls in a row',q.best||0,3,50,'play'],
  ['Vote in Community',Number(q.voted||false),1,10,'community'],
  ['Play every available mode',q.modes||0,required,75,'play']
 ];
 const done=rows.filter(([,n,k])=>n>=k).length;
 return {rows,done,xp:q.xp||0};
}
export function buildHub({title,btn,player,empty,meter,line,pill,label}){
 const link=(text,page)=>`<a class="soft" href="#${page}">${text} →</a>`;
 function pass(a,me,now){
   const {rows,done,xp}=questRows(a,now),lv=level(me.points);
   const current=styleFor(me.look);
   return title('Season Pass','Season Zero · Free for every player. Unlock one cosmetic every 100 XP.',link('Invite friends','invite'))+
   `<div class="below track"><div class="panel"><div class="line"><h3>${icon('quests')}Daily quests</h3>${pill(xp+' / 260 XP')}</div>
    ${[...rows,['Complete all four',done,4,100,'play']].map(([name,n,k,reward,tab])=>`<a href="#${tab}" class="quest row"><span class="token ${n>=k?'live':''}">${n>=k?'✓':Math.min(n,k)+'/'+k}</span><span>${name}</span><b>+${reward} XP</b></a>`).join('')}
   <small>Automatic rewards · Resets at 00:00 UTC. Streaks use the daily settlement order. Weekly entries close on Saturday.</small></div>
   <div class="panel passcard ${current.css||'look3'}">
    <span class="smallcap">SEASON ZERO</span><h2>Level ${lv} / 30</h2>
    ${meter(lv===30?100:me.points%100)}
    <p>${fmt(me.points)} XP · ${lv===30?'All 30 levels unlocked':100-me.points%100+' XP to level '+(lv+1)}</p>
    <div class="person big">${styledFace(me)}<div><h3>${esc(me.alias)}</h3><p>${current.name||'Original style'}</p></div></div>
    <div class="actions">${link('View profile','me')}${me.look?btn('style','Reset look',0):''}</div>
   </div></div>
   <div class="line heading"><div><h2>Collection</h2><p>Equip a level to wear its style and earlier items in its color set. Each set ends with a share card.</p></div></div>
   <div class="collection">${Array.from({length:30},(_,i)=>{
     const n=i+1,s=styleFor(n);
     return `<div class="panel collect ${s.css} ${lv<n?'future':''}"><small>LV ${n}</small><div class="sample kind${s.step}">${[s.emoji,'◎','✷',s.title,'✦ XP'][s.step]}</div>
       <b>${s.name}</b>${lv<n?'<small>'+fmt(n*100)+' XP</small>':me.look===n?pill('Equipped','live'):btn('style','Equip',n,'soft')}</div>`
   }).join('')}</div>`;
 }
 function invite(a,me){
   const joined=a.refs?.joined||0,qualified=a.refs?.qualified||0;
   return title('Invite friends','Share a personal link. A visit alone never earns XP.')+
    `<div class="panel invitePanel"><h3>${icon('invite')}+50 XP for each active friend</h3>
    <p>New players must use your link before creating a profile and finish three different rounds. Multiple coins in the same round count once. Referral XP unlocks cosmetics and ranks only.</p>
    <div class="numbers">${label('Joined',joined)+label('Qualified',qualified)+label('Bonus XP',fmt(qualified*50))}</div>
    ${me.entries?`<div class="actions"><code>https://shutdwn.github.io/oracle/#invite/${me.id}</code>${btn('ref','Copy invite link',me.id,'primary')}</div>`:link('Make your first prediction','play')}</div>`;
 }
 function intelligence(a){
   const signals=a.signals||[],sum=k=>signals.reduce((n,x)=>n+x[k],0),count=sum('n'),pct=(n,d)=>d?Math.round(n*100/d)+'%':'—';
   const above=count?Math.round(100*sum('up')/count):0;
   return title('Oracle Intelligence','Last 30 UTC days · Settled predictions only. Open answers stay private.')+
    (count?`<div class="panel"><div class="line"><h3>Community sentiment</h3>${pill(fmt(count)+' calls')}</div>
     <div class="numbers">${label('Most predicted',signals[0].asset)+label('Community accuracy',pct(sum('hits'),count))+label('Your accuracy',pct(sum('wins'),sum('mine')))}</div>
     <div class="line"><b class="gain">Above ${above}%</b><b class="loss">At or below ${100-above}%</b></div>
     <div class="sentiment">${meter(above)}</div><p>The split shows how players answered settled targets. It is historical, not a live price forecast.</p></div>
     <div class="markets">${signals.map(s=>`<article class="panel"><h3 class="person">${coin(s.asset)}${s.asset} / USD</h3>
       ${line('Predictions',fmt(s.n))+line('Above target',pct(s.up,s.n))+line('Community accuracy',pct(s.hits,s.n))+line('Your accuracy',pct(s.wins,s.mine))}
       <small>Most correct answers</small>${s.leader?`<a href="#player/${s.leader}">@${esc(s.best)} · ${s.bestHits}/${s.bestN}</a>`:empty('No winning calls yet.')}</article>`).join('')}</div>`:empty('Charts appear after the first settled round.'));
 }
 function token(){
  return title('Token dashboard','Season Zero · No Oracle token has launched.',pill('Coming soon'))+
    `<div class="below"><article class="panel"><h3>Token status</h3>
      ${line('Network','Solana')+line('Mint address','Not issued')+line('Creator fees collected','—')+line('Real SOL paid','—')}
      <p>There is no official mint address or claim page. Playing requires no purchase, deposit or transaction.</p>
      ${link('Explore the test pool','pool')}</article>
     <article class="panel"><h3>Proposed fee split</h3>
      <div class="split"><i></i><i></i><i></i></div>
      ${line('Player pool','80%')+line('Development','15%')+line('Reserve','5%')}
      <p>These percentages describe the simulation. Real creator fees, transfers and eligibility are disabled.</p>
     </article></div><article class="panel history"><h3>On-chain history</h3><p>There are no live distributions. XP and Reward Points have no cash value.</p></article>`;
 }
 function podium(rows,weekly){
   return rows.length?'<div class="podium">'+rows.slice(0,3).map((p,i)=>`<a class="panel step${i}" href="#player/${p.id}"><span class="crown">${['🥇','🥈','🥉'][i]}</span>${styledFace(p)}<b>@${esc(p.alias)}</b><small>${fmt(weekly?p.weekly:p.points)} XP</small></a>`).join('')+'</div>':'';
 }
 return {pass,invite,intelligence,token,podium};
}
