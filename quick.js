"use strict";
/* ============================================================
   CS2 LINEUPS — quick tools
   · "Copy setpos" button (lineup field `setpos`)
   · direct links  #<map>/lineup/<id>  and  #<map>/exec/<id>
   · search across every map (header box, Ctrl+K or "/")
   · favourites (localStorage "cs2_favs" = JSON array of ids)
   Loaded BEFORE the main script: everything here is only called
   at render time, so it may use state, t(), esc(), MAPS… freely.
   Shared conventions with mobile.html: keep these names.
   ============================================================ */

const QT_I18N={
  en:{
    copySetpos:"⧉ Copy setpos",setposCopied:"setpos copied — paste it in the console (sv_cheats 1)",
    copyLink:"Copy direct link",linkCopied:"Link copied",copyFail:"Could not copy — select it by hand",
    fav:"Add to favourites",unfav:"Remove from favourites",favAdded:"Added to favourites",favRemoved:"Removed from favourites",
    favs:"Favourites",noFavs:"No favourites yet — click ☆ on a lineup or an execute.",
    searchPh:"Search… (e.g. smoke CT mirage)",noResults:"Nothing found",notFound:"This lineup no longer exists",
    setposLbl:"Console position (setpos)",
    setposHint:"In game, stand on the spot, aim, type getpos in the console and paste the result here. The card will show a “Copy setpos” button.",
    exec:"Execute",
    soon:"Coming soon",execsOf:"Executes",recent:"Last lineups viewed",noRecent:"The lineups you open will show up here.",
    noFavsMap:"No favourites on this map yet — click ☆ on a lineup or an execute.",noExecsMap:"No executes on this map yet.",
    zoomIn:"Zoom in (mouse wheel)",zoomOut:"Zoom out (mouse wheel)",zoomFit:"Show the whole map",zoomFitLbl:"Fit",
  },
  fr:{
    copySetpos:"⧉ Copier setpos",setposCopied:"setpos copié — colle-le dans la console (sv_cheats 1)",
    copyLink:"Copier le lien direct",linkCopied:"Lien copié",copyFail:"Impossible de copier — sélectionne-le à la main",
    fav:"Ajouter aux favoris",unfav:"Retirer des favoris",favAdded:"Ajouté aux favoris",favRemoved:"Retiré des favoris",
    favs:"Favoris",noFavs:"Pas encore de favori — clique sur ☆ sur un lineup ou un execute.",
    searchPh:"Rechercher… (ex. smoke CT mirage)",noResults:"Aucun résultat",notFound:"Ce lineup n'existe plus",
    setposLbl:"Position console (setpos)",
    setposHint:"En jeu, place-toi au bon endroit, vise, tape getpos dans la console et colle le résultat ici. La fiche affichera un bouton « Copier setpos ».",
    exec:"Execute",
    soon:"Bientôt",execsOf:"Executes",recent:"Derniers lineups vus",noRecent:"Les lineups que tu ouvres apparaîtront ici.",
    noFavsMap:"Pas encore de favori sur cette map — clique sur ☆ sur un lineup ou un execute.",noExecsMap:"Aucun execute sur cette map pour l'instant.",
    zoomIn:"Zoomer (molette)",zoomOut:"Dézoomer (molette)",zoomFit:"Voir toute la map",zoomFitLbl:"Ajuster",
  },
};
function qt(k){const L=(typeof LANG!=="undefined"&&QT_I18N[LANG])?LANG:"en";return QT_I18N[L][k]??QT_I18N.en[k]??k;}

/* ---------------- clipboard ---------------- */
async function qtCopy(text,okMsg){
  try{
    if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(text);}
    else{
      const ta=document.createElement("textarea");
      ta.value=text;ta.style.position="fixed";ta.style.opacity="0";
      document.body.appendChild(ta);ta.select();
      const ok=document.execCommand("copy");ta.remove();
      if(!ok)throw new Error("execCommand");
    }
    toast(okMsg);
  }catch(e){
    showModal({title:qt("copyFail"),html:`<input readonly value="${esc(text)}" onfocus="this.select()" style="font-family:var(--mono);font-size:12px">`,buttons:[{label:"OK",cls:"btn"}]});
  }
}

/* ---------------- setpos ---------------- */
/* Accepts the raw output of `getpos` (one or two lines) and returns
   a single pasteable command "setpos x y z;setang p y r". */
function qtNormSetpos(v){
  return String(v||"").trim()
    .replace(/\s*[;\r\n]*\s*(setang\b)/i,";$1")   // getpos pasted on two lines
    .split(/\s*[\r\n;]+\s*/).filter(Boolean).join(";");
}

