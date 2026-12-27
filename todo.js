"use strict";
/* ============================================================
   CS2 LINEUPS — "À compléter" page (editor)
   Routes: #todo  ·  #todo/<map>  ·  #todo/gaps
   Lists what is missing on each lineup and lets the owner fill it
   quickly: paste getpos, Enter, next. Nothing is ever pre-filled:
   setpos, technique and tips only come from what is typed here.
   Loaded after the main script.
   ============================================================ */
const TD_I18N={
fr:{btn:"À compléter",title:"À compléter",sub:"Ce qui manque à tes lineups. Colle ton getpos, Entrée, et tu passes au suivant.",
  fill:"Compléter",gaps:"Trous par map",allMaps:"Toutes",
  k_setpos:"Setpos",k_aim:"Visée",k_tech:"Technique",k_tips:"Conseils",
  empty:"Rien à compléter ici.",done:"Série terminée.",doneSub:"Les modifications sont dans ce navigateur : clique sur « Publier » en haut pour les mettre en ligne.",restart:"Revoir ce qui reste",
  spHint:"En jeu, sur un serveur local (sv_cheats 1) : place-toi, vise, tape getpos dans la console et colle ici la ligne obtenue.",
  spBad:"Ce n'est pas un getpos : il faut une ligne du type « setpos x y z;setang p y r ».",
  spNoAng:"La direction (setang) manque : le site ne saura pas où viser. Appuie encore sur Entrée pour garder quand même.",
  spDup:"Même position que « {n} ». As-tu bien refait getpos ? Appuie encore sur Entrée pour garder quand même.",
  spOk:"Position reconnue",tipsPh:"Un conseil par ligne (facultatif)",save:"Enregistrer et suivant",skip:"Passer",prev:"Précédent",
  open:"Ouvrir la fiche complète",openHint:"(ajouter une image, déplacer le point…)",
  what:"Que montre ce visuel ?",stand:"La position",aim:"La visée",both:"Les deux",noAim:"Aucune image de visée. Ajoute-la depuis la fiche complète.",
  saved:"Enregistré",of:"sur",left:"restants",map:"Map",total:"Total",soon:"Bientôt",
  few:"{t} : seulement {n} au total",noSide:"Aucun lineup {s}",strOnly:"Stratégies seulement sur",strNone:"Aucune stratégie",
  gapsSub:"Une case rouge = rien sur cette map. Les quatre dernières colonnes comptent les lineups déjà complets."},
en:{btn:"To complete",title:"To complete",sub:"What your lineups are missing. Paste your getpos, press Enter, on to the next one.",
  fill:"Fill in",gaps:"Gaps by map",allMaps:"All",
  k_setpos:"Setpos",k_aim:"Aim",k_tech:"Technique",k_tips:"Tips",
  empty:"Nothing to complete here.",done:"All done for this run.",doneSub:"Your changes are in this browser: click “Publish” at the top to put them online.",restart:"Review what is left",
  spHint:"In game, on a local server (sv_cheats 1): stand on the spot, aim, type getpos in the console and paste the line here.",
  spBad:"This is not a getpos: it should look like “setpos x y z;setang p y r”.",
  spNoAng:"The direction (setang) is missing, so the aim is unknown. Press Enter again to keep it anyway.",
  spDup:"Same position as “{n}”. Did you run getpos again? Press Enter again to keep it anyway.",
  spOk:"Position recognised",tipsPh:"One tip per line (optional)",save:"Save and next",skip:"Skip",prev:"Previous",
  open:"Open the full card",openHint:"(add a picture, move the point…)",
  what:"What does this show?",stand:"The position",aim:"The aim",both:"Both",noAim:"No aim picture. Add it from the full card.",
  saved:"Saved",of:"of",left:"left",map:"Map",total:"Total",soon:"Coming soon",
  few:"{t}: only {n} in total",noSide:"No {s} lineup",strOnly:"Strategies only on",strNone:"No strategies",
  gapsSub:"A red cell means nothing on that map. The last four columns count the lineups that are already complete."}};
const td=k=>(TD_I18N[LANG]||TD_I18N.en)[k]??k;

