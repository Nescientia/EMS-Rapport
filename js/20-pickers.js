/* js/20-pickers.js v3 : saisie de produits avec suggestions. Le <select> reste en place (masqué) et garde sa valeur ;
   le code existant lit select.value et reçoit « change » lors d'une VRAIE sélection uniquement. */
(function(){
'use strict';
if(window.OfficinePicker)return;
const SELECTS='select.il-p,select.ol-p,select.pu-p,select.ci-p,select.rp,select.cart-add,#aP,#fP,#naP';
const MAXROWS=60;
let pop=null,cur=null;
const css=document.createElement('style');
css.textContent=`
.opick{position:relative;min-width:0}.opick-in{width:100%}select.opick-hidden{display:none!important}
#opick-pop{position:fixed;z-index:80;display:none;overflow-y:auto;overscroll-behavior:contain;background:var(--pan2);border:1px solid var(--or);border-radius:6px;box-shadow:0 10px 30px rgba(0,0,0,.6);font-size:12px}
#opick-pop.on{display:block}
#opick-pop .r{display:flex;gap:8px;justify-content:space-between;align-items:baseline;padding:6px 10px;cursor:pointer;border-bottom:1px solid #241c14}
#opick-pop .r:last-child{border-bottom:0}#opick-pop .r.act,#opick-pop .r:hover{background:#2b2118}
#opick-pop .r .n{font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis}#opick-pop .r .m{color:var(--tx2);font-size:11px;white-space:nowrap}
#opick-pop .ok{color:var(--vert)}#opick-pop .ko{color:var(--rouge)}#opick-pop .none{padding:10px;color:var(--gris);cursor:default}`;
document.head.appendChild(css);
const E=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=v=>String(v==null?'':v).toLowerCase().replace(/œ/g,'oe').replace(/æ/g,'ae').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
/* Prix proposé : vente, sauf article reçu en troc (« Reçu / crédit ») et achats = prix d'achat. */
const mode=sel=>{
  if(sel.matches('.il-p')){const row=sel.closest('.ivl'),dir=row&&row.querySelector('.il-dir');return (dir&&dir.value==='in')?'buy':'sell';}
  return sel.matches('.ol-p,.ci-p,.cart-add')?'sell':sel.matches('.pu-p')?'buy':'';
};
function label(id){if(!id||!DB)return '';const p=DB.products.find(x=>x.id===id);return p?p.name+(p.archived?' (archivé)':''):'';}
function priceText(p,m){
  if(!m||(m==='buy'&&!canFinance()))return '';
  const raw=num(m==='buy'?p.buyPrice:p.sellPrice);
  const pi=(window.OfficineTip&&OfficineTip.priceInfo)?OfficineTip.priceInfo(p,m):{state:raw>0?'set':'unknown',v:raw};
  return (m==='buy'?'Achat ':'Vente ')+(pi.state==='unknown'?'Ø':fmt(pi.v)+' '+DB.settings.currency);
}
/* Candidats = options déjà présentes dans la liste : archivés exclus, sauf celui déjà choisi dans un ancien document. */
function build(sel){
  if(!DB)return [];
  const byId=new Map(DB.products.map(p=>[p.id,p])),out=[];
  for(const o of sel.options){if(!o.value)continue;const p=byId.get(o.value);if(!p)continue;out.push({id:p.id,p,nk:norm(p.name+' '+(p.aliases||[]).join(' ')),ck:norm(p.category||'')});}
  return out.sort((a,b)=>a.p.name.localeCompare(b.p.name,'fr'));
}
function filter(cands,text){
  const q=norm(text);if(!q)return cands.map(c=>({c,s:1}));
  const words=q.split(' '),res=[];
  for(const c of cands){
    let s=0;
    if(norm(c.p.name)===q)s=100;else if(c.nk.startsWith(q))s=80;
    else if(words.every(w=>(' '+c.nk).includes(' '+w)))s=60;
    else if(words.every(w=>c.nk.includes(w)))s=40;
    else if(words.every(w=>c.nk.includes(w)||c.ck.includes(w)))s=20;
    if(s)res.push({c,s});
  }
  return res.sort((a,b)=>b.s-a.s||a.c.p.name.localeCompare(b.c.p.name,'fr'));
}
function rowHtml(r,i,m){
  const p=r.c.p,q=qty(p.id),pt=priceText(p,m);
  return '<div class="r'+(i===cur.active?' act':'')+'" role="option" id="opk-'+i+'" aria-selected="'+(i===cur.active)+'" data-i="'+i+'" data-tip="p:'+E(p.id)+'">'+
    '<span class="n">'+E(p.name)+(p.archived?' <span class="tag t-n">Archivé</span>':'')+'</span>'+
    '<span class="m"><span class="tag '+(FCL[p.family]||'t-autre')+'">'+E(p.family)+'</span> <b class="'+(q>0?'ok':'ko')+'">'+(q>0?fmt(q):'rupture')+'</b>'+(pt?' · '+E(pt):'')+'</span></div>';
}
function renderPop(){
  const o=cur;if(!o||!pop)return;
  o.res=filter(o.cands,o.q);
  if(o.active>=Math.min(o.res.length,MAXROWS))o.active=Math.min(o.res.length,MAXROWS)-1;
  const m=mode(o.sel),shown=o.res.slice(0,MAXROWS);
  pop.innerHTML=shown.length?shown.map((r,i)=>rowHtml(r,i,m)).join('')+(o.res.length>MAXROWS?'<div class="none">'+(o.res.length-MAXROWS)+' autres résultats : précisez la recherche.</div>':''):'<div class="none">Aucun produit ne correspond.</div>';
  if(o.active>=0)o.inp.setAttribute('aria-activedescendant','opk-'+o.active);else o.inp.removeAttribute('aria-activedescendant');
  place();
}
function highlight(){
  if(!pop||!cur)return;
  pop.querySelectorAll('.r').forEach((el,i)=>{const a=i===cur.active;el.classList.toggle('act',a);el.setAttribute('aria-selected',String(a));});
  if(cur.active>=0)cur.inp.setAttribute('aria-activedescendant','opk-'+cur.active);else cur.inp.removeAttribute('aria-activedescendant');
}
const scrollActive=()=>{const el=pop&&pop.querySelector('.r.act');if(el)el.scrollIntoView({block:'nearest'});};
function place(){
  const o=cur;if(!o||!pop)return;
  if(!document.contains(o.inp)){close();return;}
  const r=o.inp.getBoundingClientRect(),vw=document.documentElement.clientWidth,vh=document.documentElement.clientHeight;
  const w=Math.min(Math.max(r.width,340),vw-16),left=Math.max(8,Math.min(r.left,vw-w-8));
  const below=vh-r.bottom-8,above=r.top-8,up=below<180&&above>below;
  pop.style.width=w+'px';pop.style.left=left+'px';pop.style.maxHeight=Math.max(120,Math.min(320,up?above:below))+'px';
  if(up){pop.style.top='auto';pop.style.bottom=(vh-r.top+4)+'px';}else{pop.style.bottom='auto';pop.style.top=(r.bottom+4)+'px';}
}
function wirePop(){
  pop.addEventListener('mousedown',e=>e.preventDefault());
  pop.addEventListener('pointerdown',()=>{if(cur)cur.keep=true;});
  const release=()=>{const o=cur;setTimeout(()=>{if(o&&o.keep){o.keep=false;if(document.activeElement!==o.inp)finalize(o);}},350);};
  pop.addEventListener('pointerup',release);pop.addEventListener('pointercancel',release);
  pop.addEventListener('click',e=>{const row=e.target.closest('.r');if(!row||!cur)return;const o=cur,r=o.res[+row.dataset.i];if(r){o.keep=false;choose(o,r.c.id);}});
  pop.addEventListener('pointermove',e=>{const row=e.target.closest('.r');if(row&&cur&&+row.dataset.i!==cur.active){cur.active=+row.dataset.i;highlight();}});
}
function open(o,text){
  if(cur&&cur!==o)close();
  cur=o;o.cands=build(o.sel);o.q=text||'';o.active=-1;
  if(!pop){pop=document.createElement('div');pop.id='opick-pop';pop.setAttribute('role','listbox');document.body.appendChild(pop);wirePop();}
  pop.classList.add('on');o.inp.setAttribute('aria-expanded','true');o.inp.setAttribute('aria-controls','opick-pop');
  renderPop();
  if(!o.q){const i=o.res.findIndex(r=>r.c.id===o.sel.value);if(i>=0&&i<MAXROWS){o.active=i;renderPop();scrollActive();}}
}
function close(){
  if(!cur)return;
  cur.inp.setAttribute('aria-expanded','false');cur.inp.removeAttribute('aria-activedescendant');
  if(pop)pop.classList.remove('on');cur=null;
}
function setText(o){const id=o.sel.value;o.inp.value=label(id);o.typed=false;if(id)o.inp.setAttribute('data-tip','p:'+id);else o.inp.removeAttribute('data-tip');}
function choose(o,id){
  const sel=o.sel;
  if(sel.value!==id){sel.value=id;sel.dispatchEvent(new Event('change',{bubbles:true}));}
  setText(o);close();
}
/* À la sortie du champ : correspondance exacte unique = sélection ; vide = effacement ; sinon retour à la sélection actuelle. */
function finalize(o){
  if(o.finalizing)return;o.finalizing=true;
  try{
    const q=norm(o.inp.value);
    if(!q){if(o.sel.value)choose(o,'');else setText(o);}
    else{const m=build(o.sel).filter(c=>norm(c.p.name)===q||norm(label(c.id))===q);if(m.length===1&&m[0].id!==o.sel.value)choose(o,m[0].id);else setText(o);}
  }finally{o.finalizing=false;}
  if(cur===o)close();
}
function onKey(o,e){
  const isOpen=cur===o;
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();
    if(!isOpen){open(o,o.typed?o.inp.value:'');return;}
    const n=Math.min(o.res.length,MAXROWS);if(!n)return;
    o.active=e.key==='ArrowDown'?(o.active+1)%n:(o.active<=0?n-1:o.active-1);highlight();scrollActive();
  }else if(e.key==='Enter'){
    if(isOpen&&o.active>=0&&o.res[o.active]){e.preventDefault();choose(o,o.res[o.active].c.id);}
  }else if(e.key==='Escape'){
    /* Annule seulement la saisie non validée : la sélection (et son prix) reste inchangée, aucun « change ». */
    if(isOpen||o.typed){e.preventDefault();e.stopPropagation();setText(o);close();}
  }
}
function enhance(sel){
  if(sel.dataset.opick)return;sel.dataset.opick='1';
  const wrap=document.createElement('div');wrap.className='opick';if(sel.style.flex)wrap.style.flex=sel.style.flex;
  const inp=document.createElement('input');
  inp.type='text';inp.className='opick-in';inp.autocomplete='off';inp.spellcheck=false;inp.placeholder='Rechercher un produit…';inp.disabled=sel.disabled;
  inp.setAttribute('role','combobox');inp.setAttribute('aria-autocomplete','list');inp.setAttribute('aria-haspopup','listbox');inp.setAttribute('aria-expanded','false');inp.setAttribute('aria-label','Produit');
  wrap.appendChild(inp);sel.parentNode.insertBefore(wrap,sel);
  sel.classList.add('opick-hidden');sel.tabIndex=-1;sel.setAttribute('aria-hidden','true');
  const o={sel,inp,cands:[],res:[],q:'',active:-1,typed:false,keep:false,finalizing:false};
  setText(o);
  inp.addEventListener('focus',()=>{o.typed=false;open(o,'');setTimeout(()=>{try{inp.select();}catch(_){}},0);});
  inp.addEventListener('input',()=>{o.typed=true;if(cur!==o)open(o,inp.value);else o.q=inp.value;o.active=0;renderPop();if(!o.res.length){o.active=-1;highlight();}});
  inp.addEventListener('keydown',e=>onKey(o,e));
  inp.addEventListener('blur',()=>{if(o.keep)return;finalize(o);});
}
function scan(root){if(!(root instanceof Element))return;if(root.matches(SELECTS))enhance(root);root.querySelectorAll(SELECTS).forEach(enhance);}
window.addEventListener('resize',()=>{if(cur)place();});
window.addEventListener('scroll',e=>{if(cur&&(!pop||!pop.contains(e.target)))place();},true);
new MutationObserver(ms=>{for(const m of ms)m.addedNodes.forEach(scan);if(cur&&!document.contains(cur.inp))close();}).observe(document.body,{childList:true,subtree:true});
/* Panier : champ « Ajouter un produit » (couvre aussi la vente directe, qui part du panier). */
function cartPicker(){
  const body=document.getElementById('drB'),title=document.getElementById('drT');
  if(!body||!title||!title.textContent.includes('Panier')||body.querySelector('.cart-add')||!DB)return;
  const opts=DB.products.filter(p=>!p.archived).sort((a,b)=>a.name.localeCompare(b.name,'fr')).map(p=>'<option value="'+E(p.id)+'">'+E(p.name)+'</option>').join('');
  const box=document.createElement('div');box.className='f';
  box.innerHTML='<label>Ajouter un produit</label><select class="cart-add"><option value="">Choisir un produit</option>'+opts+'</select>';
  body.insertBefore(box,body.firstChild);
  const sel=box.querySelector('select');
  sel.addEventListener('change',()=>{if(sel.value){const id=sel.value;addCart(id,1);openCart();}});
}
if(window.Officine&&Officine.wrap&&Officine.wrap('openCart',old=>function(){const r=old.apply(this,arguments);cartPicker();return r;})){const b=document.getElementById('cartBtn');if(b)b.onclick=window.openCart;}
if(window.Officine)Officine.on('session-reset',()=>{close();if(pop)pop.replaceChildren();});
window.OfficinePicker={version:3,enhance,scan,norm,isOpen:()=>!!cur};
scan(document.body);
})();