/* ---------------- direct links ---------------- */
function qtLink(mapId,kind,id){
  return location.origin+location.pathname+"#"+mapId+"/"+kind+"/"+encodeURIComponent(id);
}
/* Find an item by id; prefer the given map, else look in every map. */
function qtFind(kind,id,prefMap){
  const key=kind==="exec"?"executes":"lineups";
  const order=[prefMap,...Object.keys(state.db.maps).filter(m=>m!==prefMap)].filter(Boolean);
  for(const mid of order){
    const md=state.db.maps[mid];
    const it=md&&(md[key]||[]).find(x=>x.id===id);
    if(it)return {map:mid,item:it};
  }
  return null;
}
/* Called by routeFromHash once the map is open. */
function qtOpenDeep(kind,id){
  kind=(kind==="exec"||kind==="e")?"exec":"lineup";
  const hit=qtFind(kind,id,state.map);
  if(!hit){toast(qt("notFound"));return;}
  if(hit.map!==state.map){openMap(hit.map,false);}
  state.viewMode="lineups";state.editMode=false;
  if(kind==="exec"){state.activeExec=id;state.openIds=[];}
  else{state.activeExec=null;state.openIds=[id];}
  renderAll();
}
/* Navigate to a "map/kind/id" target. */
function qtGo(target){
  const h="#"+target;
  if(location.hash===h){routeFromHash();}
  else location.hash=target;
}

/* ---------------- favourites ---------------- */
const QT_FAV_KEY="cs2_favs";
function qtFavs(){try{const a=JSON.parse(localStorage.getItem(QT_FAV_KEY)||"[]");return Array.isArray(a)?a:[];}catch(e){return [];}}
function qtIsFav(id){return qtFavs().includes(id);}
function qtToggleFav(id){
  const a=qtFavs();const i=a.indexOf(id);
  if(i>=0)a.splice(i,1);else a.push(id);
  localStorage.setItem(QT_FAV_KEY,JSON.stringify(a));
  toast(i>=0?qt("favRemoved"):qt("favAdded"));
}
/* All favourites that still exist, optionally for one map only. */
function qtFavItems(onlyMap){
  const out=[];
  qtFavs().forEach(id=>{
    for(const [mid,md] of Object.entries(state.db.maps)){
      if(onlyMap&&mid!==onlyMap)continue;
      const l=(md.lineups||[]).find(x=>x.id===id);
      if(l){out.push({map:mid,kind:"lineup",item:l});break;}
      const e=(md.executes||[]).find(x=>x.id===id);
      if(e){out.push({map:mid,kind:"exec",item:e});break;}
    }
  });
  return out;
}

/* ---------------- last lineups viewed (shared with mobile.html) ---------------- */
const QT_RECENT_KEY="cs2_recent",QT_RECENT_MAX=8;
let qtOpenBefore=new Set();
function qtRecent(){try{const a=JSON.parse(localStorage.getItem(QT_RECENT_KEY)||"[]");return Array.isArray(a)?a:[];}catch(e){return [];}}
/* Called with the ids currently open; only the newly opened ones move to the top. */
function qtNoteSeen(ids){
  const fresh=ids.filter(id=>!qtOpenBefore.has(id));
  qtOpenBefore=new Set(ids);
  if(!fresh.length)return;
  try{localStorage.setItem(QT_RECENT_KEY,JSON.stringify([...fresh.reverse(),...qtRecent().filter(id=>!fresh.includes(id))].slice(0,30)));}catch(e){}
}
/* Right panel when nothing is open: favourites, executes, last lineups viewed. */
function qtOverviewHTML(note){
  qtOpenBefore=new Set();
  const md=state.db.maps[state.map]||{lineups:[],executes:[]};
  const sec=(title,rows,empty)=>`<section class="ov-sec"><div class="rail-h">${title}</div>${
    rows.length?rows.map(qtRowHTML).join(""):`<p class="ov-none">${esc(empty)}</p>`}</section>`;
  const recent=qtRecent().map(id=>qtFind("lineup",id,state.map)).filter(Boolean)
    .slice(0,QT_RECENT_MAX).map(r=>({...r,kind:"lineup"}));
  const live=md.lineups.length||md.executes.length;
  return `<div class="dr-pad ov">
    <h2 class="dr-title">${esc(qtMapName(state.map))}</h2>
    ${live?"":`<p class="ov-soon">${esc(qt("soon"))}</p>`}
    ${note?`<p class="ov-note">${esc(note)}</p>`:""}
    ${live?sec("★ "+esc(qt("favs")),qtFavItems(state.map),qt("noFavsMap"))
      +sec(esc(qt("execsOf")),md.executes.map(e=>({map:state.map,kind:"exec",item:e})),qt("noExecsMap")):""}
    ${sec(esc(qt("recent")),recent,qt("noRecent"))}
  </div>`;
}

