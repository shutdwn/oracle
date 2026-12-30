import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../supabase/functions/oracle-league/handler.mjs';
import {challengePage,division,leagueInfo,section,pickJournal,wrappedPage,beatPage,gallery,chapter} from '../arena/orbits.mjs';
import {postcard} from '../arena/postcard.mjs';
import {timeOfDay} from '../arena/companion.mjs';
const today={day:'2026-12-30',plays:[],reset:10000};
const first={slot:1,asset:'ETH',chart:Array(17).fill(59400000),until:10100};
const done={...first,finish:61400000,time:1000,choice:'up',correct:'up',stats:[2,3]};
test('challenge uses a fresh start, withholds the future, then draws the final segment and score',()=>{
 assert.match(challengePage(today),/Start challenge/);
 const play=challengePage({...today,plays:[first]});
 assert.match(play,/data-timer="10100"/);
 assert.equal(play.match(/data-do="answerChart"/g).length,2);
 assert.doesNotMatch(play,/NaN|undefined|lastMove|Next chart/);
 const hit=challengePage({...today,plays:[done]});
 assert.match(hit,/lastMove/);assert.match(hit,/2 of 3 answers/);
 assert.doesNotMatch(hit,/answerChart/);
 const challenge={...today,plays:Array.from({length:5},(_,i)=>({...done,slot:i+1,choice:i?'up':null}))};
 assert.match(challengePage(challenge),/4 \/ 5 · Daily complete/);
 assert.match(postcard('challenge',{challenge},{alias:'player'},'').message,/4\/5/);
});
test('personal history respects page bounds, pending picks, voids and escaped labels',()=>{
 const r=section('picks','#picks/wins/3');
 assert.equal(r.page,3);assert.equal(r.filter,'wins');
 assert.equal(section('picks','#picks/constructor/-8').filter,'active');
 const x={rows:[{series:'<team>',question:'<script>',result:null,side:'yes',lock:99,end:100,time:2,ref:'event:1:abc',category:'world',mode:'event'}],
  analytics:[{hits:2,total:3,active:1,xp:100,category:'world'}],page:0,total:30,links:[],filter:'active'};
 const active=pickJournal(x,'active',5);
 assert.match(active,/Beat My Prediction/);assert.doesNotMatch(active,/<team>|<script>/);assert.match(active,/#picks\/active\/1/);
 assert.doesNotMatch(pickJournal(x,'active',101),/Beat My Prediction/);
 const stats=pickJournal({...x,filter:'analytics'},'analytics',1);
 assert.match(stats,/67%/);assert.match(stats,/2 \/ 3 correct/);
});
test('invites hide choices until settlement and require a participant to compare',()=>{
 const f={host:'Ace',series:'SOL',mode:'flash',target:50000000,end:1000,lock:800,token:'x'};
 assert.match(beatPage(f,'x',0),/beatChoose/);
 assert.doesNotMatch(beatPage({...f,mine:true},'x',0),/beatChoose/);
 assert.match(beatPage(f,'x',900),/expired/);
 const closed={...f,guest:'Bee',first:'yes',second:'no',done:true,answer:'no'};
 assert.doesNotMatch(beatPage(closed,'x',1001),/Share comparison/);
 assert.match(beatPage({...closed,joined:true},'x',1001),/@Bee wins/);
});
test('weekly frames, recap, day lighting, and saved room gallery',()=>{
 assert.deepEqual([0,4,5,10,17,25,49].map(division),['Bronze','Bronze','Silver','Gold','Diamond','Oracle','Oracle']);
 assert.match(leagueInfo({previous:20,current:6,reset:10,peak:20}),/Diamond League/);
 assert.match(leagueInfo({previous:20,current:6,reset:10,peak:20}),/Silver<\/b> next Monday/);
 assert.deepEqual([5,8,12,19,23].map(n=>timeOfDay({getHours:()=>n})),['night','dawn','day','dusk','night']);
 const a={gallery:{hearts:2,random:3,top:[{id:7,alias:'<room>',hearts:2}]},visit:{rev:1,id:7}};
 assert.match(gallery(a,{id:8},7),/roomHeart/);
 assert.doesNotMatch(gallery(a,{id:7},7),/roomHeart|<room>/);
 const w={prior:true,total:7,won:4,streak:2,start:1,end:1000,place:1,entrants:4,xp:80};
 assert.match(wrappedPage(w,{alias:'abc'},'last'),/57%/);
 assert.match(postcard('wrapped',{wrapped:w},{id:8,alias:'abc'},'app').message,/4\/7/);
 for(const k of ['world','sports','trending'])assert.match(chapter(k),/class="chapter/);
});
test('edge accepts only a valid challenge envelope and drops claimed scores and identities',async()=>{
 let received;
 const handle=createHandler(async raw=>{received=JSON.parse(raw).action;return Response.json({})});
 const send=fields=>handle(new Request('https://example.com',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({key:'a'.repeat(64),action:{type:'social',version:2,season:'zero',panel:'challenge',op:'answerChart',id:today.day,value:'1',side:'up',...fields}})}));
 for(const bad of [{value:'6'},{value:2},{side:'yes'},{panel:'admin'},{id:'now'},{op:'respondBeat',side:'yes'},{op:'makeBeat'},{op:'roomHeart'}])assert.equal((await send(bad)).status,400);
 assert.equal((await send({score:7,finish:1,who:3,player:4,points:100})).status,200);
 for(const k of ['points','score','finish','player','who'])assert.equal(received[k],undefined);
 assert.equal((await send({op:'makeBeat',panel:'picks',id:'flash:1798606080000:BTC'})).status,200);
});
