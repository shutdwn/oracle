// The only service allowed to request a grant. Receipt checks always use Mainnet.
export const merchant='Gppnn1iKVM5WEtPPwyyCvHkgh13jnjmpjZbW3JdsLdAF';
export const prices=[100000000,300000000,600000000,1500000000];
const system='11111111111111111111111111111111';
const genesis='5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
const endpoints=['https://api.mainnet.solana.com','https://solana-rpc.publicnode.com'];
const sigPattern=/^[1-9A-HJ-NP-Za-km-z]{64,88}$/;
const address=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const final={commitment:'finalized'};
export class ShopError extends Error{}
function assert(ok,text){if(!ok)throw new ShopError(text)}
export async function solana(method,params=[]){
 for(const url of endpoints){
   try{
     const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},
       body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),redirect:'error',signal:AbortSignal.timeout(3200)});
     if(!res.ok)continue;
     const info=await res.json();
     if(!info.error&&Object.hasOwn(info,'result'))return info.result;
   }catch{}
 }
 throw new ShopError('Solana unavailable. Check your order again later.');
}
export async function preflight(chain=solana){
 const [network,account,latest]=await Promise.all([
   chain('getGenesisHash'),chain('getAccountInfo',[merchant,{...final,encoding:'base64'}]),
   chain('getLatestBlockhash',[{commitment:'confirmed'}])
 ]);
 const dest=account?.value,block=latest?.value;
 assert(network===genesis&&dest?.owner===system&&!dest.executable&&dest.space===0&&
    address.test(block?.blockhash)&&Number.isSafeInteger(block?.lastValidBlockHeight),'Mainnet check failed. Checkout paused.');
 return {blockhash:block.blockhash,height:block.lastValidBlockHeight};
}
function transferBytes(lamports){
 const data=new Uint8Array(12);
 const view=new DataView(data.buffer);
 view.setUint32(0,2,true);
 view.setBigUint64(4,BigInt(lamports),true);
 return data;
}
export function validReceipt(tx,row,signature,encode){
 const msg=tx?.transaction?.message,meta=tx?.meta,keys=msg?.accountKeys;
 if(!sigPattern.test(signature)||!row||!prices.includes(row.lamports)||prices[row.tier-1]!==row.lamports||
    tx?.transaction?.signatures?.length!==1||tx.transaction.signatures[0]!==signature||
    !Array.isArray(keys)||keys[0]!==row.payer||msg.header?.numRequiredSignatures!==1||
    row.payee!==merchant||row.payer===merchant||meta?.err!==null||meta.innerInstructions?.length||
    meta.loadedAddresses?.writable?.length||meta.loadedAddresses?.readonly?.length||
    !Array.isArray(msg.instructions)||tx.version!==undefined&&tx.version!=='legacy'&&tx.version!==0)return false;
 const dst=keys.indexOf(merchant);
 if(dst<1||!Number.isSafeInteger(meta.postBalances?.[dst])||!Number.isSafeInteger(meta.preBalances?.[dst])||
    meta.postBalances[dst]-meta.preBalances[dst]!==row.lamports)return false;
 const transfers=msg.instructions.filter(i=>keys[i.programIdIndex]!=='ComputeBudget111111111111111111111111111111');
 if(transfers.length!==1)return false;
 const [ix]=transfers;
 return keys[ix.programIdIndex]===system&&ix.accounts?.length===3&&ix.accounts[0]===0&&ix.accounts[1]===dst&&
   keys[ix.accounts[2]]===row.reference&&ix.data===encode(transferBytes(row.lamports));
}
const allowed=new Set(['Link a wallet first','Store paused','Item locked','Order unavailable','Collection complete',
 'Use your linked buyer wallet','Check your pending order','Invalid tier']);
export async function boxRequest({action,visitor_hash,rpc,encode,chain=solana}){
 const {op,tier,payer,order,item}=action;
 const db=async fields=>{
   const resp=await rpc(JSON.stringify({visitor_hash,action:fields}));
   const record=await resp.json();
   assert(resp.ok&&record,allowed.has(record?.message)?record.message:'Store busy. Check your order again.');
   return record;
 };
 if(op==='equip'){
   assert(Number.isInteger(item)&&item>=0&&item<=12,'Invalid item');
   return db({op,item});
 }
 if(op==='health'){
   await preflight(chain);
   return {network:'mainnet-beta',payee:merchant,available:true};
 }
 if(op==='open'){
   assert([1,2,3,4].includes(tier)&&typeof payer==='string'&&address.test(payer)&&payer!==merchant&&action.payee===merchant&&
     action.lamports===prices[tier-1]&&action.version===2,'Invalid checkout');
   const block=await preflight(chain);
   // Only the service creates references, prices, recipients and expiration bounds.
   return db({op,tier,payer,payee:merchant,reference:encode(crypto.getRandomValues(new Uint8Array(32))),...block});
 }
 assert(op==='check'&&typeof order==='string'&&uuid.test(order),'Invalid order');
 const row=await db({op,order});
 if(row.item||row.expired)return row;
 const height=await chain('getBlockHeight',[final]);
 assert(Number.isSafeInteger(height),'Check again later.');
 const history=await chain('getSignaturesForAddress',[row.reference,{...final,limit:20}]);
 assert(Array.isArray(history),'Check again later.');
 const good=history.filter(x=>x.err===null&&x.confirmationStatus==='finalized'&&sigPattern.test(x.signature)).map(x=>x.signature);
 if(typeof action.signature==='string'&&sigPattern.test(action.signature))good.unshift(action.signature);
 const sigs=[...new Set(good)];
 for(const signature of sigs.slice(0,4)){
   const tx=await chain('getTransaction',[signature,{...final,encoding:'json',maxSupportedTransactionVersion:0}]);
   if(validReceipt(tx,row,signature,encode))return db({op:'settle',order,signature,reference:row.reference});
 }
 // Never expire a charge while a matching transaction could still settle or history is inconclusive.
 const failed=history.every(x=>x.err!=null)&&sigs.every(s=>history.some(x=>x.signature===s&&x.err!=null));
 if(height>row.height+160&&history.length<20&&failed)
   return db({op:'expire',order});
 return {pending:true,order,tier:row.tier};
}
