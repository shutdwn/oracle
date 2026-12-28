// Display only. The server settles against the next verified opening price.
const live=new Map();
const symbols=['SOL','BTC','ETH'];
let socket,retry,paint,read,delay=2500;
const usd=v=>'$'+(v/1e6).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:5});
export function spark(data){
 const lo=Math.min(...data),hi=Math.max(...data);
 const path=data.map((v,i)=>(i?'L':'M')+(i*130/(data.length-1)).toFixed(1)+' '+(hi===lo?22:40-(v-lo)*36/(hi-lo)).toFixed(1)).join('');
 return `<svg class="spark" viewBox="0 0 130 46" aria-hidden="true"><path d="${path}L130 46H0Z" fill="currentColor" opacity=".10"/><path d="${path}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
export function quote(asset,tape,goal,vote,now){
 const history=tape?.series||[],latest=live.get(asset);
 const fresh=latest&&Math.abs(latest.at-now)<35000;
 const price=fresh?latest.price:history.at(-1)?.[1],at=fresh?latest.at:history.at(-1)?.[0];
 if(!price||!at)return '<small>Waiting for market data</small>';
 const stale=now-at>180000;
 const points=history.filter(p=>p[0]>=now-3660000).map(p=>p[1]);
 if(fresh)points.push(price);
 const change=(price/goal-1)*100;
 const good=vote&&!stale&&((price>goal)===(vote.side==='yes'));
 const trend=vote&&!stale?`<small class="trend ${good?'gain':'loss'}">${good?'Currently ahead':'Currently behind'} · provisional</small>`:'';
 const when=new Date(at).toISOString().slice(11,16);
 return `<div class="quotes"><div><small>${fresh?'● Live':stale?'Last quote':'Snapshot'} · ${when} UTC</small>
 <strong>${usd(price)}</strong><small class="${change>=0?'gain':'loss'}">${change>0?'+':''}${change.toFixed(2)}% vs target</small></div>
 <div class="${points.at(-1)>=points[0]?'gain':'loss'}" title="Last hour · Coinbase USD">${points.length>1?spark(points):''}</div></div>${trend}`;
}
export function paintQuotes(){
 if(!read||!document.querySelectorAll)return;
 const {prices,now}=read();
 for(const box of document.querySelectorAll('[data-quote]')){
  const {quote:asset,target,choice}=box.dataset;
  box.innerHTML=quote(asset,prices?.[asset],+target,choice?{side:choice}:null,now);
 }
}
export function watchQuotes(getState){
 read=getState;
 if(typeof WebSocket==='undefined')return;
 function connect(){
   if(document.hidden||socket)return;
   let ws;
   try{ws=new WebSocket('wss://ws-feed.exchange.coinbase.com')}catch{return}
   socket=ws;
   ws.onopen=()=>ws.send(JSON.stringify({type:'subscribe',product_ids:symbols.map(s=>s+'-USD'),channels:['ticker']}));
   ws.onmessage=e=>{
     let msg;try{msg=JSON.parse(e.data)}catch{return}
     if(msg.type!=='ticker')return;
     const asset=msg.product_id?.split('-')[0],at=Date.parse(msg.time),price=Math.round(Number(msg.price)*1e6);
     if(!symbols.includes(asset)||!Number.isSafeInteger(price)||price<=0||!Number.isFinite(at)||at<(live.get(asset)?.at||0))return;
     delay=2500;live.set(asset,{price,at});
     if(!paint)paint=setTimeout(()=>{paint=null;paintQuotes()},800);
   };
   ws.onerror=()=>ws.close();
   ws.onclose=()=>{if(socket!==ws)return;socket=null;clearTimeout(retry);retry=setTimeout(connect,delay);delay=Math.min(delay*2,90000)};
 }
 document.addEventListener('visibilitychange',()=>{
   if(document.hidden){clearTimeout(retry);const old=socket;socket=null;old?.close()}
   else connect();
 });
 setInterval(()=>{if(!document.hidden)paintQuotes()},15000);
 connect();
}
