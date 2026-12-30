import {icon} from './art.mjs';
import {esc,fmt,stamp} from './model.mjs';
import {payee,amounts,connectBuyer,unsigned} from './payment.mjs?v=live1';

export const stages=[[1,'Baby'],[5,'Mystic'],[10,'Neon'],[20,'Cosmic'],[50,'Legendary']];
export function evolution(points=0){
 const level=Math.min(50,1+Math.floor(Math.max(0,points)/100));
 const index=stages.findLastIndex(([l])=>level>=l);
 return {level,index,name:stages[index][1]+' Orbi',next:stages[index+1]};
}
export const tiers=[
 ['Dew','Mist halo','Seafoam wings','Jade crown'],
 ['Bloom','Blossom halo','Rose wings','Petal crown'],
 ['Eclipse','Lunar halo','Void wings','Nebula crown'],
 ['Solar','Dawn halo','Sunbird wings','Sovereign crown']
];
export const price=t=>amounts[t-1]/1e9+' SOL';
export const titleFor=n=>tiers[Math.floor((n-1)/3)]?.[(n-1)%3+1]||'Classic';
export function unowned(t,ids=[]){
 return [t*3-2,t*3-1,t*3].filter(n=>!ids.includes(n));
}
const action=(act,name,id='',cls='soft')=>`<button type="button" class="${cls}" data-do="${act}" data-val="${esc(id)}">${name}</button>`;
const art=['<ellipse cx="50" cy="12" rx="30" ry="7"/><ellipse cx="50" cy="12" rx="26" ry="4" opacity=".36"/>',
 '<path d="M36 69Q5 68 1 33Q21 39 30 49L19 44Q21 60 36 69ZM64 69Q95 68 99 33Q79 39 70 49L81 44Q79 60 64 69Z" fill="currentColor" fill-opacity=".36"/><path d="M3 38 27 57M97 38 73 57M10 52l15 10m65-10L75 62"/>',
 '<path d="m30 4 11 10L50 1l9 13L70 4l-5 19q-15 5-30 0Z" fill="currentColor" fill-opacity=".7"/><path d="m46 16 4-6 4 6-4 6Z" fill="white" stroke="none"/>'];
