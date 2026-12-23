/* js/10-tooltips.js v2 : infobulles enrichies (produits, préparations, ingrédients).
   Lecture seule, aucune requête réseau. Utilise à l'appel : DB, P, qty, num, fmt, esc, canFinance, FCL, PN. */
(function(){
'use strict';
const VERSION=2,prev=window.OfficineTip;
if(prev){
  if(!prev.version){console.warn('[Officine] Ancien bloc d\'infobulles détecté dans index.html : supprimez-le pour activer la version 2.');return;}
  if(prev.version>=VERSION)return;
}
const DELAY=300,HIDE_DELAY=250,LONGPRESS=500,MENU_GRACE=900,GAP=14,MARGIN=8;
const SELECTS='select.il-p,select.ol-p,select.pu-p,select.ci-p,select.rp,#aP,#fP,#naP';
const OPEN=/^openProd\('([0-9a-fA-F-]{36})'/;
let tip=null,cur=null,pending=null,showT=0,hideT=0,lpT=0,lpStart=null,lpShown=false,touchOn=false,
    suppressClickUntil=0,suppressMenuUntil=0,lastX=0,lastY=0,sched=0;
const stopShow=()=>{if(showT){clearTimeout(showT);showT=0;}};
const stopHide=()=>{if(hideT){clearTimeout(hideT);hideT=0;}};
const stopLp=()=>{if(lpT){clearTimeout(lpT);lpT=0;}};

const st=document.createElement('style');
st.textContent=`
#otip{position:fixed;left:0;top:0;z-index:85;width:380px;max-width:calc(100vw - 16px);max-height:min(72vh,540px);overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;background:var(--pan2);color:var(--tx);border:1px solid var(--line2);border-top:3px solid var(--or);border-radius:6px;box-shadow:0 12px 36px rgba(0,0,0,.6);padding:10px 12px 8px;font-size:12px;line-height:1.45;visibility:hidden;opacity:0;transition:opacity .12s}
#otip.on{visibility:visible;opacity:1}
#otip h4{font:600 15px/1.25 Georgia,serif;color:var(--or2);margin:0 0 5px}
#otip .tr1{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:6px}
#otip .tm{color:var(--tx2);font-size:11px}
#otip .te{margin:2px 0 7px}
#otip .tl2{margin:6px 0;color:var(--tx2)}
#otip .tf{border-top:1px solid var(--line);margin-top:8px;padding-top:6px}
#otip .tfh{font-size:10px;text-transform:uppercase;letter-spacing:.4px;color:var(--or);font-weight:700;margin:8px 0 3px}
#otip .ok{color:var(--vert)}#otip .ko{color:var(--rouge)}#otip .ne{color:var(--tx)}#otip .nu{color:var(--gris)}
#otip .tm2{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;margin-top:6px}
#otip .tm2 span{display:block;font-size:9.5px;text-transform:uppercase;letter-spacing:.3px;color:var(--tx2);font-weight:600}
#otip .tm2 b{font-size:13px;font-variant-numeric:tabular-nums}
#otip .tn{font-size:10.5px;color:var(--gris);margin-top:6px;font-style:italic}
#otip .tx{display:none;float:right;margin:-2px -4px 0 6px}
#otip.touch .tx{display:block}
[data-tip]:focus-visible{outline:2px solid var(--or);outline-offset:2px}
@media (pointer:coarse){[data-tip]{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}}`;
document.head.appendChild(st);

/* ---------- prix : Ø (inconnu) distinct de 0 (vrai zéro) ---------- */
/* p.buyKnown / p.sellKnown : true = renseigné (0 compris), false = inconnu, absent = ancien enregistrement (avant SQL 08).
   Un ancien prix à 0 n'est jamais présenté comme un vrai zéro : il reste « à confirmer ». */
function priceInfo(p,kind){
  const v=num(kind==='buy'?p.buyPrice:p.sellPrice),flag=kind==='buy'?p.buyKnown:p.sellKnown;
  if(flag===false)return {state:'unknown',v:null};
  if(flag===true)return {state:v===0?'zero':'set',v};
  return v>0?{state:'set',v}:{state:'unknown',v:null,legacy:true};
}
const money=(pi,cur)=>pi.state==='unknown'?'Ø':fmt(pi.v)+' '+cur;

/* ---------- données ---------- */
function formulasOf(p){
  if(Array.isArray(p.formulas)&&p.formulas.length)return p.formulas;
  return (p.recipe&&p.recipe.length)?[{label:'',yield:num(p.recipeYield)||1,lines:p.recipe}]:[];
}
function evalFormula(f){
  const y=num(f.yield)||1;let units=Infinity,sum=0,unknown=0,legacy=false;
  const rows=(f.lines||[]).map(l=>{
    const ip=P(l.pid),need=num(l.qty),av=qty(l.pid),pi=ip?priceInfo(ip,'buy'):{state:'unknown',v:null};
    if(need>0)units=Math.min(units,Math.floor(Number((av*y/need).toFixed(10))));
    if(pi.state==='unknown'){unknown++;if(pi.legacy)legacy=true;}else sum+=need*pi.v;
    return {name:ip?ip.name:'(produit supprimé)',need,av,ok:av+1e-9>=need};
  });
  return {y,rows,units:Number.isFinite(units)?units:0,cost:(!unknown&&rows.length)?sum/y:null,partial:unknown?sum/y:null,unknown,legacy};
}
function profit(p,cost){                     /* Ø si coût ou prix de vente inconnu ; 0 seulement si réellement nul */
  const sp=priceInfo(p,'sell');
  if(cost==null||sp.state==='unknown')return null;
  const m=Math.round((sp.v-cost)*100)/100;
  return {m,pct:cost>0?(sp.v-cost)/cost*100:null};
}
const cls=v=>v>0?'ok':v<0?'ko':'ne';
const usedCache=new WeakMap();
function usedMap(){
  let m=usedCache.get(DB);if(m)return m;m=new Map();
  for(const p of DB.products){
    if(p.archived)continue;
    const forms=formulasOf(p);
    forms.forEach((f,i)=>(f.lines||[]).forEach(l=>{
      const a=m.get(l.pid)||[];
      a.push({name:p.name,qty:num(l.qty),y:num(f.yield)||1,label:forms.length>1?(f.label||('Formulation '+(i+1))):''});
      m.set(l.pid,a);
    }));
  }
  m.forEach(a=>a.sort((x,y)=>x.name.localeCompare(y.name,'fr')));
  usedCache.set(DB,m);return m;
}

/* ---------- contenu ---------- */
function formulaHtml(p,f,i,n,fin){
  const e=evalFormula(f),cu=esc(DB.settings.currency),sp=priceInfo(p,'sell');
  let h='<div class="tf">'+(n>1?'<div class="tfh">'+esc(f.label||('Formulation '+(i+1)))+'</div>':'');
  h+='<table><thead><tr><th>Ingrédient</th><th class="right">Requis</th><th class="right">Dispo</th></tr></thead><tbody>'+
    e.rows.map(r=>'<tr><td class="'+(r.ok?'ok':'ko')+'">'+esc(r.name)+'</td><td class="right mono">'+fmt(r.need)+'</td><td class="right mono '+(r.ok?'ok':'ko')+'">'+(r.ok?'✓ ':'✗ ')+fmt(r.av)+'</td></tr>').join('')+'</tbody></table>';
  h+='<div class="tl2">Rendement : <b>'+fmt(e.y)+'</b> unité'+(e.y>1?'s':'')+' par fabrication · Réalisables : <b class="'+(e.units>0?'ok':'ko')+'">'+fmt(e.units)+'</b></div>';
  h+='<div class="tm2"><div><span>Prix de vente</span><b class="'+(sp.state==='unknown'?'nu':'ne')+'">'+money(sp,cu)+'</b></div>';
  if(fin){
    const pr=profit(p,e.cost);
    h+='<div><span>Coût de production unitaire</span><b class="'+(e.cost==null?'nu':'ne')+'">'+(e.cost==null?'Ø':fmt(e.cost)+' '+cu)+'</b></div>'+
      '<div><span>Marge estimée</span><b class="'+(pr?cls(pr.m):'nu')+'">'+(pr?(pr.m>0?'+':'')+fmt(pr.m)+' '+cu:'Ø')+'</b></div>'+
      '<div><span>Taux de marge</span><b class="'+(pr&&pr.pct!=null?cls(pr.m):'nu')+'">'+(pr&&pr.pct!=null?(pr.pct>0?'+':'')+fmt(pr.pct)+' %':'Ø')+'</b></div>';
  }
  h+='</div>';
  if(fin&&e.cost==null&&e.rows.length)h+='<div class="tn">'+(e.partial>0?'Coût partiel connu : '+fmt(e.partial)+'. ':'')+'Au moins un ingrédient n\'a pas de prix d\'achat '+(e.legacy?'confirmé (ancien prix à zéro à confirmer).':'renseigné.')+'</div>';
  if(sp.legacy)h+='<div class="tn">Prix de vente à zéro non confirmé : affiché Ø.</div>';
  return h+'</div>';
}
function build(pid){
  const p=DB&&P(pid);if(!p)return '';
  const fin=canFinance(),forms=formulasOf(p),used=usedMap().get(pid)||[],meta=p.meta||{};
  let h='<h4>'+esc(p.name)+(p.archived?' <span class="tag t-n">Archivé</span>':'')+'</h4>'+
    '<div class="tr1"><span class="tag '+(FCL[p.family]||'t-autre')+'">'+esc(p.family)+'</span>'+(p.category?'<span class="tm">'+esc(p.category)+'</span>':'')+(meta.group?'<span class="tm">'+esc(meta.group)+'</span>':'')+'</div>';
  if(meta.effect)h+='<p class="te">'+esc(meta.effect)+(meta.duration?' <i>('+esc(meta.duration)+')</i>':'')+'</p>';
  h+='<div class="tl2">En stock : <b class="'+(qty(pid)>0?'ok':'ko')+'">'+fmt(qty(pid))+'</b>';
  if(fin&&!forms.length)h+=' · Prix d\'achat unitaire : <b>'+money(priceInfo(p,'buy'),esc(DB.settings.currency))+'</b>';
  if(!fin&&!forms.length)h+=' · Prix de vente : <b>'+money(priceInfo(p,'sell'),esc(DB.settings.currency))+'</b>';
  h+='</div>';
  forms.forEach((f,i)=>{h+=formulaHtml(p,f,i,forms.length,fin);});
  if(used.length)h+='<div class="tfh">Utilisé dans ('+used.length+')</div><table><tbody>'+
    used.map(u=>'<tr><td>'+esc(u.name)+(u.label?' <span class="tm">'+esc(u.label)+'</span>':'')+'</td><td class="right mono">×'+fmt(u.qty)+(u.y>1?' pour '+fmt(u.y):'')+'</td></tr>').join('')+'</tbody></table>';
  else if(!forms.length)h+='<div class="tn">Utilisé dans aucune préparation.</div>';
  if(fin&&forms.length)h+='<div class="tn">Estimations d\'après les prix d\'achat renseignés : aucun effet sur la trésorerie ni sur les statistiques.</div>';
  return h;
}

/* ---------- cibles ---------- */
function targetOf(node){
  if(!DB||!(node instanceof Element)||(tip&&tip.contains(node)))return null;
  const t=node.closest('[data-tip]');
  if(t){const m=/^p:(.+)$/.exec(t.getAttribute('data-tip')||'');if(m&&P(m[1]))return {el:t,id:m[1]};}
  const s=node.closest('select');
  if(s&&s.matches(SELECTS)&&s.value&&P(s.value))return {el:s,id:s.value};
  return null;
}
function decorate(){                          /* noms des lignes dont le clic ouvre la fiche produit */
  document.querySelectorAll('td[onclick^="openProd("],tr[onclick^="openProd("]>td:first-child').forEach(td=>{
    if(td.hasAttribute('data-tip'))return;
    const m=OPEN.exec(td.getAttribute('onclick')||td.parentElement.getAttribute('onclick')||'');
    if(m){td.setAttribute('data-tip','p:'+m[1]);td.setAttribute('tabindex','0');}
  });
}

/* ---------- affichage ---------- */
function place(x,y){
  tip.style.left='0px';tip.style.top='0px';
  const w=tip.offsetWidth,h=tip.offsetHeight,vw=document.documentElement.clientWidth,vh=document.documentElement.clientHeight;
  let left=x+GAP,top=y+GAP;
  if(left+w>vw-MARGIN)left=x-GAP-w;
  if(left<MARGIN)left=Math.max(MARGIN,vw-MARGIN-w);
  if(top+h>vh-MARGIN)top=y-GAP-h;
  if(top<MARGIN)top=MARGIN;
  if(top+h>vh-MARGIN)top=Math.max(MARGIN,vh-MARGIN-h);
  tip.style.left=left+'px';tip.style.top=top+'px';
}
function show(t,x,y,touch){
  stopHide();
  if(!DB||!t||!document.contains(t.el))return;
  const html=build(t.id);if(!html){hide();return;}
  if(cur&&cur.el!==t.el)cur.el.removeAttribute('aria-describedby');
  cur=t;pending=null;
  tip.classList.toggle('touch',!!touch);
  tip.innerHTML=(touch?'<button class="tx b-s" type="button" aria-label="Fermer l\'infobulle">✕</button>':'')+html;
  tip.scrollTop=0;tip.classList.add('on');place(x,y);
  t.el.setAttribute('aria-describedby','otip');
}
function hide(){
  stopShow();stopHide();pending=null;
  if(cur){cur.el.removeAttribute('aria-describedby');cur=null;}
  if(tip)tip.classList.remove('on');
}
const scheduleHide=()=>{stopHide();hideT=setTimeout(()=>{hideT=0;hide();},HIDE_DELAY);};
const visible=()=>!!tip&&tip.classList.contains('on');

function init(){
  tip=document.createElement('div');tip.id='otip';tip.setAttribute('role','tooltip');document.body.appendChild(tip);
  tip.addEventListener('pointerenter',stopHide);
  tip.addEventListener('pointerleave',e=>{if(!(cur&&e.relatedTarget instanceof Node&&cur.el.contains(e.relatedTarget)))scheduleHide();});
  tip.addEventListener('click',e=>{if(e.target.closest('.tx'))hide();});

  /* souris */
  document.addEventListener('pointermove',e=>{lastX=e.clientX;lastY=e.clientY;if(cur&&!document.contains(cur.el))hide();},{passive:true});
  document.addEventListener('pointerover',e=>{
    if(e.pointerType==='touch')return;
    const t=targetOf(e.target);if(!t)return;
    if(cur&&cur.el===t.el){stopHide();return;}
    if(pending&&pending.el===t.el)return;
    stopShow();stopHide();pending=t;
    showT=setTimeout(()=>{showT=0;show(t,lastX,lastY,false);},DELAY);
  });
  document.addEventListener('pointerout',e=>{
    if(e.pointerType==='touch')return;
    const from=targetOf(e.target),to=e.relatedTarget instanceof Element?e.relatedTarget:null;
    if(!from||(to&&from.el.contains(to)))return;
    if(pending&&pending.el===from.el){stopShow();pending=null;}
    if(cur&&cur.el===from.el&&!(to&&tip.contains(to)))scheduleHide();
  });
  document.addEventListener('pointerdown',e=>{if(!tip.contains(e.target))hide();},true);
  window.addEventListener('scroll',e=>{if(!tip.contains(e.target))hide();},true);
  window.addEventListener('blur',hide);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)hide();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&visible()){const pk=window.OfficinePicker&&OfficinePicker.isOpen&&OfficinePicker.isOpen();hide();if(!pk){e.stopPropagation();e.preventDefault();}}},true);

  /* clavier : seulement les éléments de tableau focalisables (jamais les champs de saisie) */
  document.addEventListener('focusin',e=>{
    if(/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName))return;
    const t=targetOf(e.target);let kb=false;try{kb=e.target.matches(':focus-visible');}catch(_){}
    if(!t||t.el!==e.target||!kb)return;
    stopShow();
    showT=setTimeout(()=>{showT=0;if(document.activeElement===t.el){const r=t.el.getBoundingClientRect();show(t,r.left,r.bottom-GAP+6,false);}},DELAY);
  });
  document.addEventListener('focusout',e=>{stopShow();if(cur&&cur.el===e.target)hide();});
  document.addEventListener('change',e=>{if(cur&&cur.el===e.target)hide();});

  /* écran tactile : appui long de 0,5 s sur une cible */
  document.addEventListener('touchstart',e=>{
    stopLp();lpShown=false;touchOn=false;
    if(e.touches.length!==1)return;
    const t=targetOf(e.target);if(!t)return;
    const c=e.touches[0];lpStart={x:c.clientX,y:c.clientY};touchOn=true;
    lpT=setTimeout(()=>{lpT=0;if(!touchOn)return;lpShown=true;show(t,lpStart.x,lpStart.y,true);},LONGPRESS);
  },{passive:true});
  document.addEventListener('touchmove',e=>{
    const c=e.touches&&e.touches[0];
    if(lpStart&&c&&Math.hypot(c.clientX-lpStart.x,c.clientY-lpStart.y)>10){stopLp();touchOn=false;}
  },{passive:true});
  const endTouch=()=>{
    stopLp();
    if(lpShown){suppressClickUntil=Date.now()+600;suppressMenuUntil=Date.now()+MENU_GRACE;}
    lpShown=false;touchOn=false;lpStart=null;
  };
  document.addEventListener('touchend',endTouch,{passive:true});
  document.addEventListener('touchcancel',endTouch,{passive:true});
  /* le clic qui suit un appui long ne doit pas ouvrir la fiche produit */
  document.addEventListener('click',e=>{
    if(Date.now()<suppressClickUntil&&(tip.contains(e.target)||targetOf(e.target))){suppressClickUntil=0;e.preventDefault();e.stopPropagation();}
  },true);
  /* menu contextuel : bloqué uniquement pendant un appui sur une cible, ou juste après un appui long réussi */
  document.addEventListener('contextmenu',e=>{
    if(!(touchOn||lpShown||Date.now()<suppressMenuUntil))return;
    if(tip.contains(e.target)||targetOf(e.target))e.preventDefault();
  });

  new MutationObserver(()=>{if(!sched)sched=requestAnimationFrame(()=>{sched=0;decorate();});}).observe(document.body,{childList:true,subtree:true});
  decorate();
}

/* Marque un nom de produit dans du HTML construit à la main : PT(id) ou PT(id,'libellé'). */
window.PT=function(pid,label){return '<span class="tipt" data-tip="p:'+esc(pid)+'" tabindex="0">'+esc(label==null?PN(pid):label)+'</span>';};
if(window.Officine)Officine.on('session-reset',()=>{hide();if(tip)tip.replaceChildren();});
window.OfficineTip={version:VERSION,build,priceInfo,formulasOf,evalFormula,profit,buyKnown:p=>priceInfo(p,'buy').state!=='unknown',show:(el,pid,x,y)=>show({el,id:pid},x,y,false),hide};
if(document.body)init();else document.addEventListener('DOMContentLoaded',init);
})();