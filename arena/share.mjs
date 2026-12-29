import {rank,fmt,modes} from './model.mjs';
export async function shareCard(p,win,link){
 const canvas=document.createElement('canvas');
 canvas.width=1200;canvas.height=630;
 const c=canvas.getContext('2d');
 const g=c.createLinearGradient(0,0,1200,630);
 const palettes=[['#2b106a','#7327e9','#9952fb'],['#60104f','#c94740','#ce770f'],['#062943','#007478','#08716a'],['#49186b','#992da5','#9b42da'],['#1c176a','#3051b2','#057c80'],['#6d195a','#ac2464','#bc5158'],['#100f24','#252054','#5641a1']];
 const colors=palettes[p.look&&p.look%5===0?p.look/5:0];
 g.addColorStop(0,colors[0]);g.addColorStop(.75,colors[1]);g.addColorStop(1,colors[2]);
 c.fillStyle=g;c.fillRect(0,0,1200,630);
 const text=(s,x,y,n,col='#ffffff',max=1080)=>{
  c.font='800 '+n+'px system-ui,sans-serif';c.fillStyle=col;c.fillText(s,x,y,max);
 };
 const img=new Image();img.src=new URL('./orbi.png',import.meta.url).href;
 await img.decode();
 const h=win?.series?352:386,w=h*img.naturalWidth/img.naturalHeight;
 c.drawImage(img,937-w/2,10,w,h);
 text('oracle.',65,86,54);text('SEASON ZERO',280,80,26,'#6bffda');
 text('@'+p.alias,65,192,44,'#dbc9ff',600);
 const result=win?.series?win.series+'  +'+win.xp+' XP':win?modes[win.mode].name+' · '+win.asset+'  +'+win.xp+' XP':rank(p.points).name+' · '+fmt(p.points)+' XP';
 text(win?'Correct prediction!':'My Oracle rank',65,274,58);
 text(result,65,352,48,'#70ffda',660);
 if(win?.series)text(win.question,65,393,24,'#ffffff',1040);
 c.fillStyle='#ffffff24';c.fillRect(65,409,1070,2);
 [[rank(p.points).name,'RANK'],['#'+p.position,'GLOBAL'],[p.played?Math.round(100*p.wins/p.played)+'%':'—','ACCURACY'],[p.best,'BEST STREAK']].forEach(([n,label],i)=>{
   text(label,65+280*i,473,21,'#ddccff');text(String(n),65+280*i,528,41);
 });
 text('shutdwn.github.io/oracle/  ·  Free to play  ·  Simulated rewards',65,592,23,'#ecdfff');
 const file=new File([await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))],'oracle-season-zero.png',{type:'image/png'});
 const message=(win?.series?'Correct call on '+win.series+'! +'+win.xp+' XP.':win?'I called '+win.asset+' correctly in Oracle’s '+modes[win.mode].name+' round! +'+win.xp+' XP.':'I’m a '+rank(p.points).name+' on Oracle.')+
   ' Season Zero · '+fmt(p.points)+' XP · #'+p.position+' worldwide. Play with me on @oracletechsol';
 const href='https://twitter.com/intent/tweet?'+new URLSearchParams({text:message,url:link});
 return {canvas,file,native:navigator.canShare?.({files:[file]})||false,message,link,href};
}
export function saveCard({file}){
 const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=file.name;
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
export function shareImage({file,message,link}){
 return navigator.share({files:[file],text:message+' '+link});
}
