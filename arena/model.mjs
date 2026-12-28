export const avatar=['🔮','🪐','🌙','🦊','⚡','🐋','👾','🦉'];
export const modes={
 flash:{name:'Flash',duration:'15m',locks:'10 minutes',xp:10},
 hourly:{name:'Hourly',duration:'1h',locks:'45 minutes',xp:25},
 daily:{name:'Daily',duration:'24h',locks:'18 hours',xp:100},
 weekly:{name:'Weekly',duration:'7d',locks:'5 days',xp:500}
};
export const tiers=[['Rookie',0],['Observer',500],['Analyst',1500],['Forecaster',5000],['Prophet',15000],['Oracle',50000]];
export const stats={points:0,weekly:0,wins:0,played:0,streak:0,best:0,avatar:0,today:0};
export const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export const fmt=x=>Number(x).toLocaleString('en-US');
export const coins=v=>{
 const n=BigInt(v||0);
 return fmt(n/1000000000n)+'.'+String(n%1000000000n).padStart(9,'0').replace(/0+$/,'').padEnd(2,'0');
};
export const medal=n=>['','🥇','🥈','🥉'][n]||'#'+n;
export function rank(points){
 const i=tiers.findLastIndex(t=>points>=t[1]),[name,min]=tiers[i],next=tiers[i+1];
 return {name,next:next?{name:next[0],min:next[1]}:null,pct:next?100*(points-min)/(next[1]-min):100};
}
export function badges(p){
 return [['Early Predictor','Joined the arena in Season Zero',p.entries>0],
  ['First 100','One of the first 100 predictors',p.member>0&&p.member<=100],
  ['First win','Got a prediction right',p.wins>0],
  ['On fire','Three correct answers in a row',p.best>=3],
  ['Perfect seven','Seven correct answers in a row',p.best>=7],
  ['Centurion','100 correct calls',p.wins>=100]];
}
export function stamp(ms,time=false){
 const d=new Date(ms);
 return (time?'':d.toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric'})+' · ')+d.toISOString().slice(11,16);
}
export function clock(ms){
 const s=Math.max(0,Math.ceil(ms/1000));
 return (s>=86400?Math.floor(s/86400)+'d ':'')+[Math.floor(s/3600)%24,Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':');
}
export function rounds(d){
 const out={daily:{...d.round,xp:100,votes:d.arena.daily}};
 for(const [k,r] of Object.entries(d.arena.matches)){
   out[k]={...r,events:['SOL','BTC','ETH'].map(asset=>({asset,id:asset,level:r.prices[asset]}))};
 }
 return out;
}
