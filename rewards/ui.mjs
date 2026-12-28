import {coins,assets,iso,check,DAY} from './core.mjs';
import {sandbox} from './demo.mjs';

const el=id=>document.getElementById(id);
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const cash=n=>'$'+(n/1000000).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:6});
const amount=n=>coins(n)+' SOL';
const side=x=>x==='yes'?'Yes':'No';
const icons={BTC:'₿',SOL:'≋',ETH:'♦'};
const {service,league:endpoint}=document.documentElement.dataset;
const practiceLink=service==='league' && new URLSearchParams(location.search).has('practice');
const remote=service==='league' && !!endpoint && !practiceLink;
const shared=remote||service==='server';
const deviceSlot='oracle.league.device.v1';
let deviceKey,lifetime=false;
let storage,name;
try {
  storage=localStorage;
  name=JSON.parse(storage.getItem('oracle-v1')||'null')?.user?.name;
} catch {}
const demo=sandbox(storage,name);
let practice=!shared,section='Today',data,busy=false,lastTime,alertTimer;
const tabs=['Today','League','Community','Rewards','Treasury'];
const btn=(type,label,value='',style='outline')=>'<button type="button" class="'+style+'" data-act="'+type+'" data-value="'+esc(value)+'">'+label+'</button>';
const stat=(title,n)=>'<div><small>'+title+'</small><b>'+n+'</b></div>';
const row=(a,b,extra='')=>'<div class="row '+extra+'"><span>'+a+'</span><b>'+b+'</b></div>';
const tag=(text,style='')=>'<span class="pill '+style+'">'+text+'</span>';
const empty=msg=>'<div class="panel"><p>'+msg+'</p></div>';
const short=a=>esc(a.slice(0,4)+'…'+a.slice(-4));
const displayName=x=>esc(x.alias)+(x.me?' (you)':'');
function notice(msg,error=false) {
  clearTimeout(alertTimer);
  el('notice').hidden=!msg;
  el('notice').className=error?'error':'';
  el('notice').textContent=msg;
  if(!error) alertTimer=setTimeout(()=>el('notice').hidden=true,4500);
}
function dialog(title,body) {
  el('modalTitle').textContent=title;
  el('detail').innerHTML=body;
  el('modal').showModal();
}
function saveDevice(key) {
  try{
    storage.setItem(deviceSlot,key);
    if(storage.getItem(deviceSlot)!==key)throw Error();
  }catch{throw Error('Allow browser storage to keep your league profile, or choose Practice.')}
  deviceKey=key;
}
function device(){
  const saved=storage?.getItem(deviceSlot);
  if(deviceKey && deviceKey!==saved)throw Error('Your profile changed in another tab. Reload the page.');
  if(!saved)saveDevice(Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join(''));
  else deviceKey=saved;
  return deviceKey;
}
async function leagueRequest(action={type:'state'},key=device()){
  check(/^[a-f0-9]{64}$/.test(key),'Enter your 64-character recovery code.');
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),15000);
  try{
    const result=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
      cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal,body:JSON.stringify({key,action})});
    const json=await result.json();
    check(result.ok,json.error||'League temporarily unavailable. Please retry.');
    return json;
  }catch(e){
    if(e.name==='AbortError'||e instanceof TypeError)throw Error('Unable to reach the league. Check your connection and retry.');
    throw e;
  }finally{clearTimeout(timer)}
}
async function api(req) {
  if(practice)return demo(req);
  if(remote)return leagueRequest(req);
  const result=await fetch('/api/rewards/state',req?{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(req)
  }:{cache:'no-store'});
  const json=await result.json();
  check(result.ok,json.error||'Please try again');
  return json;
}
async function refresh(req,message) {
  data=await api(req);
  lastTime=Date.now();
  render();
  if(message)notice(message);
}
function clock() {
  const r=data?.round;
  if(!r || practice || !el('deadline'))return;
  const t=data.now+Date.now()-lastTime;
  if(t>=r.lock && data.now<r.lock){data.now=t; lastTime=Date.now();render();return}
  const end=t<r.lock?r.lock:r.end;
  const left=Math.max(0,Math.floor((end-t)/1000));
  el('deadline').textContent=left?(t<r.lock?'Locks in ':'Results in ')+
    [Math.floor(left/3600),Math.floor(left%3600/60),left%60].map(x=>String(x).padStart(2,'0')).join(':'):'Waiting for verified results';
}
function title(t,note,cta=''){
  return '<div class="line"><div><h2>'+t+'</h2><p class="note">'+note+'</p></div>'+cta+'</div>';
}
const locked=()=>data.round.done || data.now>=data.round.lock;
function events() {
  const r=data.round,n=Object.keys(data.mine).length;
  const action=practice?(r.done?btn('next','Next day →','','primary'):n?btn('finish','Reveal practice results','','mint'):''):'<span class="pill" id="deadline"></span>';
  let out=title(r.done?'Round results':'Make a prediction',
    iso(r.start)+' · '+(practice?'Practice day':remote?'Locks 23:55 UTC · Results after 00:00 UTC':'Locks 18:00 UTC · Results 00:00 UTC')+' · '+n+'/'+r.events.length+' sealed',action);
  if(r.done && data.score)out+='<div class="info">'+data.score.hits+' correct · +'+data.score.points+' points · '+amount(data.score.award)+' simulated reward</div>';
  out+='<div class="grid">'+r.events.map(e=>{
    const entry=data.mine[e.id];
    const result=r.done?(r.close[e.asset]>e.level?'yes':'no'):null;
    const label=e.id==='community'?'Community':'100 pts';
    let foot='';
    if(r.done)foot='<p>Closed at '+cash(r.close[e.asset])+' · '+side(result)+'</p>'+
      (entry?tag('You chose '+side(entry.side)+' · '+(entry.side===result?'+100 pts':'Miss'),entry.side===result?'good':''):tag('Skipped'));
    else if(entry)foot=tag('✓ Sealed · '+side(entry.side),'good');
    else if(locked())foot=tag('Entries closed');
    else foot='<div class="actions">'+btn('pick','Yes',e.id+':yes')+btn('pick','No',e.id+':no')+'</div>';
    return '<article class="card"><div class="line"><div class="symbol"><span class="badge '+e.asset+'">'+icons[e.asset]+'</span>'+e.asset+' / USD</div>'+tag(label)+'</div>'+
      '<h3>Will '+e.asset+' close above '+cash(e.level)+'?</h3><p class="note">'+(e.shift?'Community target · 100 pts':'Daily opening price · Ties count as No')+'</p>'+foot+'</article>';
  }).join('')+'</div>';
  return out+'<p class="note">'+(practice?'Practice uses fictional prices and three example players. Seal an answer, then reveal the day early.':(remote?'We compare the next Coinbase daily opening price with the target. ':'')+'One answer per question. Your sealed choices become public under your player alias after settlement.')+'</p>'+
    (data.history.length?'<div class="panel">'+title('Latest round',iso(data.history[0].start),btn('tab','View rewards →','Rewards'))+'</div>':'');
}
function league(){
  if(remote&&!practice){
    const board=lifetime?data.allTime:data.league;
    return title(lifetime?'All-time league':'Weekly league',lifetime?'All settled rounds':iso(data.monday)+' – '+iso(data.monday+6*DAY)+' · UTC',
      btn('period',lifetime?'View weekly':'View all-time'))+
      (board.length?'<div class="panel">'+board.map(x=>row('<b>'+x.position+'. '+displayName(x)+'</b> &nbsp; '+
        (x.played?x.hits+'/'+x.played+' correct':'Awaiting results'),x.points+' pts',x.me?'me':'')).join('')+'</div>':
        empty('No entries yet. Seal a prediction in Today to join the leaderboard.'))+
      '<p class="note">Top 100 and your rank · 100 points per correct answer. The week starts Monday at 00:00 UTC. All-time points stay on your profile.</p>';
  }
  return title('Weekly league',iso(data.monday)+' – '+iso(data.monday+6*DAY)+' · 100 points per correct prediction')+
    (data.league.length?'<div class="panel">'+data.league.map((x,i)=>row('<b>'+(i+1)+'. '+displayName(x)+'</b> &nbsp; '+x.hits+'/'+x.played+' correct',x.points+' pts',x.me?'me':'')).join('')+'</div>':
    empty('Standings appear after the first round settles.'))+
    '<p class="note">Rankings reset each Monday at 00:00 UTC. Lifetime points stay in Rewards. Weekly rank does not change daily payouts.</p>';
}
function communityPage() {
  const create=!locked()&&!data.proposals.some(x=>x.mine);
  return title('Tomorrow’s challenge','The most popular target becomes a bonus question. A tie goes to the first target in asset and shift order.')+
   (create?'<div class="panel"><h3>Suggest a change from tomorrow’s opening price</h3><div class="actions" style="margin-top:14px">'+
     '<select id="asset" aria-label="Asset">'+assets.map(a=>'<option>'+a+'</option>').join('')+'</select>'+
     '<select id="shift" aria-label="Price change">'+[1,3,5,-1,-3,-5].map(x=>'<option value="'+x+'">'+(x>0?'+':'')+x+'%</option>').join('')+'</select>'+
     btn('propose','Submit & vote','','primary')+'</div></div>':'')+
   (data.proposals.length?'<div class="panel">'+data.proposals.map(x=>row('<b>'+x.asset+' / USD</b> · '+(x.shift>0?'+':'')+x.shift+'% '+(x.mine?'· yours':''),
     x.votes+' votes &nbsp; '+(data.voted===x.id?tag('Voted','good'):locked()?'':btn('vote','Vote',x.id)))).join('')+'</div>':empty('No proposals yet.'))+
   '<p class="note">'+(locked()?'Voting closed for this day.':'One proposal and one movable vote per player each day. Submitting a proposal moves your vote to it.')+'</p>';
}
function rewards(){
  const mine=data.history.filter(x=>x.mine);
  return title('Your rewards','@'+esc(data.alias)+' · All rounds')+
   '<div class="panel"><div class="numbers">'+stat('Oracle Points',data.points)+stat('Simulated total',amount(data.balance))+'</div>'+
   '<p style="margin-top:16px">These balances have no monetary value. There are no deposits or withdrawals.</p></div>'+
   '<h3>Prediction history</h3>'+(mine.length?'<div class="panel">'+mine.map(h=>row(iso(h.start)+' · '+h.mine.hits+'/'+h.mine.played+' correct',
   '+'+h.mine.points+' pts · '+amount(h.mine.award)+' '+btn('audit','Details',h.start))).join('')+'</div>':empty('Results from your last 30 rounds will appear here.'))+
   (practice?'':remote?'<p class="note">Your points are saved on the server. Keep your private recovery code before changing devices or clearing site data.</p>'+btn('account','Manage profile'):data.address?'<p>Signed in with '+short(data.address)+'.</p>':'<p class="note">Guest access lasts 30 days in this browser. Link a new wallet to recover your profile on another device.</p>');
}
function treasury(){
  const r=data.round;
  return title('Daily treasury',iso(r.start)+' · '+(r.observed?'Read-only fee monitor':'Simulated creator fees'),btn('export','Export round data'))+
    '<div class="panel">'+row('Creator fees',amount(r.gross))+row('Reward fund · 80%',amount(r.pool))+row('Development · 15%',amount(r.dev))+row('Reserve · 5% + rounding',amount(r.reserve))+
    row('Carried from last round',amount(r.carry))+row('Available for this round',amount(BigInt(r.pool)+BigInt(r.carry)),'me')+'</div>'+
    '<p class="note">Each winner receives the pool multiplied by their share of correct answers. Unallocated lamports carry forward. No SOL is transferred.</p>'+
    (r.receipts.length?'<div class="panel"><h3>Confirmed receipts</h3>'+r.receipts.map(t=>row('<a href="https://explorer.solana.com/tx/'+esc(t.id)+'" target="_blank" rel="noopener noreferrer">'+short(t.id)+'</a>',amount(t.amount))).join('')+'</div>':'')+
    '<h3 style="margin-top:24px">Round ledger</h3>'+(data.history.length?'<div class="panel">'+data.history.map(h=>row(iso(h.start)+' · '+h.points+' pts',amount(h.paid)+' allocated '+btn('audit','Details',h.start))).join('')+'</div>':empty('No settled rounds yet.'));
}
function render(){
  const d=data,r=d.round;
  el('mode').textContent=practice?'Practice · Simulated SOL':remote?'Shared league · Coinbase · Simulated SOL':(r?.source||'Waiting for feed')+' · Test rewards';
  el('account').hidden=practice;
  el('account').textContent=remote?'@'+d.alias:d.address?short(d.address):'Connect wallet';
  el('switch').hidden=!shared;
  el('switch').textContent=practice?'Shared league':'Practice';
  el('reset').hidden=!practice;
  el('foot').textContent=practice?(d.saved?'Practice only · Saved on this device':'Practice only · Storage unavailable'):
    (remote?'Shared league':'Test league')+' · No real payouts · @'+d.alias;
  el('numbers').innerHTML=stat(remote&&!practice?'Simulated pool':'Daily pool',r?amount(BigInt(r.pool)+BigInt(r.carry)):'—')+
    stat('Your points',d.points)+stat(remote&&!practice?'Playing today':'Players',d.participants);
  el('tabs').innerHTML=tabs.map(t=>btn('tab',t,t,section===t?'active':'')).join('');
  el('content').innerHTML=r?({Today:events,League:league,Community:communityPage,Rewards:rewards,Treasury:treasury})[section]():
    empty('Waiting for verified opening prices. Practice mode is available while the feed is offline.');
  clock();
}
async function audit(){
  if(practice) {
    const saved=JSON.parse(storage?.getItem('oracle.practice.v1')||'null');
    check(saved,'Enable browser storage to export practice results.');
    return {mode:'Practice',rounds:saved.rounds.slice(-31).map(r=>({...r,players:saved.names}))};
  }
  if(remote)return leagueRequest({type:'audit'});
  const response=await fetch('/api/rewards/audit');
  check(response.ok,'Unable to load the public ledger.');
  return response.json();
}
async function inspect(start){
  const r=(await audit()).rounds.find(x=>x.start===Number(start));
  check(r?.done,'Round unavailable');
  const players=r.outcomes||Object.entries(r.results).map(([id,x])=>({...x,alias:r.players[id],entries:r.entries[id]}));
  dialog('Round · '+iso(r.start),'<p>'+esc(r.source)+' · '+r.points+' points · '+amount(r.paid)+' allocated · '+amount(r.remaining)+' carried</p>'+
    r.events.map(e=>row(e.asset+' above '+cash(e.level),cash(r.close[e.asset])+' · '+(r.close[e.asset]>e.level?'Yes':'No'))).join('')+
    '<h3>Simulated awards</h3>'+players.map(x=>row(esc(x.alias)+' · '+x.points+' pts',amount(x.award))).join(''));
}
async function wallet(which){
  const w=which==='Phantom'?window.phantom?.solana:window.solflare;
  check(w?.connect && w?.signMessage,'Open this page in a browser with '+which+' installed.');
  const connection=await w.connect();
  const address=(connection?.publicKey||w.publicKey).toString();
  const {message}=await api({type:'challenge',address});
  const signed=await w.signMessage(new TextEncoder().encode(message),'utf8');
  const signature=btoa(String.fromCharCode(...(signed.signature||signed)));
  await refresh({type:'verify',address,signature},'Wallet verified.');
}
function profile(){
  dialog('League profile','<p>Playing as <b>@'+esc(data.alias)+'</b>. Your name is public. Change it once every 24 hours.</p>'+
    '<label for="handle">Player name</label><input id="handle" maxlength="18" autocomplete="off" placeholder="3–18 letters, digits or underscores">'+
    btn('rename','Save name','','primary')+'<hr><h3>Keep your progress</h3>'+
    (data.registered?'<p>Save your private code before clearing browser data. Anyone with the code can access this profile. Never share it.</p>'+btn('reveal','Show recovery code'):
     '<p>Save a name or seal your first prediction to create a profile and unlock your recovery code.</p>')+
    '<p>Already played on another device?</p>'+btn('recover','Restore profile'));
}
async function act(t,v) {
  const r=data?.round;
  switch(t) {
    case 'tab':section=v;render();
      if(remote&&!practice && (v==='League'||v==='Community'||Date.now()-lastTime>60000))await refresh();
      break;
    case 'period':lifetime=!lifetime;render();break;
    case 'rename':await refresh({type:'rename',alias:el('handle').value.trim()},'Name saved. Open your profile to save your recovery code.');break;
    case 'reveal':dialog('Private recovery code','<p>Keep this code in a password manager. Never post it or send it to anyone.</p><div class="code">'+esc(device())+'</div>');break;
    case 'recover':dialog('Restore profile','<p>This switches profiles on this device. Save your current code first. Points cannot be merged.</p>'+
      '<label for="savedCode">Private recovery code</label><input type="password" autocomplete="off" id="savedCode" maxlength="64" spellcheck="false">'+
      btn('restore','Restore profile','','primary'));break;
    case 'restore':{
      const code=el('savedCode').value.trim().toLowerCase();
      el('savedCode').value='';
      const recovered=await leagueRequest({type:'restore'},code);
      saveDevice(code);data=recovered;lastTime=Date.now();render();notice('Profile restored.');break;
    }
    case 'pick':{
      const [id,answer]=v.split(':');
      const e=r.events.find(x=>x.id===id);
      dialog('Seal your prediction?', '<h3>Will '+e.asset+' close above '+cash(e.level)+'?</h3><p>Your answer is <b>'+side(answer)+'</b>. You can only answer once. No funds are required.</p><div class="actions">'+btn('cancel','Go back')+btn('seal','Seal '+side(answer),v,'primary')+'</div>');
      break;
    }
    case 'seal':{
      const [id,answer]=v.split(':');
      await refresh({type:'pick',round:r.start,id,side:answer},remote&&!practice?'Prediction saved. Click your @name to back up your profile.':'Prediction sealed.');break;
    }
    case 'finish': await refresh({type:'finish'});break;
    case 'next': await refresh({type:'next'});break;
    case 'propose':await refresh({type:'propose',round:r.start,asset:el('asset').value,shift:Number(el('shift').value)},'Target submitted.');break;
    case 'vote':await refresh({type:'vote',round:r.start,id:v},'Vote saved.');break;
    case 'reset':dialog('Reset practice?', '<p>This clears local practice rounds and points only.</p><div class="actions">'+btn('cancel','Keep results')+btn('clear','Clear practice','','primary')+'</div>');break;
    case 'clear':section='Today';await refresh({type:'reset'});break;
    case 'switch':{
      const previous=section;
      practice=!practice;section='Today';
      try{await refresh()}catch(e){practice=!practice;section=previous;throw e}
      break;
    }
    case 'rules':dialog('How rewards work','<p>'+(practice?'Choose Yes or No, then reveal practice results.':remote?'Seal your prediction before 23:55 UTC. The next Coinbase opening price settles the round after 00:00 UTC.':'Choose Yes or No before 18:00 UTC. The next opening price settles the round at 00:00 UTC.')+' Each correct answer earns 100 Oracle Points. Equality counts as No.</p><p>Your share equals your daily points divided by all daily points. With 200 out of 800 points you get 25% of that day’s pool. No winners? The pool rolls over.</p><p>Classic predictions and Battles are self-rated and stay outside this league. Entry is free. No token purchase, stake or transfer.</p><p>Practice has simulated prices and example players. The shared league uses the source displayed above. All rewards are simulations with no cash value.</p>');break;
    case 'account':if(remote&&!practice){profile();break}dialog(data.address?'Wallet profile':'Connect a wallet',data.address?
      '<p>'+esc(data.address)+'</p><p>Sign out of this browser and start a guest session.</p>'+btn('logout','Sign out'):
      '<p>Sign a one-time message. No transaction or token balance is required. If the wallet already has a profile, signing in switches to it. Guest scores cannot be merged.</p><div class="actions">'+btn('wallet','Phantom','Phantom','primary')+btn('wallet','Solflare','Solflare')+'</div>');break;
    case 'wallet':await wallet(v);break;
    case 'logout':await refresh({type:'logout'},'Signed out.');break;
    case 'audit':await inspect(v);break;
    case 'export':{
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([JSON.stringify(await audit(),null,2)],{type:'application/json'}));
      a.download='oracle-rounds-'+iso(r.start)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);break;
    }
    case 'retry':await refresh();break;
  }
}
document.addEventListener('click',async event=>{
  const b=event.target.closest('button');
  if(!b || busy)return;
  if(el('modal').open){
    el('modal').close();
    if(b.dataset.act!=='rename' && b.dataset.act!=='restore')el('detail').innerHTML='';
  }
  notice('');
  busy=true;
  try {await act(b.dataset.act||b.id,b.dataset.value)}
  catch(e){notice(e.message,true);el('notice').scrollIntoView({block:'nearest'})}
  finally{busy=false}
});
busy=true;
refresh().catch(e=>{
  notice(e.message,true);
  el('mode').textContent='League unavailable';
  el('content').innerHTML=btn('retry','Try again')+(shared?btn('switch','Play local practice'):'');
}).finally(()=>{busy=false});
setInterval(clock,1000);
setInterval(async()=>{
  if(!data || practice || busy || document.hidden || el('modal').open)return;
  const asset=el('asset')?.value,shift=el('shift')?.value;
  if(section==='Community' && ['asset','shift'].includes(document.activeElement?.id))return;
  busy=true;
  try{
    await refresh();
    if(asset && el('asset')){el('asset').value=asset;el('shift').value=shift}
    if(el('notice').textContent?.startsWith('Connection interrupted.'))notice('');
  }catch{notice('Connection interrupted. Showing the last known results.',true)}
  finally{busy=false}
},60000);
