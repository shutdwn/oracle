// Decorative motion never affects the outcome of a prediction.
export function companion(el){
 if(!el)return ()=>{};
 const still=matchMedia('(prefers-reduced-motion: reduce)');
 let baseline,who,lastTimer,awake;
 const pose=(name,ms)=>{
   clearTimeout(lastTimer);
   el.dataset.mood=name;
   lastTimer=setTimeout(()=>{el.dataset.mood='idle'},ms);
 };
 function move(e){
   if(still.matches||e.pointerType==='touch'||!el.offsetWidth)return;
   const b=el.getBoundingClientRect();
   el.style.setProperty('--dx',Math.max(-7,Math.min(7,(e.clientX-b.x-b.width/2)/80))+'px');
   el.style.setProperty('--dy',Math.max(-5,Math.min(5,(e.clientY-b.y-b.height/2)/85))+'px');
   if(el.dataset.mood==='sleep')pose('hello',1800);
   clearTimeout(awake);awake=setTimeout(()=>{if(!document.hidden)pose('sleep',20000)},65000);
 }
 document.addEventListener('pointermove',move,{passive:true});
 el.addEventListener('focus',()=>pose('hello',1700));
 return (p)=>{
   el.classList.toggle('goldOrb',p.streak>=3);
   const last=who===p.id&&baseline;
   if(last&&p.played>last.played)pose(p.wins>last.wins?'won':'miss',5500);
   who=p.id;
   baseline={played:p.played,wins:p.wins};
 };
}
export function timeOfDay(t=new Date()){
 const hr=t.getHours();
 return hr<6||hr>=21?'night':hr<10?'dawn':hr<17?'day':'dusk';
}
