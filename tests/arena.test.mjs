import {test} from 'node:test';
import assert from 'node:assert/strict';
import {walletMessage,solAddress,createHandler} from '../supabase/functions/oracle-league/handler.mjs';
test('wallet linking requires a signature over the exact address, site and single-use challenge',async()=>{
 const pair=await crypto.subtle.generateKey({name:'Ed25519'},true,['sign','verify']);
 const bytes=new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey));
 const address=solAddress(bytes),nonce=crypto.randomUUID();
 const message=new TextEncoder().encode(walletMessage(address,nonce));
 const signature=Buffer.from(await crypto.subtle.sign('Ed25519',pair.privateKey,message)).toString('base64');
 const action={type:'verify',nonce,publicKey:Buffer.from(bytes).toString('base64'),signature,address:'wrong'};
 let forwarded;
 const serve=createHandler(async b=>{forwarded=JSON.parse(b).action;return Response.json({ok:true})});
 const push=overrides=>serve(new Request('https://example.org/',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({key:'c'.repeat(64),action:{...action,...overrides}})}));
 assert.equal((await push({nonce:crypto.randomUUID()})).status,401);
 assert.equal((await push({signature:''})).status,401);
 assert.equal((await push({})).status,200);
 assert.equal(forwarded.address,address);
 assert.equal(forwarded.nonce,nonce);
 assert.ok(!forwarded.signature);
});
import {stats,badges,coins,rank,rounds,clock} from '../arena/model.mjs';
test('rank boundaries, founder status, pooled lamports and countdown',()=>{
 assert.equal(rank(499).name,'Rookie');
 assert.equal(rank(500).name,'Observer');
 assert.equal(rank(1500).pct,0);
 assert.equal(rank(50000).name,'Oracle');
 assert.equal(rank(50000).pct,100);
 assert.equal(badges({...stats,member:100})[1][2],true);
 assert.equal(badges({...stats,member:101})[1][2],false);
 assert.equal(coins('8000000001'),'8.000000001');
 assert.equal(clock(86402000),'1d 00:00:02');
});

