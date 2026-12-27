/* ============================================================
   IMMERSIVE AIM — training add-on (kept in its own file).
   The player is "put in position" inside the lineup's Aim screenshot,
   zoomed like in game, with the real crosshair erased. They look around
   with the mouse (pointer lock, like a FPS) and click where they would
   aim. The error is measured in degrees, like in game.
   Works with the existing data: the target is the centre of the Aim
   screenshot (where the in-game crosshair was). No data.json change.
   Later, a 360° panorama per lineup can plug into the same viewer.
   ============================================================ */
(function(){
"use strict";

/* ---------- tuning ---------- */
const OK_DEG=0.75;     // ≤ this: right on
const CLOSE_DEG=2;     // ≤ this: almost (counted as missed)
const ZOOM_DEF=0.9;    // picture size vs screen (1 = fills the screen); the wheel changes it
const ZOOM_KEY="cs2_aim_zoom";
let ZOOM=+localStorage.getItem(ZOOM_KEY)||ZOOM_DEF;
const SENS_KEY="cs2_aim_sens";

const TXT={
en:{go:"Get in position",goSub:"You are placed where you throw from. Look around with the mouse and click where you aim.",
  start:"Click to start",hint:"Mouse = look · Click = aim here · Shift = precise · Wheel = zoom · Esc = quit",
  touch:"Drag to look around, then press Aim",hintDrag:"Drag = look · Click = aim here · Shift = precise · Wheel = zoom · Esc = quit",shoot:"Aim here",sens:"Sensitivity",
  ok:"Spot on!",close:"Almost",miss:"Missed",off:"off by",show:"Show the right spot",cont:"Continue",retry:"Try again",
  done:"Your aim",redo:"Redo",second:"2nd try",immersive:"Immersive mode",classic:"Classic mode (4 screenshots)"},
fr:{go:"Se mettre en position",goSub:"Tu es placé à l'endroit du lancer. Regarde autour de toi à la souris et clique là où tu vises.",
  start:"Clique pour commencer",hint:"Souris = regarder · Clic = viser ici · Maj = précis · Molette = zoom · Échap = quitter",
  touch:"Glisse pour regarder, puis appuie sur Viser",hintDrag:"Glisser = regarder · Clic = viser ici · Maj = précis · Molette = zoom · Échap = quitter",shoot:"Viser ici",sens:"Sensibilité",
  ok:"Pile dessus !",close:"Presque",miss:"Raté",off:"écart",show:"Voir le bon point",cont:"Continuer",retry:"Réessayer",
  done:"Ta visée",redo:"Refaire",second:"2e essai",immersive:"Mode immersif",classic:"Mode classique (4 captures)"},
};
const T=k=>((TXT[typeof LANG!=="undefined"?LANG:"en"]||TXT.en)[k])||TXT.en[k];

/* ---------- image prep: erase the in-game crosshair at the centre ---------- */
const prepCache=new Map();
function prepImage(url){
  if(prepCache.has(url))return prepCache.get(url);
  const p=new Promise((res,rej)=>{
    const img=new Image();
    let triedPlain=false;
    img.crossOrigin="anonymous"; // lets us read the pixels even when the host serves images from elsewhere
    img.onload=()=>{
      const w=img.naturalWidth,h=img.naturalHeight;
      const cv=document.createElement("canvas");cv.width=w;cv.height=h;
      const g=cv.getContext("2d");g.drawImage(img,0,0);
      try{
      // replace the centre with the best-matching nearby patch (keeps the texture), feathered edges
      const r=Math.max(10,Math.round(h*0.012)),cx=Math.floor(w/2),cy=Math.floor(h/2),R=r+4,S=2*R+1;
      const get=(x,y)=>g.getImageData(x-R,y-R,S,S).data;
      const cen=get(cx,cy);
      const ring=(x,y)=>{const dd=Math.hypot(x-R,y-R);return dd>r&&dd<=R;};
      let best=null,bestScore=1e18;
      for(let k=0;k<16;k++){const a=k*Math.PI/8;for(const dist of [2.5,3.5,5]){
        const px=Math.round(cx+Math.cos(a)*dist*r),py=Math.round(cy+Math.sin(a)*dist*r);
        if(px-R<0||py-R<0||px+R>=w||py+R>=h)continue;
        const pd=get(px,py);let sc=0;
        for(let y=0;y<S;y++)for(let x=0;x<S;x++)if(ring(x,y)){const i=(y*S+x)*4;for(let c=0;c<3;c++){const e=pd[i+c]-cen[i+c];sc+=e*e;}}
        if(sc<bestScore){bestScore=sc;best=pd;}
      }}
      if(best){
        const out=g.getImageData(cx-R,cy-R,S,S),d=out.data;
        for(let y=0;y<S;y++)for(let x=0;x<S;x++){
          const dd=Math.hypot(x-R,y-R),t=dd<=r?1:dd>=R?0:1-(dd-r)/(R-r),i=(y*S+x)*4;
          for(let c=0;c<3;c++)d[i+c]=best[i+c]*t+cen[i+c]*(1-t);
        }
        g.putImageData(out,cx-R,cy-R);
      }
      }catch(e){
        // pixels can't be read (cross-origin host): hide the crosshair with a blurred disc instead
        const r=Math.max(12,Math.round(h*0.014)),cx=w/2,cy=h/2;
        g.save();g.beginPath();g.arc(cx,cy,r,0,7);g.clip();g.filter="blur("+Math.round(r*0.6)+"px)";
        g.drawImage(img,-3*r,0);g.restore();
      }
      res({canvas:cv,w,h});
    };
    img.onerror=()=>{
      if(!triedPlain){triedPlain=true;img.removeAttribute("crossorigin");img.src=url+(url.includes("?")?"&":"?")+"nocors=1";return;}
      prepCache.delete(url);rej(new Error("load"));
    };
    img.src=url;
  });
  prepCache.set(url,p);return p;
}

/* angle between the image centre and point (px,py), CS2 projection (fov 90 on a 4:3 basis) */
function angleErr(px,py,w,h){
  const f=(h/2)/0.75;
  const ax=Math.atan((px-w/2)/f),ay=Math.atan((py-h/2)/f);
  return Math.hypot(ax,ay)*180/Math.PI;
}

/* ---------- the full-screen viewer ---------- */
let V=null;
function openViewer(opts){ // opts:{url, hud(html), onDone(result)}
  closeViewer();
  const el=document.createElement("div");el.className="aimv";
  el.innerHTML=`<canvas></canvas>
    <div class="aimv-vig"></div>
    <div class="aimv-x"><i></i><i></i><i></i><i></i></div>
    <div class="aimv-hud">${opts.hud||""}</div>
    <button class="aimv-close" title="Esc">✕</button>
    <div class="aimv-hint">${T("hint")}</div>
    <div class="aimv-sens"><label>${T("sens")} <input type="range" min="0.2" max="3" step="0.05"></label><b></b></div>
    <button class="aimv-shoot">${T("shoot")}</button>
    <div class="aimv-start"><div><b>${T("start")}</b><span>${T("hint")}</span></div></div>
    <div class="aimv-res"></div>
    <div class="aimv-load"><span></span></div>`;
  document.body.appendChild(el);document.body.classList.add("aimv-open");
  const cv=el.querySelector("canvas"),g=cv.getContext("2d");
  const touch=matchMedia("(pointer:coarse)").matches;
  if(touch)el.classList.add("touch");
  V={el,cv,g,opts,img:null,cx:0,cy:0,z:1,shot:null,state:"load",locked:false,raf:0,anim:null};
  const sens=el.querySelector(".aimv-sens input"),sensOut=el.querySelector(".aimv-sens b");
  sens.value=localStorage.getItem(SENS_KEY)||"1";sensOut.textContent=(+sens.value).toFixed(2);
  sens.oninput=()=>{localStorage.setItem(SENS_KEY,sens.value);sensOut.textContent=(+sens.value).toFixed(2);};
  sens.onmousedown=sens.onclick=e=>e.stopPropagation();
  el.querySelector(".aimv-close").onclick=e=>{e.stopPropagation();closeViewer();};

  const resize=()=>{
    const dpr=Math.min(2,devicePixelRatio||1);
    cv.width=innerWidth*dpr;cv.height=innerHeight*dpr;cv.style.width=innerWidth+"px";cv.style.height=innerHeight+"px";
    g.setTransform(dpr,0,0,dpr,0,0);
    if(V.img)V.z=ZOOM*Math.max(innerWidth/V.img.w,innerHeight/V.img.h);
    draw();
  };
  V.resize=resize;addEventListener("resize",resize);

  prepImage(opts.url).then(img=>{
    if(!V||V.el!==el)return;
    V.img=img;el.querySelector(".aimv-load").remove();
    resize();startRound();
  }).catch(()=>{const l=el.querySelector(".aimv-load");if(l)l.innerHTML='<b style="color:#fff;font-family:var(--mono,monospace)">⚠ image introuvable — Échap pour quitter</b>';});

  // input
  const look=(dx,dy,precise)=>{
    if(!V.img||V.state!=="aim")return;
    const s=(+sens.value)*(precise?0.25:1)/V.z;
    V.cx+=dx*s;V.cy+=dy*s;clampView();
    draw();
  };
  el.addEventListener("wheel",e=>{
    if(!V.img)return;e.preventDefault();
    ZOOM=Math.min(1.6,Math.max(0.6,ZOOM*(e.deltaY<0?1.08:1/1.08)));localStorage.setItem(ZOOM_KEY,ZOOM.toFixed(3));
    V.z=ZOOM*Math.max(innerWidth/V.img.w,innerHeight/V.img.h);clampView();draw();
  },{passive:false});
  V.onMove=e=>{if(V.locked)look(e.movementX,e.movementY,e.shiftKey);};
  document.addEventListener("mousemove",V.onMove);
  V.onLock=()=>{V.locked=document.pointerLockElement===el;el.classList.toggle("locked",V.locked);
    if(!V.locked&&V.state==="aim")el.classList.add("paused");else el.classList.remove("paused");};
  document.addEventListener("pointerlockchange",V.onLock);
  el.addEventListener("mousedown",e=>{
    if(e.button!==0||touch)return;
    if(e.target.closest(".aimv-res,.aimv-sens,.aimv-close"))return;
    if(V.state!=="aim")return;
    if(V.noLock)return; // handled by the drag code below
    if(!V.locked){lock();return;}
    shoot();
  });
  // drag to look (touch, or mouse when pointer lock is refused)
  let drag=null;
  el.addEventListener("pointerdown",e=>{
    if(e.pointerType==="mouse"&&!touch&&!V.noLock)return;
    if(e.pointerType==="mouse"&&e.button!==0)return;
    if(e.target.closest("button,.aimv-sens,.aimv-res"))return;
    drag={x:e.clientX,y:e.clientY,moved:0,mouse:e.pointerType==="mouse"};try{el.setPointerCapture(e.pointerId);}catch(_){}});
  el.addEventListener("pointermove",e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.moved+=Math.abs(dx)+Math.abs(dy);
    look(-dx,-dy,e.shiftKey);drag.x=e.clientX;drag.y=e.clientY;});
  el.addEventListener("pointerup",()=>{
    // without mouse capture: a simple click (no drag) = aim here
    if(drag&&drag.mouse&&V.noLock&&drag.moved<5&&V.state==="aim")shoot();
    drag=null;});
  V.onLockErr=()=>noLockMode();
  document.addEventListener("pointerlockerror",V.onLockErr);
  el.querySelector(".aimv-shoot").onclick=e=>{e.stopPropagation();if(V.state==="aim")shoot();};
  V.onKey=e=>{
    if(e.key==="Escape"){if(!V.locked){e.preventDefault();closeViewer();}return;}
    if(V.state==="done"&&(e.key==="Enter"||e.key===" ")){e.preventDefault();e.stopImmediatePropagation();finish();}
  };
  document.addEventListener("keydown",V.onKey,true);
}
/* some browsers (e.g. embedded ones) refuse to capture the mouse: switch to "drag to look" */
function noLockMode(){
  if(!V||V.noLock)return;
  V.noLock=true;V.el.classList.add("nolock");V.el.classList.remove("paused");
  V.el.querySelector(".aimv-hint").textContent=T("hintDrag");
}
function lock(){
  if(!V||V.noLock)return;
  clearTimeout(V.lockT);V.lockT=setTimeout(()=>{if(V&&!V.locked&&V.state==="aim")noLockMode();},500);
  const plain=()=>{try{const q=V&&V.el.requestPointerLock();if(q&&q.catch)q.catch(()=>noLockMode());}catch(_){noLockMode();}};
  try{const p=V.el.requestPointerLock({unadjustedMovement:true});if(p&&p.catch)p.catch(plain);}
  catch(e){plain();}
}
/* how far the view centre may move from the picture's centre (image px): the right spot stays on screen-ish */
function limits(){return [Math.max(V.img.w/2-innerWidth/V.z*0.45,innerWidth/V.z*0.22),Math.max(V.img.h/2-innerHeight/V.z*0.45,innerHeight/V.z*0.22)];}
function clampView(){
  const [lx,ly]=limits(),{w,h}=V.img;
  V.cx=Math.min(w/2+lx,Math.max(w/2-lx,V.cx));V.cy=Math.min(h/2+ly,Math.max(h/2-ly,V.cy));
}
function startRound(){
  const {w,h}=V.img,[lx,ly]=limits();
  // start looking somewhere else, in a random direction
  const a=Math.random()*Math.PI*2,k=0.55+Math.random()*0.45;
  V.cx=w/2+Math.cos(a)*k*lx;V.cy=h/2+Math.sin(a)*k*ly;
  V.shot=null;V.state="aim";
  V.el.classList.remove("done");V.el.querySelector(".aimv-res").innerHTML="";
  V.el.classList.toggle("paused",!V.locked&&!V.el.classList.contains("touch")&&!V.noLock);
  draw();
}
function shoot(){
  const {w,h}=V.img;
  const err=angleErr(V.cx,V.cy,w,h);
  V.shot={x:V.cx,y:V.cy,err,ok:err<=OK_DEG,close:err>OK_DEG&&err<=CLOSE_DEG};
  V.state="done";
  if(document.pointerLockElement)document.exitPointerLock();
  V.el.classList.add("done");V.el.classList.remove("paused");
  const s=V.shot,cls=s.ok?"ok":s.close?"mid":"ko";
  V.el.querySelector(".aimv-res").innerHTML=`<div class="aimv-card ${cls}">
    <div class="v">${s.ok?"✓ "+T("ok"):s.close?"◐ "+T("close"):"✗ "+T("miss")}</div>
    <div class="e">${T("off")} <b>${s.err.toFixed(2)}°</b></div>
    <div class="a"><button class="btn btn-amber" data-k="cont">${T("cont")} ↵</button>
      <button class="btn btn-ghost btn-sm" data-k="retry">${T("retry")}</button></div></div>`;
  V.el.querySelector('[data-k="cont"]').onclick=e=>{e.stopPropagation();finish();};
  V.el.querySelector('[data-k="retry"]').onclick=e=>{e.stopPropagation();V.retried=true;startRound();lock();};
  // glide the view to show both your point and the right one
  const from={x:V.cx,y:V.cy},to={x:(V.cx+w/2)/2,y:(V.cy+h/2)/2},t0=performance.now();
  cancelAnimationFrame(V.raf);
  const step=now=>{const t=Math.min(1,(now-t0)/600),e=1-Math.pow(1-t,3);
    V.cx=from.x+(to.x-from.x)*e;V.cy=from.y+(to.y-from.y)*e;draw();if(t<1)V.raf=requestAnimationFrame(step);};
  V.raf=requestAnimationFrame(step);
}
function finish(){
  if(!V)return;
  const s=V.shot,cb=V.opts.onDone,retried=!!V.retried;
  closeViewer();
  if(cb&&s)cb({err:s.err,ok:s.ok&&!retried,close:s.close,retried});
}
function draw(){
  if(!V)return;
  const {g}=V,W=innerWidth,H=innerHeight;
  g.fillStyle="#07090c";g.fillRect(0,0,W,H);
  if(!V.img)return;
  const z=V.z,ox=W/2-V.cx*z,oy=H/2-V.cy*z;
  g.imageSmoothingQuality="high";
  g.drawImage(V.img.canvas,ox,oy,V.img.w*z,V.img.h*z);
  // fade the edges of the picture into the dark ("out of view")
  const fade=60;
  const edge=(x,y,w,h,x0,y0,x1,y1)=>{const gr=g.createLinearGradient(x0,y0,x1,y1);gr.addColorStop(0,"rgba(7,9,12,1)");gr.addColorStop(1,"rgba(7,9,12,0)");g.fillStyle=gr;g.fillRect(x,y,w,h);};
  const iw=V.img.w*z,ih=V.img.h*z;
  edge(ox,oy,iw,fade,0,oy,0,oy+fade);
  edge(ox,oy+ih-fade,iw,fade,0,oy+ih,0,oy+ih-fade);
  edge(ox,oy,fade,ih,ox,0,ox+fade,0);
  edge(ox+iw-fade,oy,fade,ih,ox+iw,0,ox+iw-fade,0);
  if(V.state==="done"&&V.shot){
    const tx=ox+V.img.w/2*z,ty=oy+V.img.h/2*z,sx=ox+V.shot.x*z,sy=oy+V.shot.y*z;
    const col=V.shot.ok?"#3ddc84":V.shot.close?"#f5b83d":"#ff5a5a";
    g.setLineDash([5,5]);g.strokeStyle="rgba(255,255,255,.7)";g.lineWidth=1.5;
    g.beginPath();g.moveTo(sx,sy);g.lineTo(tx,ty);g.stroke();g.setLineDash([]);
    // tolerance ring around the right spot (OK_DEG)
    const f=(V.img.h/2)/0.75,rr=Math.tan(OK_DEG*Math.PI/180)*f*z;
    g.strokeStyle="#3ddc84";g.lineWidth=2;g.beginPath();g.arc(tx,ty,Math.max(rr,6),0,7);g.stroke();
    g.fillStyle="#3ddc84";g.beginPath();g.arc(tx,ty,3,0,7);g.fill();
    g.strokeStyle=col;g.lineWidth=2.5;
    g.beginPath();g.moveTo(sx-8,sy-8);g.lineTo(sx+8,sy+8);g.moveTo(sx+8,sy-8);g.lineTo(sx-8,sy+8);g.stroke();
  }
}
function closeViewer(){
  if(!V)return;
  cancelAnimationFrame(V.raf);
  if(document.pointerLockElement)document.exitPointerLock();
  removeEventListener("resize",V.resize);
  document.removeEventListener("mousemove",V.onMove);
  document.removeEventListener("pointerlockchange",V.onLock);
  document.removeEventListener("pointerlockerror",V.onLockErr);clearTimeout(V.lockT);
  document.removeEventListener("keydown",V.onKey,true);
  V.el.remove();document.body.classList.remove("aimv-open");V=null;
}
window.AimView={open:openViewer,close:closeViewer,prepImage,angleErr};

/* ============================================================
   Hook into the training mode of index.html (if present):
   the "Where do you aim?" question becomes the immersive viewer.
   The throw question and everything else stay as they are.
   ============================================================ */
if(typeof trDeal!=="function"||typeof tr==="undefined")return;
const IM_KEY="cs2_aim_classic";
let classic=localStorage.getItem(IM_KEY)==="1";

const _deal=trDeal;
trDeal=function(){
  _deal();
  tr.im=null;
  if(classic||!tr.cur)return;
  const aim=trAimOf(tr.cur);if(!aim)return;
  tr.im={url:aim.url,res:null};
  // two fake choices so the existing scoring works: 0 = hit, 1 = miss
  tr.aimChoices=[{id:tr.cur.id,url:aim.url},{id:"__miss__",url:aim.url}];
  prepImage(aim.url).catch(()=>{}); // preload while the player reads the card
};

function imCardHTML(){
  const r=tr.im.res;
  if(!r)return `<div class="aim-im"><button class="aim-go" id="aim-go">
      <span class="ic">🎯</span><span><b>${T("go")}</b><small>${T("goSub")}</small></span><kbd>↵</kbd></button>
      <button class="aim-classic" id="aim-classic">${T("classic")}</button></div>`;
  const cls=r.ok?"ok":r.close?"mid":"ko";
  return `<div class="aim-im"><div class="aim-score ${cls}">
      <span>${T("done")}</span><b>${r.ok?"✓ "+T("ok"):r.close?"◐ "+T("close"):"✗ "+T("miss")}</b>
      <em>${T("off")} ${r.err.toFixed(2)}°${r.retried?" · "+T("second"):""}</em></div></div>`;
}
const _wire=trWireGame;
trWireGame=function(){
  _wire();
  if(!tr.im){
    const b=document.querySelector("#train .tr-aims");
    if(classic&&b&&!tr.revealed&&trAimOf(tr.cur)){const x=document.createElement("button");x.className="aim-classic";x.textContent="🎯 "+T("immersive");
      x.onclick=()=>{classic=false;localStorage.removeItem(IM_KEY);trDeal();renderTraining();};b.after(x);}
    return;
  }
  const box=document.querySelector("#train .tr-aims");if(!box)return;
  box.outerHTML=imCardHTML();
  const go=document.getElementById("aim-go");if(go)go.onclick=launch;
  const cl=document.getElementById("aim-classic");if(cl)cl.onclick=()=>{classic=true;localStorage.setItem(IM_KEY,"1");trDeal();renderTraining();};
};
function hudHTML(){
  const l=tr.cur,ty=(typeof TYPES!=="undefined"&&TYPES[l.type])||{label:l.type,color:"#fff"};
  const th=l.throw||{},ld=l.land||{};
  return `<div class="aimv-name"><span style="color:${ty.color}">${(typeof ICONS!=="undefined"&&ICONS[l.type])||""}</span>${esc(ty.label)} ${esc(l.name)}
      <small>${esc(l.side||"")}${l.variant?" · "+esc(l.variant):""}</small></div>
    <div class="aimv-radar"><img src="maps/${tr.map}.png" alt="">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none"><line x1="${th.x}" y1="${th.y}" x2="${ld.x}" y2="${ld.y}" stroke="${ty.color}" stroke-width=".8" stroke-dasharray="2 1.6"/></svg>
      <span class="me" style="left:${th.x}%;top:${th.y}%"></span><span class="land" style="left:${ld.x}%;top:${ld.y}%;background:${ty.color}"></span></div>`;
}
function launch(){
  if(!tr.im||tr.revealed)return;
  openViewer({url:tr.im.url,hud:hudHTML(),onDone:r=>{
    tr.im.res=r;
    trPick("aim",r.ok?0:1);
  }});
  // pointer lock needs this click: ask for it right away
  if(!matchMedia("(pointer:coarse)").matches)lock();
}
// Enter opens the viewer; 1-4 go to the throw question while the aim is pending
document.addEventListener("keydown",e=>{
  if(V||!tr.open||!tr.cur||!tr.im||tr.im.res||tr.revealed)return;
  if(e.target&&/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key==="Enter"){e.preventDefault();e.stopImmediatePropagation();launch();return;}
  const n=["1","2","3","4"].indexOf(e.key);
  if(n>=0){e.preventDefault();e.stopImmediatePropagation();trPick("tech",n);}
},true);
})();
