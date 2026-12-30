import {boxRequest,ShopError} from './payments.mjs';
const origin='https://shutdwn.github.io';
const headers={
  'Access-Control-Allow-Origin':origin,
  'Access-Control-Allow-Methods':'POST, OPTIONS',
  'Access-Control-Allow-Headers':'content-type',
  'Access-Control-Max-Age':'3600',
  'Cache-Control':'no-store',
  'Content-Type':'application/json',
  'X-Content-Type-Options':'nosniff'
};
const actions=new Set(['state','restore','rename','pick','propose','vote','audit','avatar','ledger','challenge','verify','duel','join','style','social','box']);
const messages=new Set([
  'Invalid room','Item locked','Room changed. Reload before saving.',
  'Invalid choice','Not available','Please wait before commenting again','Use plain text without links or codes',
  'Make a prediction first','Already on a team this week','Use 3–24 letters or numbers','Team name taken or already a founder',
  'Team unavailable','Check question, HTTPS source and times','One event proposal per day','Check event, evidence and review time',
  'Profile not found','Use 3–18 letters, digits or underscores','Name unavailable',
  'You can change your name once per day','Round closed','Invalid choice','Already sealed',
  'Invalid proposal','Target already submitted or daily limit reached','Unknown proposal',
  'Waiting for market data','Wallet already linked','Link expired','Invalid avatar',
  'Pick all three directions','Finish a duel first','Invalid opponent','Duel unavailable','Pair already matched','Level locked',
  'Too many attempts. Try later.','Profile limit reached. Try later.'
]);
const fail=(status,error)=>Response.json({error},{status,headers});
async function fingerprint(key){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
  return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
}
async function readBody(req) {
  const reader=req.body.getReader();
  const buffer=new Uint8Array(4096);
  let size=0;
  while(true){
    const {value,done}=await reader.read();
    if(done)break;
    if(size+value.length>buffer.length){await reader.cancel();throw Error()}
    buffer.set(value,size);
    size+=value.length;
  }
  const payload=JSON.parse(new TextDecoder().decode(buffer.subarray(0,size)));
  // Preserve the small envelope for price calls and sessions. Text fields may use UTF-8.
  if(size>1024&&!(payload?.action?.type==='social'&&['suggest','publish','resolve','comment'].includes(payload.action.op)))throw Error();
  return payload;
}

