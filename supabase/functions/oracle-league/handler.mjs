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
const actions=new Set(['state','restore','rename','pick','propose','vote','audit']);
const messages=new Set([
  'Profile not found','Use 3–18 letters, digits or underscores','Name unavailable',
  'You can change your name once per day','Round closed','Invalid choice','Already sealed',
  'Invalid proposal','Target already submitted or daily limit reached','Unknown proposal',
  'Waiting for market data'
]);
const fail=(status,error)=>Response.json({error},{status,headers});
async function fingerprint(key){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
  return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
}
async function readBody(req) {
  const reader=req.body.getReader();
  const buffer=new Uint8Array(1024);
  let size=0;
  while(true){
    const {value,done}=await reader.read();
    if(done)break;
    if(size+value.length>buffer.length){await reader.cancel();throw Error()}
    buffer.set(value,size);
    size+=value.length;
  }
  return JSON.parse(new TextDecoder().decode(buffer.subarray(0,size)));
}

// Guest credentials are random 32-byte bearer keys. Only their digest reaches Postgres.
// Burst protection is per worker, not a guarantee of one profile per human.
export function createHandler(rpc) {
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
    const {type,alias,round,id,side,asset,shift}=action;
    try{
      const response=await rpc(JSON.stringify({visitor_hash,action:{type,alias,round,id,side,asset,shift}}));
      const data=await response.json();
      if(response.ok && data && typeof data==='object')return Response.json(data,{headers});
      if(data?.code==='P0001' && messages.has(data.message))return fail(409,data.message);
    }catch{}
    return fail(503,'League temporarily unavailable. Please retry.');
  };
}