const TD_KINDS=["setpos","aim","tech","tips"];
const tdHasAim=l=>(l.media||[]).some(m=>/aim/i.test(m.label||""));
const TD_MISSING={
  setpos:l=>!l.setpos,
  aim:l=>!tdHasAim(l),
  tech:l=>!l.technique,
  tips:l=>!(l.tips||[]).length,
};
const tdS={open:false,view:"fill",map:"",kind:"setpos",queue:[],pos:0,confirm:""};

const tdMapsOf=()=>MAPS.filter(m=>mapHasLineups(m.id)&&(!tdS.map||m.id===tdS.map));
function tdCount(kind,mapId){
  return MAPS.filter(m=>!mapId||m.id===mapId).reduce((n,m)=>n+((state.db.maps[m.id]||{}).lineups||[]).filter(TD_MISSING[kind]).length,0);
}
function tdBuildQueue(){
  tdS.queue=tdMapsOf().flatMap(m=>state.db.maps[m.id].lineups.filter(TD_MISSING[tdS.kind]).map(l=>({map:m.id,id:l.id})));
  tdS.pos=0;tdS.confirm="";
}
const tdItem=q=>q&&(state.db.maps[q.map]||{lineups:[]}).lineups.find(l=>l.id===q.id);

/* Reads the console output of getpos, whatever is around it. */
function tdParseGetpos(v){
  const n="(-?\\d+(?:\\.\\d+)?)",s=String(v||"");
  const p=s.match(new RegExp(`setpos(?:_exact)?\\s+${n}\\s+${n}\\s+${n}`,"i"));if(!p)return null;
  const a=s.match(new RegExp(`setang(?:_exact)?\\s+${n}\\s+${n}(?:\\s+${n})?`,"i"));
  return {text:`setpos ${p[1]} ${p[2]} ${p[3]}`+(a?`;setang ${a[1]} ${a[2]} ${a[3]||"0"}`:""),hasAng:!!a};
}

/* ---------------- open / close ---------------- */
function openTodo(arg,push=true){
  hideTraining();
  tdS.open=true;state.map=null;resetSelections();state.editMode=false;
  document.body.classList.add("todo");document.body.classList.remove("editmode");
  $("#btn-home").style.display="";$("#btn-edit").style.display="none";
  tdS.view=arg==="gaps"?"gaps":"fill";
  if(arg!=="gaps")tdS.map=MAPS.some(m=>m.id===arg)?arg:"";
  if(push){const h="#todo"+(arg?"/"+arg:"");if(location.hash!==h)history.pushState(null,"",h);}
  tdBuildQueue();renderTodo();window.scrollTo(0,0);
}
function hideTodo(){if(!tdS.open)return;tdS.open=false;document.body.classList.remove("todo");}

/* ---------------- render ---------------- */
function renderTodo(focus=true){
  const root=$("#todo");if(!root||!tdS.open)return;
  $("#hdr-map").textContent=td("title");
  root.innerHTML=`<div class="tr-head"><div><h1 class="tr-title">${esc(td("title"))}</h1><p class="tr-sub">${esc(td("sub"))}</p></div>
      <div class="modeswitch td-views">
        <button data-view="fill" class="${tdS.view==="fill"?"on":""}">${esc(td("fill"))}</button>
        <button data-view="gaps" class="${tdS.view==="gaps"?"on":""}">${esc(td("gaps"))}</button></div></div>
    ${tdS.view==="gaps"?tdGapsHTML():tdFillHTML()}`;
  root.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>openTodo(b.dataset.view==="gaps"?"gaps":tdS.map));
  if(tdS.view==="gaps")root.querySelectorAll("[data-gomap]").forEach(b=>b.onclick=()=>openTodo(b.dataset.gomap));
  else tdWire(root,focus);
}