export function adorn(n=0){
 if(!Number.isInteger(n)||n<1||n>12)return '';
 const kind=(n-1)%3;
 return `<svg class="accessory tone${Math.ceil(n/3)} kind${kind}" viewBox="0 0 100 100" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">${art[kind]}</svg>`;
}
export function orbi(points=0,n=0,extra=''){
 const {index,name}=evolution(points);
 return `<span class="evoOrb stage${index} ${extra}" role="img" aria-label="${name}${n?' · '+titleFor(n):''}"><i></i><i></i><i></i><img src="./arena/orbi.png" alt="" width="140" height="140">${adorn(n)}</span>`;
}
export function evolutionPanel(points,wear=0){
 const {level,index,name,next}=evolution(points);
 const progress=next?Math.min(100,100*(points-(stages[index][0]-1)*100)/((next[0]-stages[index][0])*100)):100;
 return `<section class="panel growth">
   <div class="evoFocus">${orbi(points,wear)}<div><small>Orbi evolution · Level ${level} of 50</small><h2>${name}</h2>
   <div class="meter"><i style="width:${progress}%"></i></div>
   <small>${next?fmt((next[0]-1)*100-points)+' XP to '+next[1]+' Orbi':'Final evolution unlocked'} · 100 XP per level</small></div></div>
   <div class="stageLine">${stages.map(([l,n],j)=>`<div class="${j===index?'here':j>index?'later':'past'}">${orbi((l-1)*100)}<b>${n}</b><small>Lv. ${l}</small></div>`).join('')}</div>
   <div class="line"><small>Orbi grows with your XP. Season Pass levels are separate.</small><a href="#boxes">Style Orbi ${icon('right')}</a></div></section>`;
}
// Layered SVG shells, hinges and jewels share the palette of their reward set.
function chest(t,open=false){
 const studs=[37,65,115,143].map(x=>`<circle cx="${x}" cy="90" r="2.1" fill="#fff" opacity=".65"/>`).join('');
 const gem=['','M90 52Q111 75 90 83Q69 75 90 52Z','M90 84 74 67Q73 53 90 61Q107 53 106 67Z','M90 50 95 62 108 66 95 71 90 85 85 71 72 66 85 62Z','M90 51 104 62 98 80 82 80 76 62Z'][t];
 return `<svg viewBox="0 0 180 140" class="chest tone${t} ${open?'unboxed':''}" aria-hidden="true" stroke-linejoin="round">
  <ellipse cx="90" cy="117" rx="60" ry="8" fill="#090519" opacity=".35"/>
  <g fill="currentColor"><path d="M23 20q1 11 10 12-9 1-10 12-1-11-10-12 9-1 10-12m127-3q1 7 8 8-7 1-8 9-1-8-8-9 7-1 8-8M53 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z"/><circle cx="163" cy="76" r="3"/><circle cx="18" cy="86" r="2"/></g>
  <g stroke="var(--rim)" stroke-width="3">
   <path fill="var(--low)" d="m29 59 122 0-5 46q-1 9-10 9H44q-9 0-10-9Z"/>
   <path fill="var(--mid)" d="m40 73 100 0-4 28H44Z"/>
   <path fill="var(--low)" d="M27 66q1-12 16-12h94q15 0 16 12l-21 6H47Z"/>
   <g class="lid"><path fill="var(--mid)" d="M27 66V48q0-23 22-23h82q22 0 22 23v18Z"/>
   <path d="M31 45q3-16 19-16h80q16 0 19 16Z" fill="white" stroke="none" opacity=".42"/>
   <path d="M29 55h122" stroke="var(--low)" stroke-width="9"/><path d="M46 63V41l10-15h10l-7 16v21m75 0V41l-10-15h-10l7 16v21" fill="var(--low)"/></g>
   <path d="M31 67h118M47 71l3 41h11l-3-41m75 0-3 41h-11l3-41" fill="var(--low)"/>
   <path d="m90 45 24 19-5 22-19 8-19-8-5-22Z" fill="var(--low)"/>
   <path d="${gem}" fill="currentColor" stroke="white" stroke-width="1.7"/>
  </g>${studs}<path class="gleam" d="M48 33h38M70 108h30" fill="none" stroke="white" stroke-width="3" stroke-linecap="round"/>
 </svg>`;
}
// A single link opens the shop. The preview never starts a checkout.
export function boxShelf(){
 return tiers.map(([name],i)=>{
   const t=i+1;
   return `<span class="tierMini tone${t}" title="${name}">${chest(t)}<b>${price(t)}</b></span>`;
 }).join('');
}
const shopReady=shop=>shop.enabled&&shop.payee===payee&&shop.cluster==='mainnet-beta';
export function boxFeatureState(shop){
 if(shop?.pending)return {hint:'Order pending · Do not pay again',cta:'View order'};
 if(shop?.items?.length===tiers.length*3)return {hint:'Orbi collection complete',cta:'Collection'};
 if(shop&&!shopReady(shop))return {hint:'Preview only · Payments paused',cta:'View boxes'};
 return {hint:shop?'Random cosmetics · Real SOL + fee':'Random Orbi cosmetics',cta:'View boxes'};
}
const loot=(n,points,worn)=>`<div class="loot tone${Math.ceil(n/3)}">${orbi(points,n)}<b>${titleFor(n)}</b>${action('wearItem',n===worn?'Remove':'Equip',n===worn?0:n)}</div>`;
const receiptLink=s=>`<a href="https://explorer.solana.com/tx/${esc(s)}" target="_blank" rel="noopener noreferrer">Receipt ↗</a>`;
export function shopPage(shop={},me){
 const ready=shopReady(shop);
 const owned=shop.items||[],pending=shop.pending;
 return `<section class="shop">
   <div class="shopTop"><div><a href="#room">← My room</a><h1>Mystery Boxes</h1>
     <p>One new collectible per box. Wear it on Orbi and show it in your room.</p></div>${orbi(me.points,shop.worn)}</div>
   ${pending?`<div class="panel line pending"><div><b>${tiers[pending.tier-1][0]} · ${price(pending.tier)}</b><p>Order awaiting verification. Do not pay again.</p></div>${action('checkBox','Check order',pending.order,'primary')}</div>`:''}
   <div class="line shopStatus"><small>${ready?'Solana Mainnet · Real SOL + network fee · 18+':'Preview only · Payments paused'}</small><small>${owned.length} / 12 collected</small></div>
   <div class="cases">${tiers.map(([label],i)=>{
    const t=i+1,count=unowned(t,owned).length;
    return `<button class="case tone${t}" data-do="inspectBox" data-val="${t}"><span class="line"><b>${label}</b><small>${3-count} / 3</small></span>${chest(t)}<strong>${price(t)}</strong><span class="caseFoot">${count?'View contents':'Set complete'} ${icon('right')}</span></button>`;
   }).join('')}</div>
   <p class="disclosure">Each remaining item has the same chance. No duplicates within a set. Cosmetic only, no XP, SOL rewards, resale or cash value. Playing is free.</p>
   <div class="line"><h2>My collection</h2><a href="#evolution">Orbi evolution →</a></div>
   ${owned.length?`<div class="lootGrid">${owned.map(n=>loot(n,me.points,shop.worn)).join('')}</div>`:'<p class="panel">Your collection is empty. Preview any set for free.</p>'}
   ${shop.receipts?.length?`<details class="panel"><summary>Purchase history</summary>${shop.receipts.map(x=>`<div class="line row"><b>${titleFor(x.item)}</b><small>${stamp(x.time)} UTC</small>${receiptLink(x.signature)}</div>`).join('')}</details>`:''}
   <p class="disclosure">Items belong to this Oracle profile. Save your recovery code before purchasing. Never share it. <button class="link" data-do="account">Profile settings</button></p>
 </section>`;
}
export function boxInfo(t,shop,me){
 const ids=unowned(t,shop.items),odds=ids.length===3?'1 in 3':ids.length===2?'50%':'100%';
 const ready=shop.enabled&&shop.cluster==='mainnet-beta'&&shop.payee===payee;
 const cta=!ids.length?'<p>You have the complete set.</p>':!ready?'<p>Preview only. Payments paused.</p>':
  shop.pending?action('checkBox','Check pending order',shop.pending.order,'primary'):
  !me.verified?'<p>Link your Solana wallet in Profile settings before buying. Linking is permanent.</p>'+action('account','Profile settings','','primary'):
  action('checkout','Review payment · '+price(t),t,'primary');
 return `<div class="boxInfo"><div class="previewSet">${[t*3-2,t*3-1,t*3].map(n=>`<div>${orbi(me.points,n)}<b>${titleFor(n)}</b><small>${ids.includes(n)?odds:'Owned'}</small></div>`).join('')}</div>
 <p>Receive one random cosmetic from the items you still need. Permanent, tied to your profile. No cash value or gameplay advantage.</p>
 <div class="actions">${cta}</div></div>`;
}
export function checkout(t,shop){
 if(!shop?.enabled||shop.payee!==payee||shop.cluster!=='mainnet-beta'||shop.pending||!unowned(t,shop.items).length)throw Error('Refresh your collection first.');
 return `<div class="review"><div class="line"><b>One ${tiers[t-1][0]} box</b><strong>${price(t)}</strong></div>
 <p>Solana Mainnet · Real funds. Network fee shown in your wallet. Transfers are irreversible.</p><small>Recipient</small><code>${payee}</code>
 <p>One random cosmetic for this profile. No payouts or resale. Only continue where permitted. Save your profile recovery code first.</p>
 <label><input type="checkbox" id="payConsent" value="${t}"> I am 18+ and agree to pay ${price(t)} plus the network fee.</label>
 <div class="actions">${action('buyBox','Phantom',t+':Phantom','primary')}${action('buyBox','Solflare',t+':Solflare','primary')}</div>
 <button class="link" data-do="close">Cancel</button></div>`;
}
export function reveal(result,points){
 return `<div class="revealed tone${result.tier}">${chest(result.tier,true)}${orbi(points,result.item)}<h3>${titleFor(result.item)}</h3>
 <p>Added to your collection · ${receiptLink(result.signature)}</p>${action('wearItem','Equip on Orbi',result.item,'primary')}</div>`;
}

