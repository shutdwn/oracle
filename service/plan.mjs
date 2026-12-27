// Generates an unsigned local-validator rehearsal only. No key or transaction submission.
import {pathToFileURL} from 'node:url';
import {check,DAY,iso} from '../rewards/core.mjs';
import {decode58} from './feeds.mjs';
import {store} from './store.mjs';

export function plan(r,names) {
  check(r?.done,'Select a settled day in UTC');
  const cap=BigInt(r.paid);
  check(cap>=0n && cap<=18446744073709551615n,'Invalid cap');
  const register={day:r.start/DAY,cap:String(cap)};
  const recipients=new Set(),pay=[],pending=[];
  let sum=0n;
  for(const [uid,row] of Object.entries(r.results)) {
    const award=BigInt(row.award);
    const fair=r.points?(BigInt(r.pool)+BigInt(r.carry))*BigInt(row.points)/BigInt(r.points):0n;
    check(award===fair && award>=0n,'Award mismatch');
    if(!award)continue;
    sum+=award;
    const address=r.walletSnapshot?.[uid];
    if(!address) {
      pending.push({player:names[uid],lamports:String(award)});
      continue;
    }
    check(decode58(address).length===32 && !recipients.has(address),'Invalid or duplicate recipient');
    recipients.add(address);
    pay.push({winner:address,lamports:String(award)});
  }
  check(sum===cap && cap+BigInt(r.remaining)===BigInt(r.pool)+BigInt(r.carry),'Budget mismatch');
  return {cluster:'localnet',simulation:true,date:iso(r.start),register:cap?register:null,pay,pending};
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const date=process.argv[2];
  check(/^\d{4}-\d\d-\d\d$/.test(date||''),'Provide YYYY-MM-DD');
  const db=await store(process.env.DATABASE_URL,process.env.SQLITE_FILE);
  try {
    const out=await db.tx(s=>plan(s.rounds.find(r=>iso(r.start)===date),s.names));
    console.log(JSON.stringify(out,null,2));
  } finally {await db.close()}
}
