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
export function quote(asset,tape,goal,vote,now,expanded=false,cut=0,close=0){
 const frozen=cut>0&&now>=cut;
 const history=frozen?(tape?.series||[]).filter(p=>p[0]<cut):tape?.series||[];
 if(frozen&&close>0)history.push([cut,close]);
 const latest=frozen?null:live.get(asset);
 const fresh=latest&&Math.abs(latest.at-now)<35000;
 const price=fresh?latest.price:history.at(-1)?.[1],at=fresh?latest.at:history.at(-1)?.[0];
 if(!price||!at)return '<small class="waiting">Waiting for market data</small>';
 const stale=now-at>180000;
 const series=history.filter(p=>p[0]>=(frozen?cut:now)-3600000&&p[0]<at);
 series.push([at,price]);
 const points=series.map(p=>p[1]);
 const change=(price/goal-1)*100;
 const good=vote&&!stale&&((price>goal)===(vote.side==='yes'));
 const trend=vote&&!stale&&!frozen?`<small class="trend ${good?'gain':'loss'}">${good?'Currently ahead':'Currently behind'} · provisional</small>`:'';
 const when=new Date(at).toISOString().slice(11,16);
 const state=frozen?(close?'Official':'Last quote'):fresh?'Live':stale?'Last quote':'Snapshot';
 const tone=change>=0?'gain':'loss';
 if(expanded){
   return `<div class="quoteTop">
     <div class="spot"><strong>${usd(price)}</strong>
       <small class="${tone}">${change>0?'+':''}${change.toFixed(2)}% <span>vs target</span></small>
     </div>
     <small class="source ${fresh?'online':''}">${state} · ${when} UTC</small>
   </div>
   ${curve(series,goal)}${trend}`;
 }
 return `<div class="quotes">
   <div><small class="source ${fresh?'online':''}">${state} · ${when} UTC</small>
   <strong>${usd(price)}</strong><small class="${tone}">${change>0?'+':''}${change.toFixed(2)}% <span>vs target</span></small></div>
   <div class="plot ${tone}" title="Last hour · Coinbase USD">${spark(points)}</div>
 </div>${trend}`;
}
const shortTime=ms=>new Date(ms).toISOString().slice(11,16);
export function curve(series,goal){
 if(series.length<2)return '<div class="graph emptyPlot">Waiting for the next price update</div>';
 const prices=series.map(s=>s[1]),top=Math.max(...prices),low=Math.min(...prices);
 const span=Math.max(top-low,top*.00005);
 const showTarget=goal>=low-.25*span&&goal<=top+.25*span;
 const start=series[0][0],end=series.at(-1)[0],range=Math.max(1,end-start);
 const bottom=showTarget?Math.min(low,goal):low,high=showTarget?Math.max(top,goal):top;
 const y=p=>high===bottom?72:130-116*(p-bottom)/(high-bottom);
 const coords=series.map(([t,p])=>[4+512*(t-start)/range,y(p)]);
 const path=coords.map(([x,v],i)=>(i?'L':'M')+x.toFixed(2)+' '+v.toFixed(2)).join('');
 const last=coords.at(-1)[1];
 const points=coords.map(([x,v],i)=>[x.toFixed(1),v.toFixed(1),shortTime(series[i][0]),usd(prices[i])].join('|')).join(';');
 return `<div class="graph" data-samples="${points}">
  <svg viewBox="0 0 526 144" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 14H526M0 53H526M0 92H526M0 131H526" fill="none" stroke="var(--line)" stroke-dasharray="3 4"/>
    <path class="wash" d="${path}V144H4Z" fill="currentColor" opacity=".24"/>
    ${showTarget?'<path d="M0 '+y(goal)+'H526" stroke="var(--muted)" opacity=".72" stroke-width="1.15" stroke-dasharray="5 5"/>':''}
    <path d="${path}" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    <circle cx="516" cy="${last}" r="9" fill="currentColor" opacity=".16"/>
    <circle cx="516" cy="${last}" r="4.2" fill="currentColor"/>
  </svg>
  <div class="guide" hidden><i></i><span></span></div>
 </div>
 <div class="axis"><span>${shortTime(start)}</span><span>${shortTime((start+end)/2)}</span><span>${shortTime(end)}</span></div>`;
}

// Read the actual nearest sample instead of interpolating a price between candles.
export function inspectChart(box,fraction){
 const graph=box.querySelector('.graph[data-samples]');
 if(!graph)return;
 const guide=graph.querySelector('.guide');
 if(fraction===null){guide.hidden=true;return}
 const points=graph.dataset.samples.split(';').map(s=>s.split('|'));
 const pick=points.reduce((p,q)=>Math.abs(q[0]-fraction*526)<Math.abs(p[0]-fraction*526)?q:p);
 guide.hidden=false;
 guide.style.left=pick[0]*100/526+'%';
 guide.querySelector('i').style.top=pick[1]*100/144+'%';
 const tip=guide.querySelector('span');
 tip.textContent=pick[3]+' · '+pick[2]+' UTC';
 const x=pick[0]/526*graph.clientWidth;
 const left=Math.min(graph.clientWidth-tip.offsetWidth,Math.max(0,x-tip.offsetWidth/2));
 tip.style.left=(left-x)+'px';
}
export function paintQuotes(){
 if(!read||!document.querySelectorAll)return;
 const {prices,now}=read();
 for(const box of document.querySelectorAll('[data-quote]')){
  const {quote:asset,target,choice}=box.dataset;
  const markup=quote(asset,prices?.[asset],+target,choice?{side:choice}:null,now,box.classList.contains('expanded'),+box.dataset.cut||0,+box.dataset.close||0);
  if(box.lastPaint!==markup){
    const before=box.querySelector('.spot strong')?.textContent;
    box.innerHTML=markup;box.lastPaint=markup;
    const price=box.querySelector('.spot strong');
    if(before&&price&&before!==price.textContent){
      price.classList.add('quoteMoved');
      const stage=box.closest?.('.feedChart');
      if(stage){
        const number=v=>Number(v.replace(/[^0-9.]/g,''));
        stage.dataset.move=number(price.textContent)>number(before)?'up':'down';
      }
    }
    if(!before)box.classList.add('traceReady');
    if(box.inspectAt!=null)inspectChart(box,box.inspectAt)}
 }
}
export function watchQuotes(getState){
 read=getState;
 for(const type of ['pointermove','pointerdown']){
  document.addEventListener(type,e=>{
   const graph=e.target.closest?.('.graph[data-samples]');
   if(!graph)return;
   const box=graph.closest('[data-quote]');
   const rect=graph.getBoundingClientRect();
   box.inspectAt=(e.clientX-rect.left)/rect.width;
   inspectChart(box,box.inspectAt);
  });
 }
 document.addEventListener('pointerout',e=>{
   const box=e.target.closest?.('.expanded[data-quote]');
   if(!box||box.contains(e.relatedTarget))return;
   box.inspectAt=null;inspectChart(box,null);
 });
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