test('arena renders all modes, seals exactly one forecast and shows the private vote split, weekly ranks, pool, community and profile',async t=>{
 const events={},nodes={},dataStore=new Map();
 const noop=()=>{};
 const dom=id=>nodes[id]??={id,addEventListener:noop,focus:noop,scrollIntoView:noop,replaceChildren:noop,showModal(){this.open=true},close(){this.open=false},querySelector:()=>null};
 const globals={window:{addEventListener:(k,f)=>events[k]=f,scrollTo:noop},
  location:{hash:'#play'},localStorage:{getItem:k=>dataStore.get(k),setItem:(k,v)=>dataStore.set(k,v)},
  document:{getElementById:dom,querySelectorAll:()=>[],addEventListener:(k,f)=>events[k]=f,documentElement:{dataset:{league:'https://example.org'}}},
  setInterval:noop,setTimeout:noop,clearTimeout:noop};
 const start=Date.now(),lock=start+300000,end=start+900000;
 const match={start,lock,end,prices:{SOL:60000000,BTC:50000000000,ETH:2000000000},votes:{}};
 const payload={now:start,alias:'Pilot',round:{start,lock,end,carry:'0',pool:'8000000000',dev:'1500000000',reserve:'500000000',gross:'10000000000',events:[{id:'SOL',asset:'SOL',level:60000000}]},
  arena:{rp:{mine:10,total:40},signals:[{asset:'SOL',n:8,hits:5,up:6,mine:4,wins:3}],me:null,account:null,board:[],online:1,people:0,distributed:'0',totalXP:0,feed:[],calls:[],daily:{},matches:{flash:{...match,xp:10},hourly:{...match,xp:25},weekly:{...match,xp:500}}},
  proposals:[],history:[],balance:'0'};
 const actions=[];
 globals.fetch=async(_,options)=>{
  const {action,key}=JSON.parse(options.body);
  assert.equal(key,dataStore.get('oracle.league.device.v1'));
  actions.push(action);
  if(action.panel==='challenge'){
   let game=payload.arena.challenge??={day:'2026-12-30',reset:end,plays:[]};
   if(action.op==='beginChart')game.plays.push({slot:Number(action.value),asset:'SOL',until:start+10000,chart:Array(17).fill(100)});
   if(action.op==='answerChart')Object.assign(game.plays.at(-1),{choice:action.side,correct:'up',stats:[1,1],time:start,finish:110});
  }
  if(action.panel==='picks')payload.arena.journal={filter:action.filter,analytics:[],links:[],total:0,page:0,rows:[]};
  if(action.panel==='wrapped')payload.arena.wrapped={start,end,won:3,total:5,xp:40,streak:2,place:1,entrants:2,prior:action.filter==='last'};
  if(action.type==='social'&&action.op==='decorate'){
   payload.arena.studio={id:1,alias:'Pilot',rev:action.rev+1,design:action.value};
  }
  if(action.type==='pick'){
   if(action.mode==='event'){
     const item=payload.arena.fixtures.find(e=>e.id===action.id);
     assert.equal(action.round,item.lock);
     Object.assign(item,{side:action.side,at:start,total:4,yes:3});
   }else payload.arena.matches.flash.votes.SOL={side:action.side,yes:2,total:3};
   payload.arena.me={...stats,alias:'Pilot',member:1,position:1,week_rank:1,active:true,id:1,entries:1};
   payload.arena.board=[payload.arena.me];
  }
  return Response.json(payload);
 };
 for(const [k,v] of Object.entries(globals)){
  const prev=globalThis[k];globalThis[k]=v;t.after(()=>globalThis[k]=prev);
 }
 await import('../arena/app.mjs');
 const flush=()=>new Promise(r=>setImmediate(r));
 const click=async(act,val='')=>{events.click({target:{closest:s=>s==='[data-do]'?{dataset:{do:act,val}}:null}});await flush()};
 const page=()=>dom('screen').innerHTML;
 const go=k=>{location.hash='#'+k;events.hashchange()};
 await flush();
 assert.match(page(),/Make a prediction/);
 assert.match(page(),/class="instrument"/);
 assert.match(page(),/Select market, SOL/);
 assert.match(page(),/aria-expanded="true" aria-controls="marketChart"/);
 await click('chart');
 await click('markets');
 assert.equal(dom('heading').textContent,'Select a market');
 assert.match(dom('detail').innerHTML,/Bitcoin/);
 assert.match(dom('detail').innerHTML,/15m target \$50,000.00/);
 await click('instrument','BTC');
 assert.equal(dom('modal').open,false);
 assert.match(page(),/aria-expanded="false" aria-controls="marketChart"/);
 await click('chart');
 assert.match(page(),/data-quote="BTC"/);
 assert.match(page(),/Will BTC finish/);
 assert.doesNotMatch(page(),/Will SOL finish/);
 await click('layout');
 assert.equal((page().match(/class="panel market"/g)||[]).length,3);
 assert.equal(dataStore.get('oracle.arenaView'),'grid');
 await click('layout');
 assert.match(page(),/aria-label="Hide price chart"/);
 assert.match(page(),/data-quote="BTC"/);
 await click('instrument','SOL');
 for(const [mode,xp] of [['weekly',500],['daily',100],['hourly',25],['flash',10]]){
  await click('mode',mode);assert.ok(page().includes('+'+xp+' XP'));
 }
 assert.doesNotMatch(page(),/67%/);
 await click('select','flash:'+start+':SOL:yes');assert.equal(dom('modal').open,true);
 await click('seal','flash:'+start+':SOL:yes');
 assert.equal(actions.filter(x=>x.type==='pick').length,1);
 assert.match(page(),/Yes 67%/);
 const fixture={id:'awards',category:'world',kind:'cinema',series:'Show',question:'Will this film win?',rule:'A shared win counts.',source:'https://example.org',publisher:'Host',xp:50,total:3,yes:null,side:null,lock,review:end};
 payload.arena.fixtures=[{...fixture,id:'old',lock:start-5000},fixture,{...fixture,id:'iem',category:'sports',kind:'esports',question:'Overtime?'},{...fixture,id:'nhl',category:'sports',kind:'nhl',question:'Team wins?'}];
 await click('retry');go('play/world');assert.match(page(),/Will this film win/);
 assert.doesNotMatch(page(),/Will SOL|Overtime|Yes \d+%/);
 // Search the same event list that the arena displays. No lookup should submit a pick.
 const before=actions.length,search=dom('queryOracle'),hooks={};
 search.addEventListener=(k,fn)=>hooks[k]=fn;
 const filter=value=>{search.value=value;hooks.input();return dom('searchResults').innerHTML};
 events.keydown({key:'/',target:{closest:()=>true},preventDefault:()=>assert.fail('Shortcut captured while editing')});
 assert.equal(dom('modal').open,false);
 events.keydown({key:'/',target:{},preventDefault:noop});
 assert.equal(dom('heading').textContent,'Search Oracle');
 assert.match(filter('  FiLm  win '),/data-do="eventInfo" data-val="awards"/);
 assert.doesNotMatch(filter('overtime'),/Will this film win/);
 assert.match(filter('overtime'),/data-val="iem"/);
 assert.match(filter('rewards'),/href="#pool"/);
 assert.match(filter('<unknown>'),/No matches/);
 assert.match(filter('btc'),/data-val="BTC"/);
 const ordered=filter('film');
 assert.ok(ordered.includes('Locked')&&ordered.indexOf('data-val="awards"')<ordered.indexOf('data-val="old"'));
 assert.equal(actions.length,before);
 await click('eventInfo','awards');assert.match(dom('detail').innerHTML,/shared win counts/);
 await click('chooseEvent','awards:yes');assert.match(dom('detail').innerHTML,/Seal Yes/);
 assert.equal(actions.filter(x=>x.mode==='event').length,0);
 await click('sealEvent','awards:yes:'+lock);
 assert.equal(actions.filter(x=>x.mode==='event').length,1);
 assert.match(page(),/Yes 75%/);
 go('play/sports');assert.match(page(),/Overtime/);assert.match(page(),/Team wins/);
 await click('eventFilter','esports');assert.doesNotMatch(page(),/Team wins/);
 await click('eventFilter','sport');assert.doesNotMatch(page(),/Overtime/);
 await click('layout');await click('search');await click('instrument','ETH');
 assert.equal(location.hash,'play');
 assert.equal(dataStore.get('oracle.arenaView'),'focus');
 go('play');assert.match(page(),/Will ETH finish/);
 assert.equal(actions.filter(x=>x.type==='pick').length,2);
 go('me');assert.match(page(),/Event predictions/);assert.match(page(),/Will this film win/);
 go('room');assert.match(page(),/My room/);
 await click('studio','wear:dawn');await click('studio','edit:pet');await click('studio','wear:slime');
 assert.match(page(),/Sakura cloak, Dewdrop/);
 await click('studio','save:');assert.equal(actions.at(-1).op,'decorate');
 go('me');assert.match(page(),/#room/);
 go('room');assert.match(page(),/Sakura cloak, Dewdrop/);assert.match(page(),/Saved ·/);
 go('ranks');await click('period','week');assert.match(page(),/@Pilot/);
 go('pool');assert.match(page(),/Estimated reward/);
 go('community');assert.match(page(),/Submit & vote/);
 go('me');assert.match(page(),/Early Predictor/);
 assert.match(page(),/First 100/);
 go('pool');assert.match(page(),/25.00%/);assert.match(page(),/2.00 SOL/);
 go('pass');assert.equal(page().match(/class="panel collect/g).length,30);
 assert.match(page(),/Complete all four/);
 go('invite');assert.match(page(),/#invite\/1/);
 go('duels');assert.match(page(),/Create private duel/);
 await click('duel');assert.match(dom('detail').innerHTML,/SOL \/ USD/);
 await click('close');
 go('insights');assert.match(page(),/Above 75%/);
 go('token');assert.match(page(),/Not issued/);
 await click('theme');assert.equal(dataStore.get('oracle.theme'),'dark');
 await click('theme');assert.equal(dataStore.get('oracle.theme'),'light');
 await click('alerts');assert.match(dom('detail').innerHTML,/Early Predictor/);
 await click('close');
 go('challenge');await flush();assert.match(page(),/Start challenge/);
 for(let i=1;i<=5;i++){
  await click('beginChart',String(i));assert.match(page(),/answerChart/);
  await click('answerChart',i+':up');assert.match(page(),/Correct!/);
 }
 assert.match(page(),/Perfect run/);
 go('picks');await flush();assert.match(page(),/No picks waiting for results/);
 go('picks/analytics');await flush();assert.match(page(),/All time/);
 go('wrapped/last');await flush();assert.match(page(),/60%/);
 go('live/flash/SOL');await flush();assert.match(page(),/Live Arena/);
 assert.match(page(),/Your pick · YES/);
 go('swipe');await flush();assert.match(page(),/Oracle Swipe/);
 const countBefore=actions.filter(x=>x.type==='pick').length;
 await click('swipe','skip');await click('swipe','yes');
 assert.equal(dom('heading').textContent,'Seal prediction?');
 await click('close');assert.equal(actions.filter(x=>x.type==='pick').length,countBefore);
 go('evolution');await flush();assert.match(page(),/Baby Orbi/);assert.match(page(),/Legendary/);
 go('boxes');await flush();assert.match(page(),/Mystery Boxes/);assert.match(page(),/1.5 SOL/);
 assert.ok(actions.every(x=>x.season==='zero'));
});

import {level,styleFor,questRows} from '../arena/progress.mjs';
import {quote,spark,curve} from '../arena/ticker.mjs';
import {duelsPage} from '../arena/duels.mjs';
test('quest progression respects the weekly entry window and pass cap',()=>{
 const t=Date.UTC(2026,11,26);
 assert.equal(questRows({tasks:{calls:5,best:3,voted:true,modes:3}},t).done,4);
 assert.equal(questRows({tasks:{calls:5,best:3,voted:true,modes:3}},t+2*86400000).done,3);
 assert.deepEqual([99,100,2999,3000,55000].map(level),[0,1,29,30,30]);
 assert.equal(styleFor(5).step,4);assert.equal(styleFor(30).step,4);
});
test('indicative price shows a tie on No, hides stale trends, and never makes up a price',()=>{
 const t=Date.now(),prices={series:[[t-60000,100],[t,100]]};
 assert.doesNotMatch(spark([100,100]),/NaN|Infinity/);
 assert.match(quote('SOL',prices,100,{side:'no'},t),/Currently ahead/);
 assert.match(quote('SOL',prices,100,{side:'yes'},t),/Currently behind/);
 assert.doesNotMatch(quote('SOL',prices,100,{side:'yes'},t+240000),/Currently/);
 assert.match(quote('ETH',null,100,null,t),/Waiting/);
});
test('large chart uses timed samples, stays finite on flat or sparse series and distinguishes the target',()=>{
 const t=Date.UTC(2026,1,7,12,0);
 const data=[[t,99000000],[t+60000,101000000],[t+300000,102000000]];
 const plot=curve(data,100000000);
 assert.match(plot,/12:01\|\$101\.00/);
 assert.match(plot,/stroke-dasharray="5 5"/);
 assert.doesNotMatch(curve(data,200000000),/stroke-dasharray="5 5"/);
 assert.doesNotMatch(curve([[t,200],[t,200]],200),/Infinity|NaN/);
 assert.match(curve(data.slice(0,1),100000000),/Waiting/);
 assert.match(quote('SOL',{series:data},100000000,null,t+300000,true),/\$102.00/);
 assert.match(quote('SOL',null,100000000,null,t,true),/Waiting/);
});
test('private duels reveal results after settlement only',()=>{
 const tools={title:()=>'',empty:()=>'',player:()=>'',btn:key=>key,pill:s=>s};
 const room={room:'r',start:Date.now()+500000,host:1,first:'alpha',second:'beta',mine:'yyy',theirs:'nnn'};
 const view=r=>duelsPage({duels:{list:[r],board:[]}},{id:2},Date.now(),'r',tools);
 assert.match(view(room),/joinRoom/);
 assert.doesNotMatch(view({...room,joined:true}),/Opponent ·/);
 const result=view({...room,joined:true,answer:'yyy',a:0,b:3});
 assert.match(result,/Victory/);assert.match(result,/Opponent ·/);
});

import {eventBoard,eventDialog,eventHistory,channelLinks} from '../arena/events.mjs';
test('events respect the lock, privacy, sources, scoring, and a void result',()=>{
 const btn=(act,name,val)=>'<button>'+name+'</button>';
 const e={id:'show',category:'world',kind:'cinema',series:'Awards',question:'<bad>',rule:'<i>rule</i>',publisher:'Awards',source:'javascript:fake()',lock:2000,review:3000,total:2,yes:null,xp:50};
 const show=(now,extra={},filter='all')=>eventBoard([{...e,...extra}],'world',filter,now,btn);
 assert.match(channelLinks('sports'),/#play\/sports" aria-current/);
 assert.match(show(1000),/choices/);assert.doesNotMatch(show(1000),/<bad>|Yes 0%/);
 assert.doesNotMatch(show(2000),/choices/);
 assert.match(show(2000),/Entries closed/);
 assert.doesNotMatch(eventDialog(e,1000,null,btn),/javascript:|<i>rule/);
 assert.match(show(3000,{outcome:'void',side:'yes'},'results'),/No score/);
 assert.match(show(3000,{outcome:'yes',side:'no'},'mine'),/Miss/);
 assert.match(eventHistory([{...e,side:'yes',outcome:'yes',at:1000}],btn),/\+50 XP/);
});
