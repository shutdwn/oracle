import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {createHash} from 'node:crypto';
import {bundle} from '../scripts/offline.mjs';
import {createHandler} from '../supabase/functions/oracle-league/handler.mjs';

const origin='https://shutdwn.github.io';
const post=(body,site=origin)=>new Request('https://example.test/league',{
  method:'POST',headers:{origin:site,'content-type':'application/json'},body:JSON.stringify(body)
});
const key='a'.repeat(64);
test('guest API checks origin, key, body size, operation and passes only trusted fields',async()=>{
  const calls=[];
  const serve=createHandler(async body=>{calls.push(JSON.parse(body));return Response.json({points:12})});
  const req={key,visitor_hash:'fake',action:{type:'pick',id:'SOL',side:'yes',round:10,points:9000,visitor_hash:'fake'}};
  const options=await serve(new Request('https://example.test/league',{method:'OPTIONS',headers:{origin}}));
  assert.equal(options.status,204);
  assert.equal(options.headers.get('access-control-allow-origin'),origin);
  assert.equal((await serve(post(req,'https://example.test'))).status,403);
  assert.equal((await serve(post({...req,key:'bad'}))).status,401);
  assert.equal((await serve(post({...req,action:{type:'finish'}}))).status,400);
  assert.equal((await serve(post({...req,long:'x'.repeat(1200)}))).status,401);
  assert.equal(calls.length,0);
  const res=await serve(post(req));
  assert.equal(res.status,200);
  assert.equal(res.headers.get('cache-control'),'no-store');
  assert.match(calls[0].action.network,/^[0-9a-f]{64}$/);
  delete calls[0].action.network;
  assert.deepEqual(calls,[{visitor_hash:createHash('sha256').update(key).digest('hex'),action:{type:'pick',id:'SOL',side:'yes',round:10}}]);
});

test('guest errors are bounded and private database diagnostics stay on the server',async()=>{
  let message='secret diagnostic';
  const serve=createHandler(async()=>Response.json({code:'P0001',message},{status:400}));
  const req={key,action:{type:'pick'}};
  assert.doesNotMatch(await (await serve(post(req))).text(),/diagnostic/);
  message='Already sealed';
  assert.equal((await (await serve(post(req))).json()).error,message);
  for(let i=2;i<45;i++)await serve(post(req));
  assert.equal((await serve(post(req))).status,429);
});

test('shared UI keeps its profile on reload and restores it on a different device, independently of practice',async()=>{
  const html=await bundle();
  const profiles=new Map();
  const fetch=async(_,options)=>{
    const {key,action}=JSON.parse(options.body);
    const user=profiles.get(key)||{mine:{},registered:false,alias:'guest',points:0};
    if(action.type==='restore'&&!user.registered)return Response.json({error:'Profile not found'},{status:409});
    if(action.type==='pick'){
      assert.equal(action.round,1000);
      user.mine[action.id]={side:action.side};user.registered=true;profiles.set(key,user);
    }
    return Response.json({...user,now:1100,round:{start:1000,lock:99000,end:100000,source:'Coinbase',
      events:[{asset:'SOL',id:'SOL',level:50000000}],pool:'8000000000',carry:'0'},
      monday:0,league:[],allTime:[{position:5,alias:'pilot',played:3,hits:2,points:200}],
      balance:'0',participants:profiles.size,history:[],proposals:[]});
  };
  async function browser(store){
    const ids=new Map([...html.matchAll(/ id="(\w+)"/g)].map(m=>[m[1],{id:m[1],scrollIntoView(){}}]));
    const el=id=>ids.get(id);
    el('modal').showModal=()=>el('modal').open=true;
    el('modal').close=()=>el('modal').open=false;
    ids.set('savedCode',{});
    const localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
    let click;
    const document={getElementById:el,documentElement:{dataset:{service:'league',league:'https://example.test'}},
      addEventListener:(_,fn)=>click=fn};
    const noop=()=>{};
    runInNewContext(html.split('<script>')[1].split('</script>')[0],{
      document,localStorage,fetch,crypto,AbortController,URLSearchParams,location:{search:''},setTimeout:noop,clearTimeout:noop,setInterval:noop
    });
    await new Promise(r=>setImmediate(r));
    const take=(act,value)=>click({target:{closest:()=>({dataset:{act,value}})}});
    return {el,take,page:()=>el('content').innerHTML};
  }
  const first=new Map(),second=new Map(),slot='oracle.league.device.v1';
  const a=await browser(first);
  assert.match(a.el('mode').textContent,/Shared league/);
  assert.match(a.page(),/23:55/);
  assert.equal(profiles.size,0);
  await a.take('pick','SOL:yes');await a.take('seal','SOL:yes');
  assert.match((await browser(first)).page(),/Sealed · Yes/);
  await a.take('tab','League');await a.take('period');
  assert.match(a.page(),/5\. pilot/);
  const b=await browser(second);
  assert.doesNotMatch(b.page(),/Sealed · Yes/);
  const old=second.get(slot);
  b.el('savedCode').value='0'.repeat(64);await b.take('restore');
  assert.equal(second.get(slot),old);
  b.el('savedCode').value=first.get(slot);await b.take('restore');
  assert.match(b.page(),/Sealed · Yes/);
  await b.take('switch');await b.take('clear');await b.take('switch');
  assert.match(b.page(),/Sealed · Yes/);
  assert.equal(second.get(slot),first.get(slot));
});
