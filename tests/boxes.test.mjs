import test from 'node:test';
import assert from 'node:assert/strict';
import {base58,keyBytes,unsigned,payee,amounts} from '../arena/payment.mjs';
import {createHandler,solAddress} from '../supabase/functions/oracle-league/handler.mjs';
import {validReceipt,boxRequest,prices,merchant,preflight} from '../supabase/functions/oracle-league/payments.mjs';
const generate=n=>solAddress(crypto.getRandomValues(new Uint8Array(n)));
const sample=tier=>({tier,order:crypto.randomUUID(),payee,payer:generate(32),reference:generate(32),blockhash:generate(32),lamports:amounts[tier-1],height:120});
const system='1'.repeat(32);
function payment(o,sig){
 const wire=unsigned(o,o.payer,o.tier);
 assert.deepEqual([...wire.slice(65,69)],[1,0,2,4]);
 assert.deepEqual([...wire.slice(-19,-12)],[1,3,3,0,1,2,12]);
 assert.equal(new DataView(wire.buffer).getBigUint64(wire.length-8,true),BigInt(o.lamports));
 const accountKeys=Array.from({length:4},(_,i)=>solAddress(wire.slice(69+32*i,101+32*i)));
 assert.deepEqual(accountKeys,[o.payer,payee,o.reference,system]);
 return {version:'legacy',transaction:{signatures:[sig],message:{accountKeys,header:{numRequiredSignatures:1},
  instructions:[{programIdIndex:3,accounts:[0,1,2],data:solAddress(wire.slice(-12))}]}},
  meta:{err:null,innerInstructions:[],preBalances:[2e9,50000],postBalances:[2e9-o.lamports-5000,50000+o.lamports]}};
}
test('all four mainnet prices, reference and recipient are independently checked',()=>{
 assert.deepEqual(amounts,[1e8,3e8,6e8,15e8]);assert.deepEqual(prices,amounts);
 assert.equal(merchant,payee);assert.equal(base58(keyBytes(payee)),payee);
 for(let tier=1;tier<=4;tier++){
  const o=sample(tier),sig=generate(64),tx=payment(o,sig);
  assert.ok(validReceipt(tx,o,sig,solAddress));
  for(const change of [
   x=>x.meta.err='fail',x=>x.meta.postBalances[1]++,x=>x.transaction.message.accountKeys[0]=generate(32),
   x=>x.transaction.message.accountKeys[1]=generate(32),x=>x.transaction.message.accountKeys[2]=generate(32),
   x=>x.transaction.signatures[0]=generate(64),x=>x.transaction.message.instructions.push({programIdIndex:3}),
   x=>x.transaction.message.instructions[0].data+='1',x=>x.meta.innerInstructions.push({})]){
    const other=structuredClone(tx);change(other);assert.equal(validReceipt(other,o,sig,solAddress),false);
  }
  assert.throws(()=>unsigned({...o,payee:generate(32)},o.payer,tier));
  assert.throws(()=>unsigned({...o,lamports:1},o.payer,tier));
  assert.throws(()=>unsigned(o,generate(32),tier));
 }
});
test('a finalized receipt can be recovered by reference after reload, without a second charge',async()=>{
 const o=sample(2),signature=generate(64),log=[];
 let state='pending';
 const rpc=async body=>{
  const a=JSON.parse(body).action;log.push(a.op);
  return Response.json(a.op==='settle'?{...o,item:5}:o);
 };
 const chain=async (method,args)=>{
   assert.equal(args.at(-1).commitment,'finalized');
   if(method==='getBlockHeight')return state==='expired'?500:121;
   if(method==='getSignaturesForAddress'){
     assert.equal(args[0],o.reference);
     return ['expired','pending'].includes(state)?[]:[{signature,err:null,confirmationStatus:'finalized'}];
   }
   if(method==='getTransaction')return state==='settled'?payment(o,signature):null;
   throw Error(method);
 };
 const input={chain,rpc,encode:solAddress,visitor_hash:'f'.repeat(64),action:{op:'check',order:o.order}};
 assert.equal((await boxRequest(input)).pending,true);
 state='indexed';assert.equal((await boxRequest(input)).pending,true);
 state='settled';assert.equal((await boxRequest(input)).item,5);
 state='expired';await boxRequest(input);
 assert.deepEqual(log,['check','check','check','settle','check','expire']);
});
test('clients cannot select a grant, change the recipient, substitute network or set a price',async()=>{
 const shouldFail=()=>assert.fail('unexpected RPC');
 const serve=createHandler(shouldFail,'unit',shouldFail,shouldFail);
 const o=sample(1);
 for(const attrs of [{op:'settle'},{op:'expire'},{op:'open',lamports:10},{op:'open',payee:generate(32)}]){
   const response=await serve(new Request('https://example.org/',{method:'POST',headers:{'content-type':'application/json'},
     body:JSON.stringify({key:'c'.repeat(64),action:{...o,version:2,type:'box',...attrs}})}));
   assert.equal(response.status,409);assert.match((await response.json()).error,/Invalid/);
 }
 await assert.rejects(()=>preflight(async()=>null),/check failed/);
});

import {storeAction} from '../arena/collect.mjs';
test('wallet cancellation never claims an item and cannot retry a transfer on its own',async()=>{
 const o=sample(2),calls=[];
 const shop={payee,cluster:'mainnet-beta',enabled:true,items:[]};
 globalThis.document={getElementById:()=>({value:'2',checked:true,isConnected:true})};
 globalThis.location={hash:'#boxes'};
 globalThis.window={phantom:{solana:{connect:async()=>({publicKey:o.payer}),request:async()=>{calls.push('wallet');throw {code:4001}}}}};
 try{
   await assert.rejects(()=>storeAction('buyBox','2:Phantom',{shop,request:async x=>{calls.push(x.op);assert.equal(x.lamports,300000000);return o},
    refresh:async()=>calls.push('refresh'),close:()=>calls.push('close')}),/Wallet dismissed/);
   assert.deepEqual(calls,['open','wallet','close','refresh']);
 }finally{delete globalThis.document;delete globalThis.location;delete globalThis.window}
});
