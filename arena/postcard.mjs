import {wrapData} from './orbits.mjs?v=rise1';
import {stamp} from './model.mjs';
export function postcard(kind,a,me,base){
 const alias='@'+me.alias;
 if(kind==='wrapped'){
   const w=a.wrapped;
   const dates=stamp(w.start).split(' ·')[0]+' – '+stamp(w.end-1).split(' ·')[0]+' UTC';
   return {title:'Oracle Wrapped',subtitle:dates,detail:w.won+' correct predictions',numbers:wrapData(w),
   message:`My week on @oracletechsol 🔮\n${w.won}/${w.total} predictions correct. Best streak · ${w.streak}. Can you beat it?`,link:base+'#player/'+me.id};
 }
 if(kind==='challenge'){
   const {plays,day}=a.challenge;
   const score=plays.filter(p=>p.choice&&p.choice===p.correct).length;
   return {title:'Orbi Challenge',subtitle:day+' UTC',detail:score+' / 5 correct',numbers:plays.map(p=>[!p.choice?'Time':p.choice===p.correct?'Hit':'Miss',p.asset+' · '+p.slot]),
    message:`I got ${score}/5 in the Orbi Challenge. Five charts. Ten seconds each. Your turn 🔮 @oracletechsol`,link:base+'#challenge'};
 }
 const f=a.beat;
 const outcome=s=>f.void?'Void':s===f.answer?'Hit':'Miss';
 return {title:'Beat My Prediction',subtitle:f.series+'  ·  '+stamp(f.end)+' UTC',
   detail:f.void?'Void':f.first===f.second?'Draw':'@'+(f.first===f.answer?f.host:f.guest)+' wins',
   numbers:[[f.first==='yes'?'Yes':'No','@'+f.host],[outcome(f.first),'RESULT'],[f.second==='yes'?'Yes':'No','@'+f.guest],[outcome(f.second),'RESULT']],
   message:`${alias} played Beat My Prediction on @oracletechsol 🔮 Who’s next?`,link:base+'#play'};
}
export async function drawPost(kind,a,p,base){
 const post=postcard(kind,a,p,base);
 const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=630;
 const c=canvas.getContext('2d');
 const g=c.createRadialGradient(950,155,50,780,200,940);
 ['#7033ed','#38157a','#120a34'].forEach((v,i)=>g.addColorStop(i/2,v));
 c.fillStyle=g;c.fillRect(0,0,1200,630);
 for(let i=1;i<64;i++){
   c.fillStyle=i%2?'#dabfff8c':'#ffffff4d';c.beginPath();c.arc(i*791%1199,i*i*37%402,1+i%3*.55,0,Math.PI*2);c.fill();
 }
 const text=(s,x,y,n,max,color='#fff')=>{c.fillStyle=color;c.font='bold '+n+'px "DM Sans", system-ui, sans-serif';c.fillText(s,x,y,max)};
 const img=new Image();img.src=new URL('./orbi.png',import.meta.url).href;
 await img.decode();c.drawImage(img,756,9,398,398);
 text('oracle.',58,80,54,200);text('@'+p.alias,270,75,31,410,'#e1ccff');
 text(post.title,58,201,75,690);text(post.subtitle,60,263,30,660,'#ddd2ff');text(post.detail,58,349,52,685,'#72ffdc');
 c.fillStyle='#100833b8';c.beginPath();c.roundRect(38,407,1124,144,28);c.fill();
 const gap=1080/post.numbers.length;
 post.numbers.forEach(([v,k],i)=>{text(k,71+i*gap,463,23,gap-20,'#d3bfff');text(v,71+i*gap,517,39,gap-24)});
 text('shutdwn.github.io/oracle/    ·    Free to play    ·    Simulated rewards',58,600,24,1080,'#d8cfff');
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
 if(!blob)throw Error('Unable to save image.');
 const file=new File([blob],'oracle-'+kind+'.png',{type:'image/png'});
 const {message,link}=post;
 return {canvas,file,native:navigator.canShare?.({files:[file]})||false,message,link,href:'https://twitter.com/intent/tweet?'+new URLSearchParams({text:message,url:link})};
}
