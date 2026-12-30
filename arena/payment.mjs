// One legacy System Program transfer with an extra read-only Solana Pay reference.
// No wallet secret, approval, swap or token authority is requested here.
export const payee='Gppnn1iKVM5WEtPPwyyCvHkgh13jnjmpjZbW3JdsLdAF';
export const amounts=[100000000,300000000,600000000,1500000000];
const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function base58(bytes){
 let n=0n,s='';
 for(const b of bytes)n=n*256n+BigInt(b);
 while(n){s=alphabet[Number(n%58n)]+s;n/=58n}
 for(const b of bytes){if(b)break;s='1'+s}
 return s;
}
export function keyBytes(s){
 if(typeof s!=='string'||!s.length||s.length>44)throw Error('Invalid Solana address.');
 let n=0n;
 for(const c of s){
   const x=alphabet.indexOf(c);if(x===-1)throw Error('Invalid Solana address.');
   n=n*58n+BigInt(x);
 }
 const b=new Uint8Array(32);
 for(let i=31;i>=0;i--){b[i]=Number(n%256n);n/=256n}
 if(n||base58(b)!==s)throw Error('Invalid Solana address.');
 return b;
}
export function unsigned(order,payer,tier){
 if(order.payee!==payee||order.payer!==payer||payer===payee||order.tier!==tier||
    ![1,2,3,4].includes(tier)||order.lamports!==amounts[tier-1]||order.expired||order.item||
    new Set([payer,payee,order.reference,'1'.repeat(32)]).size!==4)throw Error('Order changed. Check your order before proceeding.');
 const data=new Uint8Array(12);
 data[0]=2;
 new DataView(data.buffer).setBigUint64(4,BigInt(order.lamports),true);
 // One blank signature, one writable signer, two read-only unsigned accounts, one instruction.
 return Uint8Array.from([1,...new Uint8Array(64),1,0,2,4,...keyBytes(payer),...keyBytes(payee),
   ...keyBytes(order.reference),...new Uint8Array(32),...keyBytes(order.blockhash),
   1,3,3,0,1,2,12,...data]);
}

const wallets=new Set();
if(typeof window!=='undefined'&&window.dispatchEvent){
 const register=(...list)=>{list.forEach(w=>wallets.add(w));return ()=>list.forEach(w=>wallets.delete(w))};
 const api=Object.freeze({register});
 window.addEventListener('wallet-standard:register-wallet',e=>{try{e.detail(api)}catch{}});
 window.dispatchEvent(new CustomEvent('wallet-standard:app-ready',{detail:api}));
}
export async function connectBuyer(name){
 const chain='solana:mainnet',feature='solana:signAndSendTransaction';
 const wallet=Array.from(wallets).find(w=>w.name===name&&w.chains.includes(chain)&&w.features[feature]&&w.features['standard:connect']);
 if(wallet){
   const {accounts}=await wallet.features['standard:connect'].connect();
   const account=accounts.find(a=>a.chains.includes(chain)&&a.features.includes(feature));
   if(!account)throw Error('Select a Solana mainnet account.');
   return {address:account.address,async send(transaction){
     const [sent]=await wallet.features[feature].signAndSendTransaction({account,chain,transaction});
     return base58(sent.signature);
   }};
 }
 const provider=window.phantom?.solana;
 if(name==='Phantom'&&provider?.request&&provider.connect){
   const {publicKey}=await provider.connect();
   return {address:publicKey.toString(),async send(tx){
     const result=await provider.request({method:'signAndSendTransaction',params:{message:base58(tx)}});
     return result.signature;
   }};
 }
 throw Error('Open this site with '+name+' installed and Solana Mainnet selected.');
}