function tdFillHTML(){
  const maps=[{id:"",name:td("allMaps")},...MAPS.filter(m=>mapHasLineups(m.id))];
  const cur=tdItem(tdS.queue[tdS.pos]);
  const left=tdS.queue.filter(q=>{const l=tdItem(q);return l&&TD_MISSING[tdS.kind](l);}).length;
  let last="";
  return `<div class="tr-filters td-kinds">${TD_KINDS.map(k=>`<button class="tr-chip ${tdS.kind===k?"on":""}" data-kind="${k}">${esc(td("k_"+k))} <b>${tdCount(k,tdS.map)}</b></button>`).join("")}</div>
  <div class="tr-filters">${maps.map(m=>`<button class="tr-chip ${tdS.map===m.id?"on":""}" data-tmap="${m.id}">${esc(m.name)} <b>${tdCount(tdS.kind,m.id)}</b></button>`).join("")}</div>
  ${!tdS.queue.length?`<div class="td-end">${esc(td("empty"))}</div>`:`<div class="td-grid">
    <aside class="td-list"><div class="rail-h">${left} ${esc(td("left"))}</div>${tdS.queue.map((q,i)=>{
      const l=tdItem(q);if(!l)return"";
      const head=q.map!==last?`<div class="td-maph">${esc(qtMapName(q.map))}</div>`:"";last=q.map;
      const ok=!TD_MISSING[tdS.kind](l);
      return `${head}<button class="lu-row ${i===tdS.pos?"on":""} ${ok?"ok":""}" data-pos="${i}">
        <span class="ic" style="color:${TYPES[l.type].color}">${ICONS[l.type]}</span><span class="nm">${esc(l.name)}</span>
        <span class="vr">${ok?"✓":esc(l.variant||l.side)}</span></button>`;}).join("")}</aside>
    ${cur?tdCardHTML(tdS.queue[tdS.pos],cur):`<div class="td-end"><div class="big">${esc(td("done"))}</div><p>${esc(td("doneSub"))}</p>
      ${left?`<button class="btn btn-amber" id="td-restart">${esc(td("restart"))} (${left})</button>`:""}</div>`}
  </div>`}`;
}
function tdCardHTML(q,l){
  const fr=LANG==="fr";
  return `<section class="td-card">
    <div class="td-top"><span class="ic" style="color:${TYPES[l.type].color}">${ICONS[l.type]}</span>
      <h2 class="dr-title">${esc(l.name)}</h2><span class="sidedot ${l.side}">${l.side}</span>
      <span class="td-meta">${esc([qtMapName(q.map),l.variant].filter(Boolean).join(" · "))}</span>
      <span class="td-pos">${tdS.pos+1} ${esc(td("of"))} ${tdS.queue.length}</span></div>
    <div class="td-media">${l.media.map((m,i)=>`<div>${mediaHTML(m)}
      ${m.label?"":`<div class="td-lab"><span>${esc(td("what"))}</span>${[["Stand","stand"],["Aim","aim"],["Stand + Aim","both"]].map(([v,k])=>`<button class="btn btn-sm" data-lab="${i}" data-v="${v}">${esc(td(k))}</button>`).join("")}</div>`}</div>`).join("")}</div>
    ${tdHasAim(l)||l.media.some(m=>!m.label)?"":`<p class="td-warn">${esc(td("noAim"))}</p>`}
    <label class="f-label" for="td-setpos">${esc(qt("setposLbl"))}</label>
    <textarea id="td-setpos" rows="2" spellcheck="false" placeholder="setpos -1234.50 678.90 -160.03;setang -12.30 45.60 0.00">${esc(l.setpos)}</textarea>
    <div class="td-msg" id="td-msg"></div>
    <div class="f-hint">${esc(td("spHint"))}</div>
    <label class="f-label">${esc(t("technique"))}</label>
    ${l.technique?`<div>${techIconsHTML(l.technique)}</div>`:`<div class="tech-pick" id="td-tech">
      <div class="seg" data-k="jump"><button data-v="1">Jumpthrow</button><button data-v="0">${fr?"Sans jump":"No jump"}</button></div>
      <div class="seg" data-k="move">${TECH_PICK_MOVE.map(m=>`<button data-v="${m[0]}">${esc(fr?m[2]:m[1])}</button>`).join("")}</div>
      <div class="seg" data-k="click">${TECH_PICK_CLICK.map(c=>`<button data-v="${c[0]}">${esc(fr?c[2]:c[1])}</button>`).join("")}</div>
      <input id="td-techtxt" value="" placeholder="Jumpthrow / W + Jumpthrow / Throw…"></div>`}
    <label class="f-label" for="td-tips">${esc(td("k_tips"))}</label>
    <textarea id="td-tips" rows="2" placeholder="${esc(td("tipsPh"))}">${esc((l.tips||[]).join("\n"))}</textarea>
    <div class="ed-foot">
      <button class="btn btn-amber" id="td-save">${esc(td("save"))} ↵</button>
      <button class="btn" id="td-skip">${esc(td("skip"))} →</button>
      <button class="btn" id="td-prev" ${tdS.pos?"":"disabled"}>← ${esc(td("prev"))}</button>
      <button class="btn btn-ghost" id="td-open">${esc(td("open"))}</button><span class="f-hint">${esc(td("openHint"))}</span>
    </div></section>`;
}
function tdGo(i){tdS.pos=Math.max(0,Math.min(tdS.queue.length,i));tdS.confirm="";renderTodo();}
/* next one still missing something, else the end screen */
function tdNext(){
  let i=tdS.pos+1;
  while(i<tdS.queue.length){const l=tdItem(tdS.queue[i]);if(l&&TD_MISSING[tdS.kind](l))break;i++;}
  tdGo(i);
}
function tdCheckSetpos(raw,q){
  if(!raw.trim())return {text:""};
  const p=tdParseGetpos(raw);if(!p)return {bad:td("spBad")};
  if(!p.hasAng)return {text:p.text,warn:td("spNoAng")};
  const twin=(state.db.maps[q.map].lineups||[]).find(x=>x.id!==q.id&&x.setpos===p.text);
  if(twin)return {text:p.text,warn:td("spDup").replace("{n}",twin.name+(twin.variant?" · "+twin.variant:""))};
  return {text:p.text};
}
function tdWire(root,focus){
  root.querySelectorAll("[data-kind]").forEach(b=>b.onclick=()=>{tdS.kind=b.dataset.kind;tdBuildQueue();renderTodo();});
  root.querySelectorAll("[data-tmap]").forEach(b=>b.onclick=()=>openTodo(b.dataset.tmap));
  root.querySelectorAll("[data-pos]").forEach(b=>b.onclick=()=>tdGo(+b.dataset.pos));
  const on=root.querySelector(".lu-row.on"),list=root.querySelector(".td-list");
  if(on&&list)list.scrollTop=on.offsetTop-list.clientHeight/2;
  const rs=$("#td-restart");if(rs)rs.onclick=()=>{tdBuildQueue();renderTodo();};
  const q=tdS.queue[tdS.pos],l=tdItem(q);if(!l)return;
  const sp=$("#td-setpos"),msg=$("#td-msg"),tips=$("#td-tips");
  const show=(txt,cls)=>{msg.textContent=txt;msg.className="td-msg "+(cls||"");};
  sp.addEventListener("input",()=>{
    tdS.confirm="";const c=tdCheckSetpos(sp.value,q);
    if(c.bad)show(c.bad,"bad");else if(c.warn)show(c.warn,"warn");else show(c.text?"✓ "+td("spOk"):"","ok");
  });
  const st=techPickState("");
  const tech=$("#td-tech");
  if(tech)tech.addEventListener("click",e=>{
    const b=e.target.closest("button");if(!b)return;
    const seg=b.closest(".seg");st[seg.dataset.k]=seg.dataset.k==="jump"?b.dataset.v==="1":b.dataset.v;
    seg.querySelectorAll("button").forEach(x=>x.classList.toggle("on",x===b));
    $("#td-techtxt").value=techPickString(st);
  });
  /* writes what was typed; false = stay on this lineup */
  const commit=()=>{
    const c=tdCheckSetpos(sp.value,q);
    if(c.bad){show(c.bad,"bad");sp.focus();return false;}
    if(c.warn&&c.text!==l.setpos&&tdS.confirm!==c.text){tdS.confirm=c.text;show(c.warn,"warn");sp.focus();return false;}
    const nt=tips.value.split("\n").map(x=>x.trim()).filter(Boolean);
    const tt2=tech?$("#td-techtxt").value.trim():l.technique;
    if(c.text!==l.setpos||tt2!==l.technique||JSON.stringify(nt)!==JSON.stringify(l.tips)){
      l.setpos=c.text;l.technique=tt2;l.tips=nt;save();toast(td("saved"));
    }
    return true;
  };
  $("#td-save").onclick=()=>{if(commit())tdNext();};
  $("#td-skip").onclick=tdNext;
  $("#td-prev").onclick=()=>tdGo(tdS.pos-1);
  $("#td-open").onclick=()=>{if(!commit())return;const id=l.id,m=q.map;history.pushState(null,"","#"+m);openMap(m,false);startEditLineup(id);};
  sp.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();$("#td-save").click();}});
  const tx=$("#td-techtxt");if(tx)tx.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();$("#td-save").click();}});
  tips.addEventListener("keydown",e=>{if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)){e.preventDefault();$("#td-save").click();}});
  root.querySelectorAll(".td-media .media-item").forEach((el,i)=>el.onclick=()=>openLightbox(l.media,i,{id:l.id,name:l.name,technique:l.technique}));
  root.querySelectorAll("[data-lab]").forEach(b=>b.onclick=()=>{
    if(!commit())return;
    l.media[+b.dataset.lab].label=b.dataset.v;save();toast(td("saved"));renderTodo();
  });
  if(focus)({tips,tech:tx||sp}[tdS.kind]||sp).focus({preventScroll:true});
}

