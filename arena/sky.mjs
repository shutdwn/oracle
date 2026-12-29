// Decorative orbits, independent of the price data.
export function landscape(canvas) {
  if(!canvas?.getContext)return;
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let width=0,height=0,visible=false,frame=0,last=-100,phase=0;
  const tau=2*Math.PI;

  function paint(){
    if(!width||!height)return;
    const dark=document.documentElement.dataset.theme==='dark';
    const w=width,h=height,t=phase,small=w<760;
    ctx.clearRect(0,0,w,h);
    ctx.save();
    for(let i=1;i<=(small?52:158);i++){
      const x=(i*0.61803399%1)*w,y=((i*i*0.723573)%1)*h;
      if(Math.abs(x-w/2)<Math.min(w*.31,295)&&y<h*.75)continue;
      ctx.globalAlpha=(dark ? .37:.30)+.17*Math.sin(i+t*2);
      ctx.fillStyle=dark?'#d7d1ff':'#6741c3';
      const r=i%5===0?2:1;
      ctx.fillRect(x,y,r,r);
      if(i%13===0){ctx.fillRect(x-3,y,7,1);ctx.fillRect(x,y-3,1,7)}
    }
    for(const direction of [1,-1]){
      ctx.save();
      ctx.translate(direction===1?0:w,0);
      ctx.scale(direction,1);
      const n=small?6:13,span=w*.49;
      const grad=ctx.createLinearGradient(0,0,span,0);
      grad.addColorStop(0,dark?'#5440a5':'#ac8bea');
      grad.addColorStop(.29,direction===1?(dark?'#9c5dff':'#6630fa'):(dark?'#7064ff':'#8562ed'));
      grad.addColorStop(.8,direction===1?'#fe70ce':'#56d6ff');
      grad.addColorStop(1,'transparent');
      for(let i=0;i<n;i++){
        const z=i/(n-1),s=Math.sin(t*.42+z*2+direction)*9;
        const y0=h*(.11+.53*z),y1=h*(.53+.23*z)+s;
        const x1=span*(.13+.08*z),x2=span*(.66-.14*z);
        const y2=h*(.18+.20*z)-s,y3=h*(.83+.23*z);
        ctx.globalAlpha=(small ? .35:.42)*(1-z*.69);
        ctx.lineWidth=.93;
        ctx.strokeStyle=grad;
        ctx.beginPath();
        ctx.moveTo(-1,y0);
        ctx.bezierCurveTo(x1,y1,x2,y2,span,y3);
        ctx.stroke();
        if(i%3)continue;
        const f=(t*.08+i*.213+direction*2.19+3)%1,q=1-f;
        const x=3*q*q*f*x1+3*q*f*f*x2+f*f*f*span;
        const y=q*q*q*y0+3*q*q*f*y1+3*q*f*f*y2+f*f*f*y3;
        ctx.globalAlpha=.81*Math.sin(f*Math.PI);
        ctx.fillStyle=dark?'#f6f1ff':'#573b9c';
        ctx.shadowColor=direction===1?'#cb8aff':'#92b7ff';ctx.shadowBlur=9;
        ctx.beginPath();ctx.arc(x,y,i===0?2.4:1.8,0,tau);ctx.fill();
        ctx.shadowBlur=0;
      }
      ctx.restore();
    }
    ctx.restore();
  }
  function advance(ms){
    if(ms-last>=45){phase+=Math.min(ms-last,100)*.00044;last=ms;paint()}
    frame=requestAnimationFrame(advance);
  }
  function sync(){
    cancelAnimationFrame(frame);
    if(!visible||document.hidden)return;
    paint();
    if(!reduced.matches)frame=requestAnimationFrame(advance);
  }
  new ResizeObserver(()=>{
    const scale=Math.min(devicePixelRatio||1,2);
    width=canvas.clientWidth;height=canvas.clientHeight;
    canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
    ctx.setTransform(scale,0,0,scale,0,0);
    sync();
  }).observe(canvas);
  new IntersectionObserver(([e])=>{visible=e.isIntersecting;sync()}).observe(canvas);
  new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  reduced.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
}
