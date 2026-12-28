import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {score,trend,isLive,moderation,conversation,statsPanel,championships,communityBoard} from '../arena/social.mjs';
import {eventBoard,channelLinks} from '../arena/events.mjs';
import {createHandler} from '../supabase/functions/oracle-league/handler.mjs';

const btn=(act,title)=>'<button>'+title+'</button>';
const game={id:'hockey',series:'Playoffs',lock:100,category:'sports',kind:'nhl',total:7,question:'Team wins?',xp:50};
const games=[game,{...game,id:'two',total:9},{...game,id:'three',total:30,outcome:'void'}];

test('only actual entries drive Trending, live scores expire and saved events persist through a lock',()=>{
 assert.deepEqual(trend(games,20).map(e=>e.id),['two','hockey']);
 assert.equal(isLive(game,{},200),false);
 const h={live:{hockey:{at:125,text:'ABC 2 – 1 XYZ'}},watched:['hockey']};
 assert.ok(isLive(game,h,190));assert.equal(isLive(game,h,300126),false);
 assert.match(eventBoard(games,'trending','live',190,btn,h),/ABC 2/);
 assert.match(eventBoard(games,'trending','saved',190,btn,h),/aria-pressed="true" aria-label="Remove/);
 assert.doesNotMatch(eventBoard(games,'trending','live',190,btn,h),/data-do="chooseEvent"/);
 assert.match(channelLinks('trending'),/Trending/);
 assert.match(eventBoard([{...game,kind:'dota'}],'sports','esports',10,btn),/Daily Challenge/);
});
test('social cards show escaped text, correct privilege controls and private watchlists',()=>{
 const h={comments:{hockey:[{player:9,body:'<img src=x>',at:10,alias:'<b>',id:'x'}]}};
 const out=conversation(game,h,{id:7},btn);
 assert.doesNotMatch(out,/<img|Remove/);assert.match(out,/&lt;img/);
 assert.match(conversation(game,h,{id:9},btn),/Remove/);
 assert.doesNotMatch(moderation({hub:h,fixtures:games},btn,10),/New event/);
 assert.match(moderation({hub:{...h,admin:true},fixtures:games},btn,10),/New event/);
 assert.match(communityBoard({},btn),/Suggest event/);
 assert.match(championships({}, {},btn),/Create team/);
});
test('predictor scores use settled history and a neutral prior',()=>{
 assert.equal(score({played:0,wins:0}),null);
 assert.equal(score({played:1,wins:1}),60);
 assert.equal(score({played:10,wins:5}),50);
 assert.equal(score({played:1000,wins:1000}),100);
 const p={id:1,wins:4,played:5,best:3};
 assert.match(statsPanel(p,{person:1,trace:[[120,true],[150,false]]},true,btn),/1 correct/);
 assert.doesNotMatch(statsPanel(p,{person:2,trace:[[120,true]]},true,btn),/1 correct/);
});
test('social requests preserve body limits and discard supplied permissions',async()=>{
 let received;
 const serve=createHandler(async b=>{received=JSON.parse(b);return Response.json({ok:true})});
 const call=action=>serve(new Request('https://example.org/',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({key:'a'.repeat(64),action:{type:'social',season:'zero',version:2,...action}})}));
 assert.equal((await call({op:'grant'})).status,400);
 assert.equal((await call({op:'watch',id:'hockey',value:'yes',admin:true,who:5,permissions:'all'})).status,200);
 assert.equal(received.action.admin,undefined);assert.equal(received.action.who,undefined);
 assert.equal((await call({op:'comment',message:'x'.repeat(5000)})).status,401);
 assert.equal((await call({op:'suggest',spec:{sport:'world',category:'world',question:'Ж'.repeat(130),rule:'Я'.repeat(340),source:'https://example.org',lock:200,review:300}})).status,200);
});
test('PWA launch scope, icons and offline fallback are in the published tree',async()=>{
 const m=JSON.parse(await readFile(new URL('../oracle.webmanifest',import.meta.url)));
 assert.equal(m.scope,'./');assert.equal(m.display,'standalone');
 for(const i of m.icons){
   const data=await readFile(new URL('../'+i.src,import.meta.url));
   assert.equal(data.readUInt32BE(16)+'x'+data.readUInt32BE(20),i.sizes);
 }
 assert.match(await readFile(new URL('../oracle-sw.js',import.meta.url),'utf8'),/req.method!=='GET'/);
});
