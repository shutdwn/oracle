import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHandler} from '../supabase/functions/oracle-league/handler.mjs';
import {createStudio,catalog,starter,changeDesign,available,roomPreview} from '../arena/room.mjs';
import {sprite} from '../arena/sprites.mjs';
const starting={id:7,alias:'Tester',wins:0,points:0,played:0,best:0};
const player={...starting,wins:3,played:4,points:150,best:3};

test('starter layout, unlock thresholds and pixel art agree',async()=>{
 for(const row of Object.values(catalog).flat()){
   const [key,,metric,threshold]=row;
   assert.ok(sprite(key));assert.doesNotMatch(sprite(key),/undefined|NaN/);
   if(metric){
     assert.equal(available(row,{[metric]:threshold-1}),false);
     assert.equal(available(row,{[metric]:threshold}),true);
   }
 }
 const scene=await readFile(new URL('../arena/observatory.jpg',import.meta.url));
 assert.deepEqual([...scene.subarray(0,3)],[255,216,255]);
 const studio=createStudio();
 assert.match(studio.display({},starting),/7 \/ 18/);
 assert.equal(studio.payload().value,starter);
 assert.equal(changeDesign(starter,'pet',0,'fox',player),starter);
 assert.equal(changeDesign(starter,'cloak',0,'ocean',starting),starter);
 assert.equal(changeDesign(starter,'shelf',0,'cup',starting),starter);
 assert.equal(changeDesign(starter,'shelf',0,'fern',starting),'violet.wisp.right.fern.none.orb');
 assert.equal(changeDesign(starter,'shelf',2,'none',starting),'violet.wisp.right.orb.none.none');
});
test('decorate, preserve unsaved preview during a refresh and restore saved public layout',()=>{
 const studio=createStudio();
 studio.display({},player);
 for(const v of ['wear:dawn','edit:pet','wear:cat','side:left','edit:1','wear:cup'])studio.edit(v,player);
 const design='dawn.cat.left.orb.cup.fern';
 assert.match(studio.display({},player),/Preview only/);
 assert.deepEqual(studio.payload(),{type:'social',op:'decorate',rev:0,value:design});
 studio.saved();
 const room={id:7,alias:'Tester',design,rev:1};
 const view=studio.display({studio:room},player);
 assert.match(view,/Sakura cloak, Night cat/);assert.match(view,/Center shelf · First trophy/);
 const restored=createStudio();restored.display({studio:room},player);
 assert.deepEqual(restored.payload(),{type:'social',op:'decorate',rev:1,value:design});
 restored.edit('wear:violet',player);
 const next={...room,design:starter,rev:2};
 assert.match(restored.display({studio:next},player),/Changed on another device/);
 restored.edit('undo:',player,next);
 assert.equal(restored.payload().value,starter);assert.equal(restored.payload().rev,2);
});
test('visitors only see the requested room, never controls or markup from the name',()=>{
 const studio=createStudio(),visit={id:8,alias:'<fake>',rev:3,design:'dawn.cat.left.lamp.cup.fern'};
 const html=studio.display({visit},starting,8);
 assert.match(html,/&lt;fake&gt;/);assert.match(html,/Night cat/);assert.match(html,/First trophy/);
 assert.doesNotMatch(html,/Save room|data-val="edit|data-val="wear|<fake>/);
 assert.doesNotMatch(studio.display({visit},player,9),/Night cat|Save room/);
 assert.match(roomPreview(visit,false),/#room\/8/);
});
test('room edit API limits designs and never accepts a target owner',async()=>{
 let sent;
 const serve=createHandler(async body=>{sent=JSON.parse(body).action;return Response.json({ok:true})});
 const call=fields=>serve(new Request('https://example.org/',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:'d'.repeat(64),action:{type:'social',op:'decorate',version:2,season:'zero',value:starter,rev:0,...fields}})}));
 for(const bad of [{rev:-1},{rev:'0'},{value:'<svg>'},{value:'cat'},{value:[]}])assert.equal((await call(bad)).status,400);
 assert.equal((await call({id:'7',who:7,focus:7,alias:'foo',wins:22})).status,200);
 assert.equal(sent.rev,0);assert.equal(sent.value,starter);
 for(const k of ['who','id','wins'])assert.equal(sent[k],undefined);
});
