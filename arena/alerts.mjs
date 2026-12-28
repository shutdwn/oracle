import {badges,rank,stamp,esc} from './model.mjs';
let history=[],count=0,store,baseline;
function save(){try{localStorage.setItem(store,JSON.stringify({history,count,baseline}))}catch{}}
function celebrate(gain){
 if(!document.body||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
 const wrap=document.createElement('div');wrap.className='celebrate';wrap.setAttribute('aria-hidden','true');
 const t=document.createElement('strong');t.textContent='+'+gain+' XP';wrap.append(t);
 for(let j=0;j<32;j++){
   const p=document.createElement('i');
   p.style.cssText=`left:${Math.random()*98}%;animation-delay:${Math.random()*.4}s;background:${['#9454fc','#1bd7a4','#ffca47','#ff8eba'][j%4]}`;
   wrap.append(p);
 }
 document.body.append(wrap);setTimeout(()=>wrap.remove(),3000);
}
export function observe(a,p,rounds,t){
 const id='oracle.inbox.v1.'+(p.id||'visitor');
 if(store!==id){
   store=id;
   let old;try{old=JSON.parse(localStorage.getItem(id)||'null')}catch{}
   history=Array.isArray(old?.history)?old.history:[];count=old?.count||0;baseline=old?.baseline;
 }
 const items=[];
 const record=(key,text,page)=>items.push({key,text,page,time:t});
 for(const w of a.recentWins||[])record('win'+w.mode+w.event+w.end,'Correct · '+w.asset+' '+w.mode+' +'+w.xp+' XP','me');
 for(const [name,,unlocked] of badges(p))if(unlocked)record('badge'+name,'Achievement · '+name,'me');
 for(const g of a.duels?.list||[]){
   if(g.rival===p.id&&!g.joined&&g.start>t)record('duel'+g.room,g.first+' challenged you','duels/'+g.room);
   if(g.answer)record('final'+g.room,'Duel finished · '+g.a+' – '+g.b,'duels/'+g.room);
 }
 if(baseline?.position&&p.position&&p.position<baseline.position)record('position'+p.position+'-'+p.points,'You climbed to #'+p.position,'ranks');
 if(baseline&&rank(p.points).name!==rank(baseline.points).name)record('tier'+rank(p.points).name,'New rank · '+rank(p.points).name,'me');
 if(a.tasks?.xp)record('quest'+a.tasks.d+'-'+a.tasks.xp,'Daily quest XP · '+a.tasks.xp,'pass');
 if(a.refs?.qualified)record('ref'+a.refs.qualified,'Qualified referrals · '+a.refs.qualified+' (+'+a.refs.qualified*50+' XP)','invite');
 const flash=rounds.flash?.start||baseline?.flash;
 if(baseline?.flash&&flash>baseline.flash)record('flash'+flash,'A new Flash round is open','play');
 const fresh=items.filter(x=>!history.some(y=>y.key===x.key));
 const gain=baseline?p.points-baseline.points:0;
 if(gain>0)celebrate(gain);
 baseline={position:p.position,points:p.points,flash};
 history=[...fresh,...history].slice(0,50);count=Math.min(50,count+fresh.length);
 save();drawBadge();
}
function drawBadge(){
 const b=document.getElementById('unread');if(b){b.hidden=!count;b.textContent=count>9?'9+':String(count)}
}
export function inbox(){
 count=0;save();drawBadge();
 return '<p>Activity on this device. Refreshes while the arena is open.</p>'+
  (history.map(n=>`<a class="row line" href="#${esc(n.page)}">${esc(n.text)} <small>${stamp(n.time)} UTC</small></a>`).join('')||'<p>No notifications yet. Wins, new rounds and challenges will appear here.</p>');
}