/* ---------------- shared HTML bits ---------------- */
function qtMapName(id){const m=MAPS.find(x=>x.id===id);return m?m.name:id;}
function qtStarBtn(id){
  const on=qtIsFav(id);
  return `<button class="icon-btn qt-star ${on?"on":""}" data-qfav="${esc(id)}" title="${esc(on?qt("unfav"):qt("fav"))}">${on?"★":"☆"}</button>`;
}
function qtLinkBtn(mapId,kind,id){
  return `<button class="icon-btn qt-link" data-qlink="${esc(mapId+"/"+kind+"/"+id)}" title="${esc(qt("copyLink"))}">🔗</button>`;
}
function qtSetposBtn(l){
  return l&&l.setpos?`<button class="btn btn-sm qt-setpos" data-qsetpos="${esc(l.setpos)}" title="${esc(l.setpos)}">${esc(qt("copySetpos"))}</button>`:"";
}
function qtRowHTML(r){
  const it=r.item;
  const ic=r.kind==="exec"?`<span class="qt-ic" style="color:var(--t)">⚙</span>`
    :`<span class="qt-ic" style="color:${TYPES[it.type].color}">${ICONS[it.type]}</span>`;
  const sub=[r.kind==="exec"?qt("exec"):TYPES[it.type].label,it.variant||"",qtMapName(r.map)].filter(Boolean).join(" · ");
  return `<button class="qt-row" data-qgo="${esc(r.map+"/"+r.kind+"/"+it.id)}">
    ${ic}<span class="qt-txt"><span class="qt-nm">${esc(it.name)}</span><span class="qt-sub">${esc(sub)}</span></span>
    ${qtIsFav(it.id)?`<span class="qt-fav">★</span>`:""}
    <span class="sidedot ${it.side}">${it.side}</span></button>`;
}
/* Rail box: favourites of the current map. */
function qtRailFavsHTML(){
  const favs=qtFavItems(state.map);
  if(!favs.length)return "";
  return `<div class="rail-box rail-favs"><div class="rail-h">★ ${esc(qt("favs"))}</div>${favs.map(qtRowHTML).join("")}</div>`;
}
/* Home: favourites of every map. */
function qtRenderHomeFavs(){
  let box=document.getElementById("home-favs");
  if(!box){
    box=document.createElement("section");box.id="home-favs";
    const grid=document.getElementById("map-grid");grid.parentNode.insertBefore(box,grid);
  }
  const favs=qtFavItems(null);
  box.innerHTML=favs.length?`<div class="rail-h">★ ${esc(qt("favs"))}</div><div class="qt-favgrid">${favs.map(qtRowHTML).join("")}</div>`:"";
  box.style.display=favs.length?"":"none";
}

/* ---------------- search ---------------- */
const QT_ALIAS={
  smoke:["fumi","fumee","fumigene","smok"],
  molotov:["molo","molly","molli","incendiaire","inc","fire","feu"],
  flash:["flashbang","flah","flashs"],
  he:["grenade","nade","explosive"],
};
const qtNorm=s=>String(s||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"");
function qtSearch(q){
  const toks=qtNorm(q).split(/\s+/).filter(Boolean);
  if(!toks.length)return [];
  const rows=[];
  for(const [mid,md] of Object.entries(state.db.maps)){
    const mapHay=qtNorm(mid+" "+qtMapName(mid));
    (md.lineups||[]).forEach(l=>rows.push({map:mid,kind:"lineup",item:l,
      hay:qtNorm([l.name,l.type,TYPES[l.type].label,l.target,l.variant,l.technique,l.description,(l.tips||[]).join(" ")].join(" "))+" "+mapHay}));
    (md.executes||[]).forEach(e=>rows.push({map:mid,kind:"exec",item:e,
      hay:qtNorm([e.name,"execute exec",e.description,(e.tips||[]).join(" ")].join(" "))+" "+mapHay}));
  }
  const tokOk=(tok,r)=>{
    if(tok==="t"||tok==="ct")return r.item.side.toLowerCase()===tok;
    if(r.hay.includes(tok))return true;
    for(const [type,al] of Object.entries(QT_ALIAS))
      if(al.some(a=>a.startsWith(tok)||tok.startsWith(a))&&r.kind==="lineup"&&r.item.type===type)return true;
    return false;
  };
  const favs=qtFavs();
  return rows.filter(r=>toks.every(tok=>tokOk(tok,r)))
    .map(r=>{
      const nm=qtNorm(r.item.name);
      let score=0;
      toks.forEach(tok=>{if(nm.startsWith(tok))score+=3;else if(nm.includes(tok))score+=2;});
      if(favs.includes(r.item.id))score+=5;
      if(r.map===state.map)score+=1;
      return {...r,score};
    })
    .sort((a,b)=>b.score-a.score||a.item.name.localeCompare(b.item.name))
    .slice(0,40);
}
let qtSel=0;
function qtRenderResults(){
  const inp=document.getElementById("qt-search"),box=document.getElementById("qt-results");
  if(!inp||!box)return;
  const q=inp.value.trim();
  if(!q){
    // empty box + focus → show favourites as shortcuts
    const favs=qtFavItems(null);
    box.innerHTML=favs.length?`<div class="qt-h">★ ${esc(qt("favs"))}</div>`+favs.map(qtRowHTML).join(""):`<div class="qt-none">${esc(qt("noFavs"))}</div>`;
  }else{
    const res=qtSearch(q);
    box.innerHTML=res.length?res.map(qtRowHTML).join(""):`<div class="qt-none">${esc(qt("noResults"))}</div>`;
  }
  qtSel=0;qtMarkSel();
  box.classList.add("show");
}
function qtMarkSel(){
  const rows=document.querySelectorAll("#qt-results .qt-row");
  rows.forEach((r,i)=>r.classList.toggle("sel",i===qtSel));
  if(rows[qtSel])rows[qtSel].scrollIntoView({block:"nearest"});
}
function qtCloseResults(){const b=document.getElementById("qt-results");if(b)b.classList.remove("show");}