/* ---------------- gaps by map ---------------- */
function tdGapsHTML(){
  const types=Object.keys(TYPES);
  const rows=MAPS.map(m=>{
    const d=state.db.maps[m.id]||{},L=d.lineups||[];
    return {m,L,n:L.length,T:L.filter(l=>l.side==="T").length,CT:L.filter(l=>l.side==="CT").length,
      types:types.map(k=>L.filter(l=>l.type===k).length),ex:(d.executes||[]).length,st:(d.strats||[]).length,
      ok:TD_KINDS.map(k=>L.filter(l=>!TD_MISSING[k](l)).length)};
  });
  const live=rows.filter(r=>r.n),sum=f=>live.reduce((a,r)=>a+f(r),0);
  const c=v=>`<td class="${v?"":"zero"}">${v}</td>`;
  const facts=[];
  types.forEach((k,i)=>{const n=sum(r=>r.types[i]);if(n<5)facts.push(td("few").replace("{t}",TYPES[k].label).replace("{n}",n));});
  ["T","CT"].forEach(s=>{const z=live.filter(r=>!r[s]);if(z.length)facts.push(`${td("noSide").replace("{s}",s)} : ${z.map(r=>r.m.name).join(", ")}`);});
  const ws=live.filter(r=>r.st);
  if(!ws.length)facts.push(td("strNone"));else if(ws.length<live.length/2)facts.push(`${td("strOnly")} ${ws.map(r=>r.m.name).join(", ")}`);
  return `<ul class="td-facts">${facts.map(f=>`<li>${esc(f)}</li>`).join("")}</ul>
  <p class="tr-sub">${esc(td("gapsSub"))}</p>
  <div class="td-scroll"><table class="td-table"><thead><tr><th>${esc(td("map"))}</th><th>Lineups</th><th class="t">T</th><th class="ct">CT</th>
    ${types.map(k=>`<th>${esc(TYPES[k].label)}</th>`).join("")}<th>${esc(t("execs"))}</th><th>${esc(t("strats"))}</th>
    ${TD_KINDS.map(k=>`<th class="sep">${esc(td("k_"+k))}</th>`).join("")}</tr></thead><tbody>
  ${rows.map(r=>r.n?`<tr><th><button data-gomap="${r.m.id}">${esc(r.m.name)}</button></th>${c(r.n)}${c(r.T)}${c(r.CT)}${r.types.map(c).join("")}${c(r.ex)}${c(r.st)}
    ${r.ok.map(v=>`<td class="${v===r.n?"full":v?"":"zero"}">${v}/${r.n}</td>`).join("")}</tr>`
    :`<tr class="soon"><th>${esc(r.m.name)}</th><td colspan="${9+TD_KINDS.length}">${esc(td("soon"))}</td></tr>`).join("")}
  </tbody><tfoot><tr><th>${esc(td("total"))}</th><td>${sum(r=>r.n)}</td><td>${sum(r=>r.T)}</td><td>${sum(r=>r.CT)}</td>
    ${types.map((k,i)=>`<td>${sum(r=>r.types[i])}</td>`).join("")}<td>${sum(r=>r.ex)}</td><td>${sum(r=>r.st)}</td>
    ${TD_KINDS.map((k,i)=>`<td>${sum(r=>r.ok[i])}/${sum(r=>r.n)}</td>`).join("")}</tr></tfoot></table></div>`;
}

$("#btn-lang").addEventListener("click",()=>setTimeout(()=>{if(tdS.open)renderTodo();},0));
/* The main script may already have routed before this file was parsed. */
if(location.hash.startsWith("#todo")&&state.booted)routeFromHash();
