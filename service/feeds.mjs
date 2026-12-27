import {createHash} from 'node:crypto';
import {check,assets,dayOf,DAY,latest,openRound,credit,settle,sample} from '../rewards/core.mjs';

const PYTH = 'https://pyth.dourolabs.app/v1';
const PUMP = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P';
const SOL = 'So11111111111111111111111111111111111111112';
const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function decode58(s) {
  check(typeof s==='string' && s.length>0 && s.length<=100,'Invalid base58');
  let n=0n;
  for (const ch of s) {
    const index=alphabet.indexOf(ch);
    check(index!==-1,'Invalid base58');
    n=n*58n+BigInt(index);
  }
  const bytes=[];
  while (n) {bytes.unshift(Number(n%256n)); n/=256n}
  return Buffer.concat([Buffer.alloc(s.match(/^1*/)[0].length),Buffer.from(bytes)]);
}
async function json(url,options) {
  const response=await fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(10000)});
  check(response.ok,'Upstream error '+response.status);
  return response.json();
}
export function parsePrices(rows,ids,ts) {
  const prices={};
  for(const asset of assets) {
    const x=rows.find(r=>r.price_feed_id===ids[asset]);
    check(x && x.channel_name==='real_time' && Number.isSafeInteger(x.feed_update_timestamp)
      && x.feed_update_timestamp>=ts && x.feed_update_timestamp<=ts+60000000,
      'Missing or stale price for '+asset);
    check(Number.isSafeInteger(x.price) && x.price>0 && Number.isSafeInteger(x.confidence)
      && x.confidence>=0 && x.confidence*100<=x.price && Number.isInteger(x.exponent)
      && x.exponent>=-15 && x.exponent<=3,'Bad price quality');
    const shift=6+x.exponent;
    const unit=10n**BigInt(Math.abs(shift));
    const micro=shift<0?(BigInt(x.price)+unit/2n)/unit:BigInt(x.price)*unit;
    check(micro>0n && micro<10000000000000n,'Price out of range');
    prices[asset]=Number(micro);
  }
  return prices;
}
export function priceReader(key) {
  let cached;
  return async (start,priorIds)=>{
    let ids=priorIds || cached;
    if (!ids) {
      const symbols=await json(PYTH+'/symbols');
      ids=Object.fromEntries(assets.map(a=>[a,symbols.find(s=>s.symbol==='Crypto.'+a+'/USD')?.pyth_lazer_id]));
      check(assets.every(a=>Number.isSafeInteger(ids[a])) && new Set(Object.values(ids)).size===assets.length,'Missing Pyth feed');
      cached=ids;
    }
    const q=new URLSearchParams({timestamp:String(start*1000),mode:'after',lookahead_seconds:'60'});
    for (const a of assets)q.append('ids',ids[a]);
    const rows=await json(PYTH+'/real_time/price?'+q,{headers:{Authorization:'Bearer '+key}});
    return {prices:parsePrices(rows,ids,start*1000),ids,updates:rows.map(x=>[x.price_feed_id,x.feed_update_timestamp])};
  };
}

// Only the narrow native SOL, single-distribution transaction format is recognized.
// A separate fee payer keeps transaction costs out of the recipient's balance delta.
export function verifyReceipt(tx,id,{mint,treasury}) {
  check(tx && tx.meta?.err===null && tx.transaction.signatures[0]===id &&
    Number.isSafeInteger(tx.blockTime),'Unconfirmed transfer');
  const {accountKeys,instructions}=tx.transaction.message;
  const keys=accountKeys.map(k=>k.pubkey);
  const i=keys.indexOf(treasury);
  const ops=instructions.filter(ix=>ix.programId!=='ComputeBudget111111111111111111111111111111');
  const ix=ops[0],acc=ix?.accounts;
  check(ops.length===1 && ix.programId===PUMP && acc?.[1]===mint &&
    acc[9]===SOL && acc.slice(12).includes(treasury) && i>0 &&
    !accountKeys[i].signer && accountKeys[i].writable,'Unsupported payment route');
  const data=decode58(ix.data);
  const tag=createHash('sha256').update('global:distribute_creator_fees_v2').digest().subarray(0,8);
  check(data.length===9 && data.subarray(0,8).equals(tag),'Unexpected distribution instruction');
  const before=tx.meta.preBalances[i],after=tx.meta.postBalances[i];
  check(Number.isSafeInteger(before) && Number.isSafeInteger(after) && after>before,'Invalid SOL delta');
  return {id,at:tx.blockTime*1000,amount:String(BigInt(after)-BigInt(before))};
}
export function feeReader(config) {
  const {mint,treasury,rpc}=config;
  check(decode58(mint).length===32 && decode58(treasury).length===32 && new URL(rpc).protocol==='https:','Invalid fee reader configuration');
  async function call(method,params) {
    const out=await json(rpc,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});
    check(!out.error && out.result!=null,'Solana RPC unavailable');
    return out.result;
  }
  return async function scan(r) {
    const known=new Set(r.receipts.map(x=>x.id)), found=[];
    let before;
    for (let page=0;page<20;page++) {
      const sigs=await call('getSignaturesForAddress',[treasury,{commitment:'finalized',limit:100,before}]);
      for (const row of sigs) {
        if (row.err || known.has(row.signature)) continue;
        check(Number.isSafeInteger(row.blockTime),'Missing transaction time');
        if (row.blockTime*1000<r.start || row.blockTime*1000>=r.end)continue;
        const tx=await call('getTransaction',[row.signature,{maxSupportedTransactionVersion:0,encoding:'jsonParsed',commitment:'finalized'}]);
        try {found.push(verifyReceipt(tx,row.signature,config))}
        catch {console.warn('Ignored unsupported treasury transaction',row.signature)}
      }
      if(sigs.length<100 || sigs.at(-1).blockTime*1000<r.start)return found;
      before=sigs.at(-1).signature;
    }
    throw Error('Treasury scan truncated');
  };
}

export function scheduler(db,{readPrice,scan,now=Date.now}={}) {
  const source=readPrice?'Pyth':'Simulated';
  async function prices(t,ids) {
    if(readPrice)return readPrice(t,ids);
    return {prices:Object.fromEntries(assets.map((a,i)=>[a,Math.round(sample[a]*(1+0.04*Math.sin(t/DAY+i*3.1)))]))};
  }
  let running=false;
  return async function tick() {
    if(running)return;
    running=true;
    try {
      const r=await db.tx(s=>latest(s));
      const time=now();
      if(r)check(r.source===source && r.observed===!!scan,'Use a separate database when changing modes');
      const due=r && !r.done && time>=r.end+(scan?120000:0);
      const t=due?r.end:dayOf(time);
      const info=!r || r.done || due?await prices(t,r?.feed?.ids):null;
      const incoming=r && !r.done && scan?await scan(r):[];
      await db.tx(s=>{
        const cur=latest(s);
        if(cur?.start!==r?.start || cur?.done!==r?.done)return;
        for(const item of incoming)if(!cur.receipts.some(x=>x.id===item.id))credit(s,item);
        if(due) {
          cur.closingFeed=info;
          // Freeze verified recipients in the private record, never in publicRound.
          cur.walletSnapshot=Object.fromEntries(Object.entries(s.wallets)
            .filter(([,uid])=>Object.hasOwn(cur.entries,uid)).map(([address,uid])=>[uid,address]));
          settle(s,info.prices,time);
        }
        if(!cur || cur.done) {
          const opened=openRound(s,t,info.prices,source,scan?'0':'10000000000');
          opened.feed=info;
          opened.observed=!!scan;
        }
      });
    } finally {running=false}
  };
}
