import {adorn,evolution} from './collect.mjs?v=showcase1';
import {esc,fmt} from './model.mjs';
import {sprite} from './sprites.mjs?v=rise1';
import {timeOfDay} from './companion.mjs?v=rise1';
import {icon} from './art.mjs';

export const starter='violet.wisp.right.orb.none.fern';
export const catalog={
 cloak:[
  ['violet','Twilight'],['dawn','Sakura'],['ocean','Lagoon','wins',3],['eclipse','Eclipse','points',500]
 ],
 pet:[
  ['wisp','Moon wisp'],['slime','Dewdrop'],['cat','Night cat','played',3],['fox','Ember fox','wins',5],['drake','Stardrake','peak',10],['phoenix','Phoenix','peak',17],['none','No pet']
 ],
 shelf:[
  ['orb','Crystal ball'],['fern','Forest fern'],['lamp','Starlight'],
  ['cup','First trophy','wins',1],['flame','Hot streak','best',3],['crown','Royal crown','wins',10],['comet','Comet','peak',5],['nova','Supernova','peak',25],['none','Clear slot']
 ]
};
const areas={cloak:'Cloak',pet:'Pet',shelf:'Shelf'};
const positions=['Left','Center','Right'];
const items=Object.values(catalog).flat().filter(row=>row[0]!=='none');
const itemName=t=>items.find(row=>row[0]===t)?.[1]||'Empty';
const unlock=(metric,n)=>({wins:n===1?'1 win':n+' wins',played:n+' results',best:n+' in a row',points:fmt(n)+' XP',peak:n+' pts in a week'})[metric];
export function available(row,p){
 return !!row&&(!row[2]||Number(p[row[2]]||0)>=row[3]);
}
export function changeDesign(design,area,index,key,p){
 const part=design.split('.');
 if(area==='side'){
   if(!['left','right'].includes(key))return design;
   part[2]=key;
 }else{
   if(!Object.hasOwn(catalog,area)||!available(catalog[area].find(r=>r[0]===key),p))return design;
   if(area==='shelf'){
     if(![0,1,2].includes(index))return design;
     const previous=part.indexOf(key,3);
     if(key!=='none'&&previous!==-1)part[previous]=part[3+index];
     part[3+index]=key;
   }else part[area==='pet'?1:0]=key;
 }
 return part.join('.');
}
const action=(op,key,label,cls='',attrs='')=>`<button type="button" class="${cls}" data-do="studio" data-val="${op}:${key}" ${attrs}>${label}</button>`;
const roomLink=`<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7 .5l3-3a5 5 0 0 0-7-7L11 5M14 11a5 5 0 0 0-7-.5l-3 3a5 5 0 0 0 7 7l2-1.5"/></svg>`;

function scene(parts,editable,area,slot,worn){
 const [cloak,pet,side,...shelf]=parts;
 const piece=(cls,key,target,title,current=false)=>{
   const html=key==='none'?(editable&&cls.startsWith('prop')?'<i class="placement">+</i>':''):sprite(key);
   if(!editable)return `<span class="piece ${cls}" title="${title}">${html}${cls==='seer'?adorn(worn):''}</span>`;
   const active=current?' marked':'';
   return action('piece',target,html+(cls==='seer'?adorn(worn):''),'piece '+cls+active,`title="${title}" aria-label="Edit ${title}"`);
 };
 return `<div class="studioScene" data-hour="${timeOfDay()}" role="group" aria-label="Observatory with ${itemName(cloak)} cloak${pet==='none'?'':', '+itemName(pet)}">
   <i class="glint"></i><i class="glint"></i><i class="glint"></i><i class="glint"></i>
   ${shelf.map((key,i)=>piece('prop pos'+i+' item-'+key,key,String(i),positions[i]+' shelf · '+itemName(key),area==='shelf'&&slot===i)).join('')}
   ${piece('seer',cloak,'cloak','cloak · '+itemName(cloak))}
   ${pet==='none'?'':piece('companion '+side+' item-'+pet,pet,'pet','pet · '+itemName(pet))}
 </div>`;
}
function wardrobe(parts,p,area,slot){
 const choice=parts[area==='cloak'?0:area==='pet'?1:3+slot];
 const tabs=Object.entries(areas).map(([id,name])=>action('edit',id,name,'',`aria-pressed="${id===area}"`)).join('');
 const selection=(name,index,label,selected)=>action(name,index,label,'',`aria-pressed="${selected}"`);
 const spots=area==='shelf'?`<div class="roomSpots" role="group" aria-label="Shelf position">${positions.map((label,i)=>selection('edit',i,label,i===slot)).join('')}</div>`:
   area==='pet'?`<div class="roomSpots" role="group" aria-label="Pet position">${['left','right'].map((side,i)=>selection('side',side,positions[2*i],parts[2]===side)).join('')}</div>`:'';
 const options=catalog[area].map(row=>{
   const [id,name,metric,n]=row,locked=!available(row,p);
   const note=locked?unlock(metric,n):id!=='none'&&area==='shelf'&&parts.slice(3).includes(id)&&choice!==id?'Swap':'';
   const mark=choice===id?'✓':locked?'<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 7V5a4 4 0 0 1 8 0v2M2.5 7h11v8h-11z"/></svg>':'';
   return action('wear',id,`<span class="thumb">${sprite(id)}</span><b>${name}</b>${note?`<small>${note}</small>`:''}<i aria-hidden="true">${mark}</i>`,
     'studioItem'+(id==='none'?' clearSlot':''),`aria-pressed="${id===choice}" ${locked?'disabled':''}`);
 }).join('');
 return `<div class="roomTabs" role="group" aria-label="Edit collection">${tabs}</div>${spots}<div class="wardrobe ${area}Items">${options}</div>`;
}
export function roomPreview(p,mine){
 if(!mine&&!p.id)return '';
 return `<a href="#room${mine?'':'/'+p.id}" class="roomPreview"><span><small>Observatory</small><strong>${mine?'My room':'Visit room'} ${icon('right')}</strong></span>${sprite('violet')}</a>`;
}