/* ---------------- wiring (once, on DOM ready) ---------------- */
function qtInit(){
  // search box in the header, just before the spacer
  const hdr=document.querySelector("header .hdr-spacer");
  if(hdr&&!document.getElementById("qt-search")){
    const wrap=document.createElement("div");wrap.className="qt-wrap";
    wrap.innerHTML=`<input id="qt-search" type="search" autocomplete="off" spellcheck="false"><div id="qt-results"></div>`;
    hdr.parentNode.insertBefore(wrap,hdr);
    const inp=wrap.querySelector("#qt-search");
    inp.placeholder=qt("searchPh");
    inp.addEventListener("input",qtRenderResults);
    inp.addEventListener("focus",()=>{inp.placeholder=qt("searchPh");qtRenderResults();});
    inp.addEventListener("keydown",e=>{
      const rows=document.querySelectorAll("#qt-results .qt-row");
      if(e.key==="ArrowDown"){e.preventDefault();qtSel=Math.min(rows.length-1,qtSel+1);qtMarkSel();}
      else if(e.key==="ArrowUp"){e.preventDefault();qtSel=Math.max(0,qtSel-1);qtMarkSel();}
      else if(e.key==="Enter"){e.preventDefault();if(rows[qtSel])rows[qtSel].click();}
      else if(e.key==="Escape"){e.stopPropagation();inp.blur();qtCloseResults();}
    });
  }
  // Ctrl+K or "/" focuses search
  document.addEventListener("keydown",e=>{
    const inField=/^(INPUT|TEXTAREA|SELECT)$/.test((e.target&&e.target.tagName)||"");
    if(((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k")||(e.key==="/"&&!inField)){
      const inp=document.getElementById("qt-search");if(!inp)return;
      e.preventDefault();inp.focus();inp.select();
    }
  });
  document.addEventListener("click",e=>{if(!e.target.closest(".qt-wrap"))qtCloseResults();});

  // One delegated handler for every quick-tool button (capture: runs
  // before the card's own click handlers, which we don't want to trigger).
  document.addEventListener("click",e=>{
    const b=e.target.closest("[data-qfav],[data-qlink],[data-qsetpos],[data-qgo]");
    if(!b)return;
    e.preventDefault();e.stopPropagation();
    if(b.dataset.qsetpos!==undefined){qtCopy(b.dataset.qsetpos,qt("setposCopied"));return;}
    if(b.dataset.qlink){const [m,k,...rest]=b.dataset.qlink.split("/");qtCopy(qtLink(m,k,rest.join("/")),qt("linkCopied"));return;}
    if(b.dataset.qfav){
      qtToggleFav(b.dataset.qfav);
      if(state.map)renderAll();else qtRenderHomeFavs();
      return;
    }
    if(b.dataset.qgo){
      const inp=document.getElementById("qt-search");
      if(inp){inp.value="";inp.blur();}
      qtCloseResults();
      qtGo(b.dataset.qgo);
    }
  },true);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",qtInit);else qtInit();
