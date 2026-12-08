/* Bureau : réduire / rouvrir le panneau de gauche (liste) et de droite (détails).
   Le choix est gardé dans le navigateur. */
(function(){
  const KEY="cs2_cols";
  let st={};try{st=JSON.parse(localStorage.getItem(KEY)||"{}")||{};}catch(e){}
  function apply(){
    document.body.classList.toggle("hide-rail",!!st.rail);
    document.body.classList.toggle("hide-panel",!!st.panel);
    const fr=document.documentElement.lang==="fr"||(typeof LANG!=="undefined"&&LANG==="fr");
    const r=document.getElementById("tg-rail"),p=document.getElementById("tg-panel");
    if(r)r.title=st.rail?(fr?"Afficher la liste":"Show list"):(fr?"Réduire la liste":"Hide list");
    if(p)p.title=st.panel?(fr?"Afficher les détails":"Show details"):(fr?"Réduire les détails":"Hide details");
  }
  function toggle(col){
    st[col]=!st[col];
    try{localStorage.setItem(KEY,JSON.stringify(st));}catch(e){}
    apply();
    // le radar change de taille : recaler le calque de dessin
    const fix=()=>{if(typeof resizeCanvas==="function")resizeCanvas();};
    setTimeout(fix,300);
  }
  document.querySelectorAll(".col-toggle").forEach(b=>b.addEventListener("click",()=>toggle(b.dataset.col)));
  // ouvrir une lineup alors que le panneau de droite est réduit : le rouvrir
  const panel=document.getElementById("panel");
  if(panel)new MutationObserver(()=>{
    if(st.panel&&panel.querySelector(".lcard,.exec-player,.ed-tabs,#strat-media,.dr-title")){st.panel=false;try{localStorage.setItem(KEY,JSON.stringify(st));}catch(e){}apply();setTimeout(()=>{if(typeof resizeCanvas==="function")resizeCanvas();},300);}
  }).observe(panel,{childList:true});
  window.addEventListener("resize",()=>{if(typeof resizeCanvas==="function")resizeCanvas();});
  apply();
})();
