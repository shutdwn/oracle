import {badges,rank,stamp,esc} from './model.mjs';
let history=[],count=0,store,baseline;
function save(){try{localStorage.setItem(store,JSON.stringify({history,count,baseline}))}catch{}}
function celebrate(gain,level){
 if(!document.body||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
 const wrap=document.createElement('div');wrap.className='celebrate';wrap.setAttribute('aria-hidden','true');
 const t=document.createElement('strong');t.textContent='+'+gain+' XP'+(level?' · Level '+level+'!':'');wrap.append(t);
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
 if(baseline?.reset&&a.division?.reset>baseline.reset&&p.played>0)
   record('wrap'+a.division.reset,'Your weekly Oracle Wrapped is ready','wrapped/last');
 const flash=rounds.flash?.start||baseline?.flash;
 if(baseline?.flash&&flash>baseline.flash)record('flash'+flash,'A new Flash round is open','play');
 for(const e of a.fixtures||[]){
   if(e.outcome&&e.side)record('result-'+e.id,(e.outcome==='void'?'Void':e.outcome===e.side?'Correct · +'+e.xp+' XP':'Miss')+' · '+e.series,'me');
   if(!e.outcome&&a.hub?.watched?.includes(e.id)&&e.lock>t&&e.lock-t<=3600000)record('lock-'+e.id,'Closing soon · '+e.series,'play/saved');
 }
 for(const f of a.hub?.following||[]){
   if(baseline?.follow?.[f.id]!=null&&f.points>baseline.follow[f.id])record('follow-'+f.id+'-'+f.points,'@'+f.alias+' reached '+f.points+' XP','player/'+f.id);
 }
 const fresh=items.filter(x=>!history.some(y=>y.key===x.key));
 const gain=baseline?p.points-baseline.points:0;
 if(gain>0)celebrate(gain,Math.min(30,Math.floor(p.points/100))>Math.floor(baseline.points/100)?Math.min(30,Math.floor(p.points/100)):0);
 baseline={reset:a.division?.reset,position:p.position,points:p.points,flash,follow:Object.fromEntries((a.hub?.following||[]).map(f=>[f.id,f.points]))};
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
