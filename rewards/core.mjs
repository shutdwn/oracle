// Shared by the practice page and the authoritative Node service.
// Dates are UTC milliseconds, prices are micro-USD, amounts are lamport strings.
export const DAY = 86400000;
export const assets = ['SOL','BTC','ETH'];
export const dayOf = t => Math.floor(t / DAY) * DAY;
export const iso = t => new Date(t).toISOString().slice(0,10);
export const sample = { SOL:150000000, BTC:97000000000, ETH:3400000000 };
export const blank = () => ({rounds:[], names:{}, carry:'0'});
export const latest = s => s.rounds.at(-1);
export function check(ok, message) {
  if (!ok) throw new Error(message);
}
export function coins(n) {
  const v = BigInt(n);
  return String(v/1000000000n) + '.' + String(v%1000000000n).padStart(9,'0').replace(/0{1,7}$/,'');
}
export function split(amount) {
  check(/^(0|[1-9]\d{0,18})$/.test(String(amount)), 'Invalid fee amount');
  const n = BigInt(amount), pool = n*80n/100n, dev = n*15n/100n;
  return {gross:String(n), pool:String(pool), dev:String(dev), reserve:String(n-pool-dev)};
}
const validPrice = p => Number.isSafeInteger(p) && p>0 && p<10000000000000;
function community(round) {
  if (!round) return [];
  return Object.entries(round.ideas).map(([id,idea]) => ({
    id,...idea, votes:Object.values(round.votes).filter(x=>x===id).length
  })).sort((a,b)=>b.votes-a.votes || a.id.localeCompare(b.id));
}
export function openRound(state, start, prices, source, fee='0') {
  const previous = latest(state);
  check(start===dayOf(start) && (!previous || previous.done && start>previous.start),'Previous round is open');
  check(assets.every(a=>validPrice(prices[a])),'Missing reference prices');
  const events = assets.map(asset => ({id:asset,asset,level:prices[asset]}));
  const pick = community(previous)[0];
  if (pick?.votes && previous.start+DAY===start) {
    const {asset,shift} = pick;
    events.push({id:'community',asset,shift,level:Math.round(prices[asset]*(100+shift)/100)});
  }
  const r={start,lock:start+18*3600000,end:start+DAY,source,events,entries:{},ideas:{},votes:{},
    ...split(fee),carry:state.carry,receipts:[],done:false};
  state.rounds.push(r);
  return r;
}
export function submit(state, uid, req, now) {
  const r=latest(state);
  check(r && !r.done && r.start===req.round && now>=r.start && now<r.lock,'This round is locked');
  check(Object.hasOwn(state.names,uid),'Sign in again');
  const {type,id,side,asset,shift}=req;
  if (type==='pick') {
    check(r.events.some(e=>e.id===id) && ['yes','no'].includes(side),'Invalid prediction');
    const row = r.entries[uid] ??= {};
    check(!row[id],'Prediction already sealed');
    row[id]={side,at:now};
  } else if (type==='propose') {
    check(assets.includes(asset) && [-5,-3,-1,1,3,5].includes(shift),'Invalid target');
    check(!Object.values(r.ideas).some(i=>i.by===uid),'One proposal per day');
    const key = asset+'_'+shift;
    check(!r.ideas[key],'Already proposed. Vote for it instead.');
    r.ideas[key]={by:uid,asset,shift};
    r.votes[uid]=key;
  } else {
    check(type==='vote' && typeof id==='string' && Object.hasOwn(r.ideas,id),'Unknown proposal');
    r.votes[uid]=id;
  }
}
// Used only by the trusted service for independently verified receipts.
export function credit(state, receipt) {
  const r=latest(state);
  check(r && !r.done && r.start<=receipt.at && receipt.at<r.end,'Wrong receipt period');
  check(!state.rounds.some(x=>x.receipts.some(t=>t.id===receipt.id)),'Duplicate receipt');
  check(typeof receipt.amount==='string' && BigInt(receipt.amount)>0n,'Invalid receipt');
  Object.assign(r,split(BigInt(r.gross)+BigInt(receipt.amount)));
  r.receipts.push(receipt);
}
export function settle(state, close, now) {
  const r=latest(state);
  check(r && !r.done && now>=r.end,'Round is open or already settled');
  check(assets.every(a=>validPrice(close[a])),'Missing final prices');
  const results={}, totalPool=BigInt(r.pool)+BigInt(r.carry);
  let points=0, paid=0n;
  for (const [uid,entries] of Object.entries(r.entries)) {
    let hits=0;
    for (const e of r.events) {
      const pick=entries[e.id];
      if (pick && pick.at>=r.start && pick.at<r.lock &&
          pick.side===(close[e.asset]>e.level?'yes':'no')) hits++;
    }
    results[uid]={hits,played:Object.keys(entries).length,points:hits*100,award:'0'};
    points+=hits*100;
  }
  for (const row of Object.values(results)) {
    const amount=points ? totalPool*BigInt(row.points)/BigInt(points) : 0n;
    paid+=amount;
    row.award=String(amount);
  }
  state.carry=String(totalPool-paid);
  Object.assign(r,{done:true,close,points,results,paid:String(paid),remaining:state.carry});
  return r;
}
export function publicRound(r,names) {
  const {start,lock,end,events,source,gross,pool,dev,reserve,carry,receipts,done,
    close,points,paid,remaining}=r;
  return {start,lock,end,events,source,gross,pool,dev,reserve,carry,receipts,done,close,points,paid,remaining,
    observed:!!r.observed,
    outcomes:done ? Object.entries(r.results).map(([id,row])=>({
      alias:names[id],...row,entries:r.entries[id]
    })):[]};
}
export function view(state, uid, now) {
  const current=latest(state);
  const monday=dayOf(now)-((new Date(now).getUTCDay()+6)%7)*DAY;
  const league=new Map(), history=[];
  let points=0, balance=0n;
  for (const r of state.rounds) {
    if(!r.done)continue;
    if (r.start>=monday) for (const [id,row] of Object.entries(r.results)) {
      const l=league.get(id) || {alias:state.names[id],me:id===uid,points:0,hits:0,played:0};
      for (const k of ['points','hits','played']) l[k]+=row[k];
      league.set(id,l);
    }
    const mine=r.results[uid];
    if(mine) {points+=mine.points; balance+=BigInt(mine.award)}
    history.push({start:r.start,paid:r.paid,pool:r.pool,carry:r.carry,remaining:r.remaining,points:r.points,mine});
  }
  return {now,alias:state.names[uid],points,balance:String(balance),monday,
    league:[...league.values()].sort((a,b)=>b.points-a.points||a.alias.localeCompare(b.alias)),
    history:history.reverse().slice(0,30),round:current && publicRound(current,state.names),
    mine:current?.entries[uid]||{}, score:current?.results?.[uid], participants:Object.keys(current?.entries||{}).length,
    proposals:community(current).map(({id,asset,shift,votes,by})=>({id,asset,shift,votes,mine:uid===by})),
    voted:current?.votes[uid]};
}