// A pending order is recoverable by its public reference even without browser storage.
// Only the initial wallet gesture can submit a transaction. All retries are reads.
export async function storeAction(op,value,{shop,me,show,request,refresh,close,toast}){
 const t=+value.split(':')[0];
 if(op==='inspectBox')return show(tiers[t-1][0]+' · '+price(t),boxInfo(t,shop,me));
 if(op==='checkout')return show('Review payment',checkout(t,shop));
 if(op==='wearItem'){
   await request({type:'box',op:'equip',item:+value});
   close();await refresh();toast(+value?'Equipped on Orbi.':'Classic look restored.');return;
 }
 const page=location.hash;
 let order=value,signature,first=op==='buyBox';
 if(first){
   checkout(t,shop);
   const consent=document.getElementById('payConsent');
   if(!consent?.checked||+consent.value!==t)throw Error('Read the payment details and confirm before continuing.');
   const wallet=await connectBuyer(value.split(':')[1]);
   const active=()=>consent.isConnected&&consent.checked&&location.hash===page;
   if(!active())return;
   try{
     const pending=await request({type:'box',op:'open',tier:t,payer:wallet.address,lamports:amounts[t-1],payee});
     order=pending.order;
     if(!active()){await refresh();return}
     signature=await wallet.send(unsigned(pending,wallet.address,t));
     if(signature)try{localStorage.setItem('oracle.receipt.'+order,signature)}catch{}
   }catch(e){
     close();await refresh().catch(()=>{});
     throw Error('Payment not confirmed. Check your pending order before trying again. '+(e?.code===4001?'Wallet dismissed.':String(e.message||'')));
   }
 }else{
   try{signature=localStorage.getItem('oracle.receipt.'+order)||undefined}catch{}
 }
 if(location.hash!==page){await refresh();return}
 show('Checking Mainnet','<p id="checkingOrder">Waiting for final confirmation. You can close this window and check the order later. Do not pay again.</p>');
 const current=document.getElementById('checkingOrder');
 try{
   for(let i=0;i<(first?8:1);i++){
     if(i)await new Promise(resolve=>setTimeout(resolve,3000));
     if(!current?.isConnected||location.hash!==page)break;
     const result=await request({type:'box',op:'check',order,signature});
     if(result.item||result.expired){
       try{localStorage.removeItem('oracle.receipt.'+order)}catch{}
       if(current.isConnected&&location.hash===page){
         if(result.item)show('Box opened',reveal(result,me.points));
         else show('Order expired','<p>No confirmed transfer was found. This order is closed.</p>');
       }
       return;
     }
   }
   if(current?.isConnected)show('Order pending','<p>Mainnet confirmation is pending. Cancelled orders can take several minutes to expire. Check again before paying.</p>'+action('checkBox','Check order',order));
 }finally{await refresh()}
}
