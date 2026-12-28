// Decorative halftone landscape. Its geometry is independent of the price data.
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
    const compact=width<650, step=compact?5:Math.max(6,Math.ceil(width/265));
    const t=phase, w=width,h=height;
    ctx.clearRect(0,0,w,h);
    const colors=dark?['#8586ff','#75beff','#ac99ff']:['#a179ff','#f260ac','#7240ed'];
    // Dots grow along the crest and taper into vertical trails.
    for(let col=0;col<=w/step;col++){
      const x=col*step,u=x/w,edge=Math.pow(Math.abs(2*u-1),compact?4:2);
      const z=u*tau, shift=Math.sin(z*2+t)*.06+Math.sin(z*4.5-t*.75)*.043;
      const ridge=.80-edge*.52+shift*(edge+.28);
      const strength=.5+.5*Math.sin(2*z+t*.6);
      const bank=.895-edge*.35+Math.sin(z*2.6-t*.8)*(.048+edge*.12);
      const tide=.96-edge*.32+Math.cos(z*3.4+t*.8)*(.075+edge*.08);
      for(let layer=0;layer<3;layer++){
        const line=[ridge,bank,tide][layer]*h;
        const fade=layer===0?h*.25:h*.12;
        ctx.fillStyle=colors[layer];
        ctx.globalAlpha=layer===0?.32+.27*strength:.86;
        ctx.beginPath();
        const bottom=layer===0?bank*h:layer===1?tide*h:h;
        for(let y=Math.max(0,Math.floor((line-fade)/step))*step;y<Math.min(h,bottom+step);y+=step){
          const depth=Math.min(1,Math.max(0,(y-line)/fade+1));
          const r=depth*depth*step*(layer===0?.39:.467);
          if(r<.34)continue;
          ctx.moveTo(x+r,y);ctx.arc(x,y,r,0,tau);
        }
        ctx.fill();
      }
      if(col%3===0&&edge>.19){
        const glow=Math.pow(.5+.5*Math.sin(38*z+t*1.6),3);
        ctx.fillStyle=dark?'#d0e9ff':'#fff';
        for(let j=0;j<8;j++){
          ctx.globalAlpha=glow*(1-j/8)*.85;
          ctx.fillRect(x-1,ridge*h-j*step*2.7,2,2+glow*8);
        }
      }
    }
    ctx.globalAlpha=1;
    // Small pixel stars pulse over the ridgelines.
    const stars=compact?[[.043,.49,1.2],[.945,.28,1.45],[.946,.66,1.2]]:
      [[.065,.46,2.3],[.183,.64,1.5],[.237,.265,1.1],[.79,.53,1.8],[.921,.34,2.4],[.964,.68,1.3]];
    for(const [x,y,r] of stars){
      const pulse=Math.sin(t*2+x*31);
      const p=r*(1+.11*pulse);
      ctx.save();ctx.translate(w*x,h*y+5*pulse);
      ctx.fillStyle=dark?'#dcfffa':'#341967';
      for(let i=-4;i<=4;i++){
        const half=[4,2,1,0,0][Math.abs(i)];
        ctx.fillRect((-half-.5)*p,(i-.5)*p,(half*2+1)*p,p+.4);
      }
      ctx.fillStyle=dark?'#84ffee':'#fff';ctx.fillRect(-p,-p,2*p,2*p);
      ctx.restore();
    }
  }
  function advance(ms){
    if(ms-last>=49){phase+=Math.min(ms-last,100)*.00044;last=ms;paint()}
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
