import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {bundle} from '../scripts/offline.mjs';

test('offline build runs the full practice flow with a minimal DOM and no network', async()=>{
  const html=await bundle();
  assert.match(html,/data-service="practice"/);
  assert.doesNotMatch(html,/supabase\.co|data-league=/);
  const ids=new Map([...html.matchAll(/ id="(\w+)"/g)].map(m=>[m[1],{id:m[1]}]));
  const modal=ids.get('modal');
  modal.showModal=()=>modal.open=true;
  modal.close=()=>modal.open=false;
  const store=new Map();
  const localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
  let click;
  const document={getElementById:id=>ids.get(id),documentElement:{dataset:{service:'practice'}},
    addEventListener:(name,fn)=>click=fn};
  const noop=()=>{};
  runInNewContext(html.split('<script>')[1].split('</script>')[0],{
    document,localStorage,setTimeout:noop,clearTimeout:noop,setInterval:noop
  });
  const take=async(act,value)=>click({target:{closest:()=>({dataset:{act,value}})}});
  const page=()=>ids.get('content').innerHTML;
  await new Promise(r=>setImmediate(r));
  assert.match(page(),/SOL close above/);
  await take('pick','SOL:yes');
  assert.equal(modal.open,true);
  await take('seal','SOL:yes');
  assert.match(page(),/Sealed · Yes/);
  await take('finish');
  assert.match(page(),/Round results/);
  await take('tab','League');assert.match(page(),/Weekly league/);
  await take('tab','Treasury');assert.match(page(),/8.00 SOL/);
  await take('tab','Rewards');assert.match(page(),/Simulated total/);
  const t=JSON.parse(store.get('oracle.practice.v1')).rounds[0].start;
  await take('audit',String(t));
  assert.match(ids.get('detail').innerHTML,/Simulated awards/);
  await take('tab','Today');
  await take('next');
  assert.match(page(),/Community target/);
  await take('tab','Community');assert.match(page(),/Submit &amp; vote|Submit & vote/);
});