// Guest credentials are random 32-byte bearer keys. Only their digest reaches Postgres.
// Burst protection is per worker, not a guarantee of one profile per human.
export function walletMessage(address,nonce){
  return 'Oracle Arena • shutdwn.github.io/oracle/\nLink this Solana wallet to my Oracle profile.\nNo payment or transaction.\nWallet: '+address+'\nNonce: '+nonce;
}
export function solAddress(bytes){
  const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  let n=0n,s='';
  for(const x of bytes)n=n*256n+BigInt(x);
  while(n){s=alphabet[Number(n%58n)]+s;n/=58n}
  for(const x of bytes){if(x)break;s='1'+s}
  return s;
}
async function verifyProof({publicKey,signature,nonce}){
  if(typeof publicKey!=='string'||typeof signature!=='string'||typeof nonce!=='string'||!/^[0-9a-f-]{36}$/.test(nonce))return;
  const unpack=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const bytes=unpack(publicKey),sig=unpack(signature);
  if(bytes.length!==32||sig.length!==64)return;
  const address=solAddress(bytes);
  const key=await crypto.subtle.importKey('raw',bytes,{name:'Ed25519'},false,['verify']);
  const message=new TextEncoder().encode(walletMessage(address,nonce));
  if(await crypto.subtle.verify({name:'Ed25519'},key,sig,message))return address;
}
export function createHandler(rpc,salt='test',storeRpc,chain) {
  const bursts=new Map();
  let until=0;
  return async req=>{
    if(req.headers.get('origin') && req.headers.get('origin')!==origin)return fail(403,'Origin unavailable');
    if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
    if(req.method!=='POST')return fail(405,'Use POST');
    if(req.headers.get('content-type')?.split(';')[0]!=='application/json')return fail(415,'Use JSON');
    const payload=await readBody(req).catch(()=>null);
    const {key,action}=payload||{};
    if(typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key))return fail(401,'Invalid recovery code');
    if(!actions.has(action?.type))return fail(400,'Unknown action');
    const visitor_hash=await fingerprint(key);
    if(Date.now()>=until){bursts.clear();until=Date.now()+60000}
    const count=bursts.get(visitor_hash)||0;
    if(count>=45||bursts.size>=10000)return fail(429,'Please wait a minute and retry.');
    bursts.set(visitor_hash,count+1);
    if(action.type==='box'){
      if(!storeRpc)return fail(503,'Store unavailable.');
      try{
        const data=await boxRequest({visitor_hash,action,rpc:storeRpc,encode:solAddress,chain});
        return Response.json(data,{headers});
      }catch(e){return fail(409,e instanceof ShopError?e.message:'Store unavailable. Check your order again.')}
    }
    const {type,alias,round,id,side,asset,shift,mode,version,avatar,focus,nonce}=action;
    const safe={type,alias,round,id,side,asset,shift,mode,version,avatar,focus};
    if(action.season==='zero'){
      safe.season='zero';
      if(['play','picks','challenge','beat','wrapped','me','room','boxes','evolution','live','swipe','player','cup','ranks','other'].includes(action.panel)){
        safe.panel=action.panel;
        if(['active','settled','wins','history','analytics','last','current'].includes(action.filter))safe.filter=action.filter;
        if(Number.isSafeInteger(action.page)&&action.page>=0&&action.page<=100000)safe.page=action.page;
        if(typeof action.beat==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(action.beat))safe.beat=action.beat;
      }
      if(typeof action.room==='string'&&/^[0-9a-f-]{36}$/.test(action.room))safe.room=action.room;
      for(const field of ['opponent','look','ref'])if(Number.isSafeInteger(action[field])&&action[field]>=0)safe[field]=action[field];
      if(typeof action.choices==='string')safe.choices=action.choices;
    }
    if(type==='social'){
      if(action.season!=='zero'||!['beginChart','answerChart','makeBeat','respondBeat','roomHeart','decorate','watch','follow','comment','hide','club','joinClub','suggest','support','approve','reject','resolve','publish'].includes(action.op))return fail(400,'Unknown action');
      safe.op=action.op;
      if(['beginChart','answerChart'].includes(safe.op)){
        if(safe.panel!=='challenge'||typeof action.id!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(action.id)||
          typeof action.value!=='string'||!/^[1-5]$/.test(action.value)||safe.op==='answerChart'&&!['up','down'].includes(side))return fail(400,'Invalid choice');
      }
      if(safe.op==='makeBeat'&&(!safe.panel||typeof id!=='string'||!/^(flash|hourly|daily|weekly|event):\d{13}:[a-zA-Z0-9-]{1,64}$/.test(id)))return fail(400,'Invalid choice');
      if(safe.op==='respondBeat'&&(!safe.beat||safe.beat!==id||!['yes','no'].includes(side)))return fail(400,'Invalid choice');
      if(safe.op==='roomHeart'&&(!/^[1-9]\d{0,13}$/.test(id)||!['yes','no'].includes(action.value)))return fail(400,'Invalid room');
      if(action.op==='decorate'){
        if(!Number.isSafeInteger(action.rev)||action.rev<0||action.rev>999999999||
           typeof action.value!=='string'||action.value.length>80||!/^[a-z]+(?:\.[a-z]+){5}$/.test(action.value))return fail(400,'Invalid room');
        safe.rev=action.rev;
        delete safe.id;
      }
      for(const field of (action.op==='decorate'?['value']:['id','value','message','url'])){
        if(action[field]!==undefined){
          if(typeof action[field]!=='string'||action[field].length>400)return fail(400,'Invalid choice');
          safe[field]=action[field];
        }
      }
      if(['suggest','publish'].includes(action.op)){
        const s=action.spec;
        if(!s||!Number.isSafeInteger(s.lock)||!Number.isSafeInteger(s.review)||!['question','source','category','rule','sport'].every(k=>typeof s[k]==='string'))return fail(400,'Invalid choice');
        safe.spec={category:s.category,question:s.question,rule:s.rule,source:s.source,lock:s.lock,review:s.review,sport:s.sport};
      }
    }
    if(type==='verify'){
      safe.address=await verifyProof(action).catch(()=>null);
      if(!safe.address)return fail(401,'Wallet signature rejected.');
      safe.nonce=nonce;
    }
    if(!['state','restore','audit','ledger'].includes(type)){
      const ip=req.headers.get('cf-connecting-ip')||req.headers.get('x-real-ip')||
        req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim()||visitor_hash;
      safe.network=await fingerprint(salt+'|oracle-arena|'+ip);
    }
    try{
      const response=await rpc(JSON.stringify({visitor_hash,action:safe}));
      const data=await response.json();
      if(response.ok && data && typeof data==='object')return Response.json(data,{headers});
      if(data?.code==='P0001' && messages.has(data.message))return fail(409,data.message);
    }catch{}
    return fail(503,'League temporarily unavailable. Please retry.');
  };
}
