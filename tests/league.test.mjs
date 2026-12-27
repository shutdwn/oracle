import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,createHash} from 'node:crypto';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {blank,openRound,latest,submit,sample,DAY,credit,settle,view,split,coins} from '../rewards/core.mjs';
import {sandbox} from '../rewards/demo.mjs';
import {parsePrices,verifyReceipt,scheduler} from '../service/feeds.mjs';
import {store} from '../service/store.mjs';
import {createService} from '../service/server.mjs';
import {plan} from '../service/plan.mjs';

const t=Date.UTC(2026,11,20);
const make=(gross='10000000000')=>{
  const s=blank();
  s.names={a:'A',b:'B',c:'C'};
  openRound(s,t,sample,'Test',gross);
  return s;
};
const pick=(s,user,id,side='no',now=t)=>submit(s,user,{type:'pick',round:latest(s).start,id,side},now);
test('80/15/5 and lamport precision',()=>{
  assert.deepEqual(split('10000000000'),{gross:'10000000000',pool:'8000000000',dev:'1500000000',reserve:'500000000'});
  assert.equal(coins(1000000001n),'1.000000001');
  assert.equal(coins(8000000000n),'8.00');
  for(const n of [0n,1n,13n,23n,9876543210987654321n]) {
    const x=split(n);
    assert.equal(BigInt(x.pool)+BigInt(x.dev)+BigInt(x.reserve),n);
  }
  assert.throws(()=>split(-10));
});
test('blind answers, one per event, immutable, no client outcomes, exact deadline',()=>{
  const s=make(),r=latest(s);
  pick(s,'a','SOL','yes',r.lock-1);
  assert.deepEqual(view(s,'b',t).round.outcomes,[]);
  assert.equal(view(s,'b',t).round.entries,undefined);
  assert.throws(()=>pick(s,'a','SOL'));
  assert.throws(()=>pick(s,'a','BTC','yes',r.lock));
  assert.throws(()=>pick(s,'a','classic'));
  assert.throws(()=>submit(s,'a',{type:'settle',round:t},t));
  assert.throws(()=>settle(s,sample,r.end-1));
  assert.throws(()=>settle(s,{},r.end));
  assert.equal(settle(s,sample,r.end).paid,'0');
  assert.throws(()=>settle(s,sample,r.end));
});
test('proportional allocation conserves funds, no payout for wrong answers, no balance gate',()=>{
  const s=make();
  pick(s,'a','SOL');pick(s,'a','BTC');pick(s,'b','BTC');pick(s,'c','ETH','yes');
  const r=settle(s,sample,t+DAY);
  assert.deepEqual(Object.values(r.results).map(x=>x.award),['5333333333','2666666666','0']);
  assert.equal(r.remaining,'1');
  assert.equal(view(s,'a',t+DAY-1).league[0].points,200);
  assert.equal(view(s,'a',t+DAY).league.length,0);
  assert.equal(view(s,'a',t+DAY).points,200);
});
test('all losses carry forward once, tie is No',()=>{
  const s=make();pick(s,'a','ETH','yes');
  settle(s,sample,t+DAY);
  openRound(s,t+DAY,sample,'Test','0');
  pick(s,'b','BTC','no',t+DAY);
  assert.equal(settle(s,sample,t+2*DAY).paid,'8000000000');
  assert.equal(s.carry,'0');
});
test('vote moves, proposals are bounded and added only to the next day',()=>{
  const s=make(),idea={type:'propose',round:t,asset:'SOL',shift:3};
  submit(s,'a',idea,t);
  assert.throws(()=>submit(s,'a',{...idea,shift:1},t));
  assert.throws(()=>submit(s,'b',{...idea,shift:200},t));
  submit(s,'b',{...idea,asset:'BTC'},t);
  submit(s,'b',{type:'vote',round:t,id:'SOL_3'},t);
  assert.equal(view(s,'c',t).proposals[0].votes,2);
  settle(s,sample,t+DAY);
  assert.equal(openRound(s,t+DAY,sample,'Test').events[3].level,154500000);
});
test('practice round, persistence, league, reset and next day',()=>{
  let v;
  const mem={getItem:()=>v,setItem:(k,x)=>v=x};
  const app=sandbox(mem,'guest');
  const d=app();
  app({type:'pick',round:d.round.start,id:'ETH',side:'yes'});
  assert.equal(app({type:'finish'}).round.done,true);
  assert.equal(sandbox(mem)().history.length,1);
  assert.equal(app({type:'next'}).round.events.length,4);
  assert.equal(app({type:'reset'}).history.length,0);
});
test('price update ids, confidence and freshness',()=>{
  const ids={SOL:6,BTC:1,ETH:2};
  const rows=[1,2,6].map(i=>({price_feed_id:i,channel_name:'real_time',feed_update_timestamp:t*1000,price:i*100000000,confidence:1,exponent:-8}));
  assert.equal(parsePrices(rows,ids,t*1000).SOL,6000000);
  assert.throws(()=>parsePrices(rows,ids,t*1000+1));
  assert.throws(()=>parsePrices(rows.slice(1),ids,t*1000));
  rows[0].confidence=5000000;
  assert.throws(()=>parsePrices(rows,ids,t*1000));
});
function base58(buf) {
  const a='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  let n=BigInt('0x'+buf.toString('hex')), s='';
  while(n){s=a[Number(n%58n)]+s;n/=58n}
  return '1'.repeat(buf.findIndex(x=>x!==0))+s;
}
test('Pump SOL instruction, eligible account, mint, amount and receipt uniqueness',()=>{
  const cfg={mint:'test-mint',treasury:'receiver'};
  const accounts=Array(13).fill('other');
  accounts[1]=cfg.mint;accounts[9]='So11111111111111111111111111111111111111112';accounts[12]=cfg.treasury;
  const prefix=createHash('sha256').update('global:distribute_creator_fees_v2').digest().subarray(0,8);
  const ix={accounts,programId:'6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P',data:base58(Buffer.concat([prefix,Buffer.of(0)]))};
  const tx={meta:{err:null,preBalances:[3000,100],postBalances:[2000,1100]},blockTime:t/1000,
    transaction:{signatures:['sig'],message:{accountKeys:[{pubkey:'payer'},{pubkey:cfg.treasury,writable:true,signer:false}],instructions:[ix]}}};
  const receipt=verifyReceipt(tx,'sig',cfg);
  assert.equal(receipt.amount,'1000');
  const s=make('0');credit(s,receipt);
  assert.equal(latest(s).pool,'800');
  assert.throws(()=>credit(s,receipt));
  assert.throws(()=>verifyReceipt(tx,'sig',{...cfg,mint:'wrong'}));
  tx.transaction.message.instructions.push(ix);
  assert.throws(()=>verifyReceipt(tx,'sig',cfg));
});
test('transaction rollback, missing feed pauses settlement, repeat tick does not pay twice',async()=>{
  const db=await store(null,':memory:');
  try {
    let now=t,broken=false;
    const tick=scheduler(db,{now:()=>now,readPrice:async()=>{if(broken)throw Error('Offline');return {prices:sample}}});
    await tick();
    await assert.rejects(db.tx(s=>{s.names.a='err';throw Error('rollback')}));
    assert.equal(await db.tx(s=>s.names.a),undefined);
    now+=DAY;broken=true;
    await assert.rejects(tick());
    assert.equal(await db.tx(s=>latest(s).done),false);
    broken=false;await tick();await tick();
    assert.equal(await db.tx(s=>s.rounds.length),2);
    assert.equal(await db.tx(s=>latest(s).carry),'8000000000');
  }finally{db.close()}
});
test('unsigned plan separates guest balances, rejects duplicates and tampering',()=>{
  const s=make();
  pick(s,'a','SOL');pick(s,'b','BTC');
  const r=settle(s,sample,t+DAY);
  const winner='So11111111111111111111111111111111111111112';
  r.walletSnapshot={a:winner};
  const p=plan(r,s.names);
  assert.deepEqual(p.pay,[{winner,lamports:'4000000000'}]);
  assert.equal(p.pending[0].lamports,'4000000000');
  assert.equal(p.register.cap,'8000000000');
  r.walletSnapshot.b=winner;
  assert.throws(()=>plan(r,s.names));
  delete r.walletSnapshot.b;
  r.results.a.award='999';
  assert.throws(()=>plan(r,s.names));
});
test('HTTP guest play, session isolation, signature proof, nonce replay, audit, privacy and static routes',async()=>{
  const db=await store(null,':memory:');
  let now=t+60000;
  const tick=scheduler(db,{now:()=>now});
  await tick();
  const server=createService(db,()=>root,()=>now);
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const root='http://127.0.0.1:'+server.address().port;
  const agent=()=>{
    let cookie='';
    return async (body,url='/api/rewards/state',origin=root)=>{
      const res=await fetch(root+url,{method:body?'POST':'GET',headers:{cookie,origin,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
      cookie=res.headers.get('set-cookie')?.split(';')[0]||cookie;
      return {code:res.status,json:await res.json()};
    };
  };
  try {
    const a=agent(),b=agent();
    assert.match(await (await fetch(root+'/')).text(),/rewards-entry/);
    assert.match(await (await fetch(root+'/rewards/')).text(),/data-service="server"/);
    assert.equal((await fetch(root+'/oracle.sqlite')).status,404);
    assert.equal((await fetch(root+'/service/server.mjs')).status,404);
    const d=await a();assert.equal(d.code,200);
    const req={type:'pick',round:t,id:'SOL',side:'yes'};
    assert.equal((await a(req,undefined,'https://elsewhere.test')).code,403);
    assert.equal((await a(req)).code,200);
    assert.equal((await a(req)).code,400);
    assert.equal((await b()).json.mine.SOL,undefined);
    assert.deepEqual((await b(null,'/api/rewards/audit')).json.rounds[0].outcomes,[]);
    const pair=generateKeyPairSync('ed25519');
    const address=base58(pair.publicKey.export({type:'spki',format:'der'}).subarray(-32));
    const challenge=(await a({type:'challenge',address})).json;
    const signature=sign(null,Buffer.from(challenge.message),pair.privateKey).toString('base64');
    const proof={type:'verify',address,signature};
    assert.equal((await a({...proof,signature:Buffer.alloc(64).toString('base64')})).code,400);
    assert.equal((await a(proof)).json.address,address);
    assert.equal((await a(proof)).code,400);
    assert.equal((await b(proof)).code,400);
    now=t+DAY;await tick();
    const out=(await b(null,'/api/rewards/audit')).json;
    assert.equal(out.rounds[0].outcomes.length,1);
    assert.equal(JSON.stringify(out).includes(address),false);
    assert.equal((await a()).json.history[0].mine.played,1);
  } finally {server.close();await db.close()}
});
