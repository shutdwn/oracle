// Display only. The server settles against the next verified opening price.
const live=new Map();
const symbols=['SOL','BTC','ETH'];
let socket,retry,paint,read,delay=2500;
const usd=v=>'$'+(v/1e6).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:5});
export function spark(data){
 if(data.length<2)return '';
 const lo=Math.min(...data),hi=Math.max(...data);
 const y=v=>hi===lo?'36':(62-(v-lo)*52/(hi-lo)).toFixed(1);
 const path=data.map((v,i)=>(i?'L':'M')+(i*154/(data.length-1)+2).toFixed(1)+' '+y(v)).join('');
 return `<svg class="spark" viewBox="0 0 164 72" preserveAspectRatio="none" aria-hidden="true">
   <path d="M0 16H164M0 36H164M0 56H164" stroke="currentColor" opacity=".14" stroke-dasharray="3 4"/>
   <path class="wash" d="${path}L156 72H2Z" fill="currentColor" opacity=".19"/>
   <path d="${path}" fill="none" stroke="currentColor" vector-effect="non-scaling-stroke" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
   <circle cx="156" cy="${y(data.at(-1))}" r="7" opacity=".16" fill="currentColor"/>
   <circle cx="156" cy="${y(data.at(-1))}" r="3.3" fill="currentColor"/>
 </svg>`;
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
 const state=fresh?'Live':stale?'Last quote':'Snapshot';
 const tone=change>=0?'gain':'loss';
 return `<div class="quotes">
   <div><small class="source ${fresh?'online':''}">${state} · ${when} UTC</small>
   <strong>${usd(price)}</strong><small class="${tone}">${change>0?'+':''}${change.toFixed(2)}% <span>vs target</span></small></div>
   <div class="plot ${tone}" title="Last hour · Coinbase USD">${spark(points)}</div>
 </div>${trend}`;
}
export function paintQuotes(){
 if(!read||!document.querySelectorAll)return;
 const {prices,now}=read();
 for(const box of document.querySelectorAll('[data-quote]')){
  const {quote:asset,target,choice}=box.dataset;
  const markup=quote(asset,prices?.[asset],+target,choice?{side:choice}:null,now);
  if(box.lastPaint!==markup){box.innerHTML=markup;box.lastPaint=markup}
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
