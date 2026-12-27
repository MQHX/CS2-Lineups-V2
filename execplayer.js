"use strict";
/* ============================================================
   CS2 LINEUPS — animated executes (shared by index.html and mobile.html)
   Plays the grenades of an execute on the radar, in order.
   ex.timing = { <lineupId>: { t: seconds, who: "J1" } }  (both optional)
   Real seconds are only shown when every grenade has one; otherwise the
   order is right but the spacing is a neutral one, and the page says so.
   ============================================================ */
const XP_TXT={
fr:{play:"Lecture",pause:"Pause",restart:"Revenir au début",step:"Grenade",
  noTime:"Temps non renseignés : l'ordre est bon, l'écart entre les grenades est neutre.",noWho:"Joueurs non renseignés.",fill:"Renseigner"},
en:{play:"Play",pause:"Pause",restart:"Back to start",step:"Grenade",
  noTime:"Timings not filled in: the order is right, the spacing between grenades is neutral.",noWho:"Players not filled in.",fill:"Fill in"}};
const xpHasTime=(ex,l)=>Number.isFinite(((ex.timing||{})[l.id]||{}).t);
const xpWho=(ex,l)=>((ex.timing||{})[l.id]||{}).who||"";

/* resume = {T,playing} of a previous player for the same execute */
function createExecPlayer({layer,box,ex,lineups,types,icons,lang,esc,onFill,onActive,resume,always}){
  const tx=k=>(XP_TXT[lang]||XP_TXT.en)[k];
  const items=ex.items.map(id=>lineups.find(l=>l.id===id)).filter(Boolean);
  if(!items.length)return null;
  const timed=items.every(l=>xpHasTime(ex,l)),FLY=1.2,GAP=1.6;
  const start=items.map((l,i)=>timed?ex.timing[l.id].t:i*GAP);
  const END=Math.max(...start)+FLY+1.4;
  const whos=[...new Set(items.map(l=>xpWho(ex,l)).filter(Boolean))];
  const allWho=items.every(l=>xpWho(ex,l));
  let T=resume?Math.min(resume.T,END):0,playing=false,raf=0,last=0,cur=-2;

  /* radar overlay */
  const ov=document.createElement("div");ov.className="xp-ov";
  ov.innerHTML=`<svg viewBox="0 0 100 100" preserveAspectRatio="none">${items.map(l=>`<line x1="${l.throw.x}" y1="${l.throw.y}" x2="${l.throw.x}" y2="${l.throw.y}" stroke="${types[l.type].color}"/>`).join("")}</svg>
    ${items.map((l,i)=>`<span class="xp-land ${l.type}" style="left:${l.land.x}%;top:${l.land.y}%"></span>`).join("")}
    ${items.map((l,i)=>`<span class="xp-from ${ex.side}" style="left:${l.throw.x}%;top:${l.throw.y}%">${esc((xpWho(ex,l)||String(i+1)).slice(0,3))}</span>`).join("")}
    ${items.map(l=>`<span class="xp-nade" style="color:${types[l.type].color}">${icons[l.type]}</span>`).join("")}`;
  layer.appendChild(ov);
  const lines=[...ov.querySelectorAll("line")],lands=[...ov.querySelectorAll(".xp-land")],
    froms=[...ov.querySelectorAll(".xp-from")],nades=[...ov.querySelectorAll(".xp-nade")];

  /* controls */
  box.innerHTML=`<div class="xp-ctl"><button class="xp-btn" data-x="play"></button><button class="xp-btn" data-x="restart" title="${tx("restart")}" aria-label="${tx("restart")}">⏮</button>
      <span class="xp-bar"><input type="range" min="0" max="${END}" step="0.01" aria-label="${tx("play")}">${start.map((s,i)=>`<i style="left:${s/END*100}%;background:${types[items[i].type].color}"></i>`).join("")}</span>
      <span class="xp-time"></span></div>
    <div class="xp-now"></div>
    ${whos.length?`<div class="xp-roles">${whos.map(w=>`<span><b>${esc(w)}</b> ${items.map((l,i)=>xpWho(ex,l)===w?`${i+1}. ${esc(l.name)}`:"").filter(Boolean).join(", ")}</span>`).join("")}</div>`:""}
    ${timed&&allWho?"":`<p class="xp-note">${[timed?"":tx("noTime"),allWho?"":tx("noWho")].filter(Boolean).join(" ")}${onFill?` <button data-x="fill">${tx("fill")}</button>`:""}</p>`}`;
  const bPlay=box.querySelector('[data-x=play]'),range=box.querySelector("input"),time=box.querySelector(".xp-time"),now=box.querySelector(".xp-now");

  function draw(){
    let active=-1;
    items.forEach((l,i)=>{
      const p=(T-start[i])/FLY,f=Math.max(0,Math.min(1,p)),on=p>=0;
      if(on&&(active<0||start[i]>=start[active]))active=i;
      const x=l.throw.x+(l.land.x-l.throw.x)*f,y=l.throw.y+(l.land.y-l.throw.y)*f;
      lines[i].setAttribute("x2",x);lines[i].setAttribute("y2",y);lines[i].style.opacity=on?(f<1?1:.45):0;
      nades[i].style.left=x+"%";nades[i].style.top=y+"%";nades[i].style.opacity=on&&f<1?1:0;
      froms[i].classList.toggle("on",on);
      const since=T-start[i]-FLY,burst=l.type==="flash"||l.type==="he";
      const g=since<0?0:Math.min(1,since/.35);
      lands[i].style.opacity=since<0?0:burst?Math.max(.3,1-since/.9):1;
      lands[i].style.transform=`translate(-50%,-50%) scale(${g})`;
    });
    range.value=T;
    const l=active>=0?items[active]:null;
    time.textContent=timed?T.toFixed(1).replace(".",lang==="fr"?",":".")+" s":`${active+1}/${items.length}`;
    if(active!==cur){cur=active;
      now.innerHTML=l?`<b>${active+1}.</b> ${esc(l.name)}${l.variant?` · ${esc(l.variant)}`:""}${xpWho(ex,l)?` <span>${esc(xpWho(ex,l))}</span>`:""}`:"&nbsp;";
      if(onActive)onActive(l?l.id:null);}
    bPlay.textContent=playing?"⏸ "+tx("pause"):"▶ "+tx("play");
    layer.classList.toggle("xp-on",!!always||playing||T>0);
  }
  function tick(ts){
    if(!playing)return;
    T+=Math.min(.1,(ts-last)/1000);last=ts;
    if(T>=END){T=END;playing=false;}
    draw();if(playing)raf=requestAnimationFrame(tick);
  }
  function play(){if(T>=END)T=0;playing=true;last=performance.now();draw();raf=requestAnimationFrame(tick);}
  function pause(){playing=false;cancelAnimationFrame(raf);draw();}
  bPlay.onclick=()=>playing?pause():play();
  box.querySelector('[data-x=restart]').onclick=()=>{T=0;pause();};
  range.oninput=()=>{T=+range.value;pause();};
  const fill=box.querySelector('[data-x=fill]');if(fill)fill.onclick=onFill;
  draw();if(resume&&resume.playing)play();
  return {id:ex.id,play,pause,get state(){return {T,playing};},
    destroy(){playing=false;cancelAnimationFrame(raf);ov.remove();layer.classList.remove("xp-on");}};
}
