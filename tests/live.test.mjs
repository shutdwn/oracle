import test from 'node:test';
import assert from 'node:assert/strict';
import {evolution,shopPage,boxInfo,checkout,unowned,storeAction} from '../arena/collect.mjs';
import {payee} from '../arena/payment.mjs';
import {quote} from '../arena/ticker.mjs';
import {deck,gesture,swipePage,record,pinRound,verdict,liveView} from '../arena/live.mjs';

const market={asset:'SOL',id:'SOL',level:1000000};
const flash={start:10,lock:300000,end:420000,xp:10,votes:{},events:[market]};
const me={points:400,verified:true};
const shop={payee,cluster:'mainnet-beta',enabled:true,items:[2,3]};
test('Orbi has a reachable level 50 independent from the season pass',()=>{
 assert.deepEqual([0,400,900,1900,4900,9999].map(x=>evolution(x).level),[1,5,10,20,50,50]);
 assert.equal(evolution(899).name,'Mystic Orbi');
 assert.equal(evolution(4900).name,'Legendary Orbi');
});
test('cosmetic sets never offer duplicates, preview mode blocks checkout and consent is mandatory',async()=>{
 assert.deepEqual(unowned(1,shop.items),[1]);
 assert.match(boxInfo(1,shop,me),/100%/);
 assert.match(boxInfo(2,shop,me),/1 in 3/);
 assert.match(boxInfo(1,{...shop,items:[2]},me),/50%/);
 assert.match(shopPage(shop,me),/0.1 SOL/);
 for(const delta of [{enabled:false},{pending:{}},{items:[1,2,3]},{payee:'other'},{cluster:'devnet'}])
   assert.throws(()=>checkout(1,{...shop,...delta}));
 assert.ok(checkout(1,shop).includes(payee));
 globalThis.document={getElementById:()=>({checked:false})};globalThis.location={hash:'#boxes'};
 try{await assert.rejects(()=>storeAction('buyBox','1:Phantom',{shop,me}),/confirm/)}
 finally{delete globalThis.document;delete globalThis.location}
});
test('live viewers only see the split after lock and exact official close for the chosen round',()=>{
 const pin=pinRound({flash},'flash','SOL',30000);
 const row={end:flash.end,close:{SOL:1000000},split:{SOL:{yes:1,total:3}}};
 const a={finals:{[pin.key]:row}};
 assert.doesNotMatch(liveView(pin,a,me,flash.lock-1),/33%/);
 assert.match(liveView(pin,a,me,flash.lock),/33%/);
 assert.match(liveView(pin,a,me,flash.end-59000),/Final minute/);
 assert.equal(verdict(pin,a.finals,flash.end-1),null);
 assert.equal(verdict(pin,{[pin.key]:{...row,end:11}},flash.end+1),null);
 assert.equal(verdict(pin,{},flash.end+1),null);
 assert.equal(verdict(pin,a.finals,flash.end).won,null);
 pin.side='no';assert.equal(verdict(pin,a.finals,flash.end).won,true);
 pin.side='yes';assert.equal(verdict(pin,a.finals,flash.end).won,false);
 assert.match(liveView(pin,a,me,flash.end),/Missed this round/);
 assert.match(liveView(pin,{finals:{}},me,flash.end+100),/Missed this round/);
 const prices={series:[[100000,1000000],[414000,1100000],[430000,7000000]]};
 const chart=quote('SOL',prices,1000000,{side:'yes'},440000,true,flash.end,1000000);
 assert.match(chart,/Official/);assert.doesNotMatch(chart,/\$7\.00|ahead|behind/);
 assert.match(record({played:3,wins:1,best:67}),/Unlocked/);
});
test('swipe supports three deliberate directions, excludes locked or sealed cards, escapes text',()=>{
 assert.deepEqual([[80,5],[-80,5],[4,-90],[55,3],[90,87],[0,120]].map(p=>gesture(...p)),['yes','no','skip','','','']);
 const event={id:'t',question:'<sample>',series:'Match',rule:'Rules',lock:1000,xp:10};
 const list=deck({flash},[event,{...event,side:'yes'},{...event,outcome:'void'}],50);
 assert.equal(list.length,2);
 assert.match(swipePage(list,new Set([list[0].key])).html,/&lt;sample&gt;/);
 assert.match(swipePage(list,new Set(list.map(x=>x.key))).html,/All cards skipped/);
 assert.equal(deck({flash},[event],flash.lock).length,0);
 assert.equal(deck({flash:{...flash,votes:{SOL:{side:'no'}}}},[],50).length,0);
});