export function createStudio(){
 let owner,rev=0,initial=starter,design=starter,area='cloak',slot=1;
 function clear(){owner=undefined;area='cloak';slot=1;initial=design=starter;rev=0}
 function sync(me,record){
   const id=me.id||0;
   if(owner!==id||initial===design){
     owner=id;initial=design=record?.design||starter;rev=record?.rev||0;
   }
 }
 function display(a,me,id){
   const mine=!id||id===me.id;
   const current=mine?a.studio:a.visit;
   if(!mine&&current?.id!==id){
     return a.hub?.person===id?'<div class="panel empty">This room is unavailable. <a href="#room">My room →</a></div>':'<div class="panel empty">Opening the observatory…</div>';
   }
   if(mine)sync(me,current);
   const raw=mine?design:current.design||starter;
   const parts=raw.split('.');
   const changed=mine&&initial!==design;
   const stale=mine&&rev!==(current?.rev||0);
   const unlocked=items.filter(row=>available(row,me)).length;
   const share=current?.id? action('share','',roomLink+'Copy link','shareRoom',changed?'disabled title="Save your changes first"':''):'';
   const handle=esc(current?.alias||me.alias);
   const wardrobeTitle=mine?'Collection':'On display';
   const contents=mine?wardrobe(parts,me,area,slot):
     `<div class="exhibit">${parts.filter((key,i)=>i!==2&&key!=='none').map(key=>`<div><span class="thumb">${sprite(key)}</span>${itemName(key)}</div>`).join('')}</div>`;
   const footer=mine?`<div class="saveRoom">${action('undo','','Undo all','',changed?'':'disabled')+action('save','','Save room','primary',stale||(!changed&&rev>0)?'disabled':'')}</div>`:'<a class="primary backHome" href="#room">Open my room →</a>';
   const hint=stale?'Changed on another device. Use Undo all to load the saved room.':changed?'Preview only. Save to update your public room.':rev?'Saved · Anyone with the link can visit.':'Save to publish your room on your profile.';
   return `<section class="studioPage">
    <div class="studioHead"><div><small>Observatory</small><h1>${mine?'My room':'@'+handle}</h1></div>${share}</div>
    ${mine?`<div class="roomExtras"><a href="#evolution">${icon('spark')} ${evolution(me.points).name} · Lv. ${evolution(me.points).level}</a><a href="#boxes">${icon('pool')} Mystery Boxes</a></div>`:''}
    <div class="studioLayout"><div class="stagePanel">
     ${scene(parts,mine,area,slot,mine?a.shop?.worn:a.shop?.guest)}
     <div class="ownerLine"><a href="${mine?'#me':'#player/'+id}">@<b>${handle}</b> ${icon('right')}</a>
       ${mine?`<span>${fmt(me.points)} XP <i>·</i> ${fmt(me.wins)} wins</span>`:'<span>Visiting</span>'}
     </div>
     ${mine?'<div class="stageHelp">Choose your cloak, move a companion or tap a shelf spot. Correct predictions unlock new items.</div>':''}
    </div><div class="panel studioCollection"><div class="collectionTitle"><h2>${wardrobeTitle}</h2>${mine?`<span>${unlocked} / ${items.length}</span>`:''}</div>
      ${contents}
      ${footer}
      ${mine?`<p role="status" class="studioHint">${hint}</p>`:''}
    </div></div>
   </section>`;
 }
 function edit(value,me,current){
   const [cmd,key]=value.split(':');
   if(cmd==='edit'||cmd==='piece'){
     if(Object.hasOwn(areas,key))area=key;
     else if(/^[0-2]$/.test(key)){area='shelf';slot=Number(key)}
   }
   if(cmd==='side'||cmd==='wear')design=changeDesign(design,cmd==='side'?'side':area,slot,key,me);
   if(cmd==='undo'){design=initial;sync(me,current)}
 }
 function payload(){return {type:'social',op:'decorate',rev,value:design}}
 function saved(){initial=design}
 return {display,edit,payload,clear,saved};
}
