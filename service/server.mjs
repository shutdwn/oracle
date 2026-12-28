import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {createPublicKey,createHash,randomBytes,verify} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {DAY,check,view,submit,publicRound,iso} from '../rewards/core.mjs';
import {store} from './store.mjs';
import {decode58,feeReader,priceReader,scheduler} from './feeds.mjs';

const token=()=>randomBytes(32).toString('hex');
const hash=x=>createHash('sha256').update(x).digest('hex');
const files=new Set(['classic.html','rewards/index.html','rewards/theme.css','rewards/ui.mjs',
  'rewards/core.mjs','rewards/demo.mjs']);
const mime={html:'text/html',mjs:'text/javascript',css:'text/css'};
export function verifyWallet(address,text,signature) {
  const raw=decode58(address);
  check(raw.length===32 && typeof signature==='string' && signature.length===88,'Invalid signature');
  const der=Buffer.concat([Buffer.from('302a300506032b6570032100','hex'),raw]);
  const key=createPublicKey({key:der,type:'spki',format:'der'});
  check(verify(null,Buffer.from(text),key,Buffer.from(signature,'base64')),'Signature did not match');
}
function requestState(s,req,sessionId,now,origin,rotate) {
  let sid=sessionId;
  let session=s.sessions[sid];
  if(!session || session.until<=now || req.type==='logout') {
    check(!req.type || req.type==='logout','Session expired. Refresh first.');
    for(const [k,v] of Object.entries(s.sessions))if(v.until<=now)delete s.sessions[k];
    delete s.sessions[sid];
    const id=token().slice(0,20);
    s.names[id]='player-'+id.slice(0,8);
    sid=rotate();
    session=s.sessions[sid]={uid:id,until:now+30*DAY};
  }
  if(req.type==='challenge') {
    check(decode58(req.address).length===32,'Invalid wallet');
    const message=new URL(origin).host+' wants you to sign in with your Solana account:\n'+
      req.address+'\n\nSign in to Oracle Rewards. No payment or transfer.\n\nURI: '+origin+
      '\nVersion: 1\nNonce: '+token()+'\nIssued At: '+new Date(now).toISOString()+
      '\nExpiration Time: '+new Date(now+180000).toISOString();
    session.challenge={address:req.address,message,until:now+180000};
    return {message};
  }
  if(req.type==='verify') {
    const c=session.challenge;
    check(c && c.until>now && c.address===req.address,'Request a new signature');
    verifyWallet(c.address,c.message,req.signature);
    check(!session.address || c.address===session.address,'Sign out before changing wallets');
    const existing=s.wallets[c.address];
    const uid=existing || session.uid;
    s.wallets[c.address]=uid;
    delete s.sessions[sid];
    session=s.sessions[rotate()]={uid,address:c.address,until:now+30*DAY};
  } else if(req.type && req.type!=='logout')submit(s,session.uid,req,now);
  return {...view(s,session.uid,now),address:session.address,practice:false};
}
export function createService(db,origin,now=Date.now) {
  const site=()=>typeof origin==='function'?origin():origin;
  const limits=new Map();
  return http.createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Cache-Control','no-store');
    const reply=(status,payload)=>{
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
      res.end(JSON.stringify(payload));
    };
    try {
      const origin=site();
      const path=new URL(req.url,origin).pathname;
      if(!path.startsWith('/api/rewards/')) {
        const name=(path==='/'||path==='/index.html')?'classic.html':path==='/rewards/'?'rewards/index.html':path.slice(1);
        if(!files.has(name) || req.method!=='GET')return reply(404,{error:'Not found'});
        let source=await readFile(new URL('../'+name,import.meta.url),'utf8');
        if(name==='rewards/index.html')source=source.replace(/data-service="league" data-league="[^"]+"/,'data-service="server"');
        res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)]+'; charset=utf-8'});
        return res.end(source);
      }
      const stamp=now();
      const ip=req.socket.remoteAddress;
      if(limits.size>5000)for(const [k,v] of limits)if(v.until<=stamp)limits.delete(k);
      if(!limits.has(ip)||limits.get(ip).until<=stamp)limits.set(ip,{until:stamp+60000,n:0});
      if(++limits.get(ip).n>120)return reply(429,{error:'Too many requests. Please wait a minute.'});
      if(path==='/api/rewards/audit' && req.method==='GET') {
        const data=await db.tx(s=>s.rounds.slice(-31).map(r=>({...publicRound(r,s.names),feed:r.feed,closingFeed:r.closingFeed})));
        return reply(200,{mode:'test only',rounds:data});
      }
      if(path!=='/api/rewards/state' || !['GET','POST'].includes(req.method))return reply(404,{error:'Not found'});
      if(req.headers.host!==new URL(origin).host ||
        (req.headers['sec-fetch-site'] && !['none','same-origin'].includes(req.headers['sec-fetch-site'])))
        return reply(403,{error:'Wrong site'});
      let body={};
      if(req.method==='POST') {
        if(req.headers.origin!==origin || req.headers['content-type']!=='application/json')
          return reply(403,{error:'Expected a same-origin JSON request'});
        let raw='';
        for await(const chunk of req) {
          raw+=chunk;
          if(raw.length>3000)return reply(413,{error:'Message too large'});
        }
        body=JSON.parse(raw);
        check(body && typeof body.type==='string','Invalid action');
      }
      const sid=hash((req.headers.cookie||'').match(/(?:^|; *)oracle_sid=([a-f0-9]{64})(?:;|$)/)?.[1]||'');
      let cookie;
      const data=await db.tx(s=>requestState(s,body,sid,now(),origin,()=>hash(cookie=token())));
      if(cookie)res.setHeader('Set-Cookie','oracle_sid='+cookie+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000'+
        (origin.startsWith('https:')?'; Secure':''));
      reply(200,data);
    } catch(e) {
      if(e.constructor===Error && !e.code)return reply(400,{error:e.message});
      reply(400,{error:'Request could not be processed'});
    }
  });
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const env=process.env,port=Number(env.PORT||4173);
  const origin=new URL(env.ORIGIN||'http://127.0.0.1:'+port).origin;
  const db=await store(env.DATABASE_URL,env.SQLITE_FILE);
  const readPrice=env.PYTH_API_KEY ? priceReader(env.PYTH_API_KEY) : null;
  const treasury={rpc:env.SOLANA_RPC,mint:env.PUMP_MINT,treasury:env.FEE_TREASURY};
  const scan=Object.values(treasury).some(Boolean)?feeReader(treasury):null;
  check(!scan||readPrice,'Fee monitoring requires Pyth');
  const tick=scheduler(db,{readPrice,scan});
  const refresh=()=>tick().catch(e=>console.error('Settlement paused:',e.message));
  await refresh();
  setInterval(refresh,60000).unref();
  createService(db,origin).listen(port,env.HOST||'127.0.0.1',()=>console.log(origin+'/rewards/'));
}
