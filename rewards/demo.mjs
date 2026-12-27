import {blank,openRound,latest,sample,submit,settle,view,dayOf,check,assets,DAY} from './core.mjs';
const key='oracle.practice.v1';
export function sandbox(storage, name) {
  let state;
  try {state=JSON.parse(storage?.getItem(key)||'null')}catch{}
  const start=()=> {
    state=blank();
    state.names={me:name||'you',a:'luna',b:'ocean',c:'ember'};
    startDay(dayOf(Date.now()),sample);
  };
  function startDay(t,prices) {
    const r=openRound(state,t,prices,'Practice','10000000000');
    for(const [i,id] of ['a','b','c'].entries()) {
      r.events.forEach((e,j)=>submit(state,id,{round:t,type:'pick',id:e.id,side:i===j?'no':'yes'},t+1000));
    }
    submit(state,'a',{round:t,type:'propose',asset:'ETH',shift:3},t+1000);
  }
  if(!state) start();
  return (req={})=>{
    const r=latest(state);
    if(req.type==='reset')start();
    else if(req.type==='finish'){
      check(Object.keys(r.entries.me||{}).length,'Seal a prediction first');
      const close=Object.fromEntries(assets.map(a=>[a,Math.round(r.events.find(e=>e.asset===a).level*(0.955+Math.random()*0.09))]));
      settle(state,close,r.end);
    } else if(req.type==='next')startDay(r.end,r.close);
    else if(req.type)submit(state,'me',req,r.start+12*3600000);
    let saved=true;
    try {storage.setItem(key,JSON.stringify(state))}catch{saved=false}
    const cur=latest(state);
    return {...view(state,'me',cur.start+(cur.done?DAY-1:12*3600000)),practice:true,saved};
  };
}
