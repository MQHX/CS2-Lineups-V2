"use strict";
/* ============================================================
   CS2 LINEUPS — radar view: fit to frame, zoom and pan
   Shared by index.html and mobile.html.
   `wrap`  = the visible frame, `layer` = a square holding the radar
   picture and everything placed on it in %. The layer is really
   resized (no CSS scale), so markers keep the same size on screen.
   ============================================================ */
function createMapView({wrap,layer,img,points,blocked,onChange,max=5,pad=24}){
  const FULL={x0:0,y0:0,x1:1,y1:1};
  let box=FULL,z=1,u=.5,v=.5,side=0;

  /* Drawn part of the radar (the picture has wide transparent borders) */
  function pictureBox(){
    try{
      const w=img.naturalWidth,h=img.naturalHeight;if(!w||!h)return FULL;
      const N=160,c=document.createElement("canvas");c.width=c.height=N;
      const s=N/Math.max(w,h),x=c.getContext("2d",{willReadFrequently:true});
      x.drawImage(img,(N-w*s)/2,(N-h*s)/2,w*s,h*s);
      const d=x.getImageData(0,0,N,N).data;
      let x0=N,y0=N,x1=-1,y1=-1;
      for(let j=0;j<N;j++)for(let i=0;i<N;i++)if(d[(j*N+i)*4+3]>25){
        if(i<x0)x0=i;if(i>x1)x1=i;if(j<y0)y0=j;if(j>y1)y1=j;}
      return x1<0?FULL:{x0:x0/N,y0:y0/N,x1:(x1+1)/N,y1:(y1+1)/N};
    }catch(e){return FULL;}
  }
  function measure(){
    box={...pictureBox()};
    (points?points():[]).forEach(p=>{
      if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y))return;
      box.x0=Math.min(box.x0,p.x/100);box.x1=Math.max(box.x1,p.x/100);
      box.y0=Math.min(box.y0,p.y/100);box.y1=Math.max(box.y1,p.y/100);
    });
  }
  function clampAxis(c,a,b,size){
    const half=size/2/side,m=pad/side;
    if((b-a)*side<=size-2*pad+.5)return (a+b)/2;
    return Math.max(a-m+half,Math.min(b+m-half,c));
  }
  function apply(){
    const W=wrap.clientWidth,H=wrap.clientHeight;if(!W||!H)return;
    side=Math.min((W-2*pad)/(box.x1-box.x0),(H-2*pad)/(box.y1-box.y0))*z;
    u=clampAxis(u,box.x0,box.x1,W);v=clampAxis(v,box.y0,box.y1,H);
    layer.style.width=layer.style.height=side+"px";
    layer.style.left=(W/2-u*side)+"px";layer.style.top=(H/2-v*side)+"px";
    layer.style.setProperty("--k",600/side);   // keeps trajectory lines at a constant thickness
    wrap.classList.toggle("zoomed",z>1.001);
    if(onChange)onChange(z);
  }
  /* Zoom while keeping the point under (cx,cy) in place */
  function zoomAt(f,cx,cy){
    const r=wrap.getBoundingClientRect(),W=wrap.clientWidth,H=wrap.clientHeight;
    const nz=Math.max(1,Math.min(max,z*f));if(nz===z||!side)return;
    const dx=cx===undefined?0:cx-r.left-W/2,dy=cy===undefined?0:cy-r.top-H/2;
    const px=u+dx/side,py=v+dy/side,ns=side*nz/z;
    u=px-dx/ns;v=py-dy/ns;z=nz;apply();
  }
  function reset(){z=1;u=v=.5;measure();apply();}

  wrap.addEventListener("wheel",e=>{
    if(z<=1&&e.deltaY>0)return;            // already fitted: let the page scroll
    e.preventDefault();
    const dy=e.deltaMode===1?e.deltaY*30:e.deltaY;
    zoomAt(Math.exp(-Math.max(-300,Math.min(300,dy))*.0018),e.clientX,e.clientY);
  },{passive:false});

  const down=new Map();let start=null,moved=false;
  wrap.addEventListener("pointerdown",e=>{
    if(!down.size)moved=false;
    if(e.pointerType==="mouse"&&e.button!==0)return;
    if(blocked&&blocked())return;
    // a finger on a marker may be the start of a pinch, a mouse press on it never pans
    if(e.pointerType==="mouse"&&e.target.closest("button,.mk-throw,.mk-cluster,.cluster-popup"))return;
    down.set(e.pointerId,{x:e.clientX,y:e.clientY});start={x:e.clientX,y:e.clientY};
  });
  window.addEventListener("pointermove",e=>{
    const p=down.get(e.pointerId);if(!p)return;
    if(down.size===2){
      const o=[...down.entries()].find(([id])=>id!==e.pointerId)[1];
      const d0=Math.hypot(p.x-o.x,p.y-o.y),d1=Math.hypot(e.clientX-o.x,e.clientY-o.y);
      moved=true;if(d0>0)zoomAt(d1/d0,(e.clientX+o.x)/2,(e.clientY+o.y)/2);
    }else if(down.size===1){
      if(!moved&&Math.hypot(e.clientX-start.x,e.clientY-start.y)<5)return;
      if(!moved){moved=true;wrap.classList.add("panning");}
      u-=(e.clientX-p.x)/side;v-=(e.clientY-p.y)/side;apply();
    }
    p.x=e.clientX;p.y=e.clientY;
  });
  const up=e=>{
    if(!down.delete(e.pointerId)||down.size)return;
    wrap.classList.remove("panning");
    if(moved)setTimeout(()=>{moved=false;},60);   // after the click that follows the release
  };
  window.addEventListener("pointerup",up);window.addEventListener("pointercancel",up);
  wrap.addEventListener("click",e=>{if(moved){moved=false;e.preventDefault();e.stopImmediatePropagation();}},true);

  img.addEventListener("load",()=>{measure();apply();});
  new ResizeObserver(apply).observe(wrap);
  if(img.complete&&img.naturalWidth)reset();

  // keep the "which variant?" popup inside the frame
  new MutationObserver(ms=>ms.forEach(m=>m.addedNodes.forEach(n=>{
    if(!n.classList||!n.classList.contains("cluster-popup"))return;
    const r=n.getBoundingClientRect(),w=wrap.getBoundingClientRect();
    const dx=Math.max(0,w.left+6-r.left)-Math.max(0,r.right-w.right+6);
    const dy=Math.min(0,Math.max(w.bottom-6-r.bottom,w.top+6-r.top));
    n.style.marginLeft=dx+"px";n.style.marginTop=dy+"px";
  }))).observe(layer,{childList:true,subtree:true});
  return {reset,zoomIn:()=>zoomAt(1.5),zoomOut:()=>zoomAt(1/1.5),get zoom(){return z;}};
}
