/* Préférences et finitions visuelles. Aucun accès aux données, aux droits ou au réseau. */
(function(){
'use strict';
const root=document.documentElement, THEME='officine-design-theme', COMPACT='officine-design-compact', MOTION='officine-design-motion';
const themes={imperium:'Imperium',arcanum:'Arcanum',scriptorium:'Scriptorium'};
const colors={imperium:['#14202d','#d7a46d'],arcanum:['#2b2034','#f3ad6f'],scriptorium:['#efe6d4','#414b78']};
const $=id=>document.getElementById(id);
const read=(k,f)=>{try{return localStorage.getItem(k)??f}catch(_){return f}};
const write=(k,v)=>{try{localStorage.setItem(k,String(v))}catch(_){}};
const valid=t=>Object.prototype.hasOwnProperty.call(themes,t);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let theme=valid(root.dataset.theme)?root.dataset.theme:'imperium',compact=read(COMPACT,'false')==='true',animate=read(MOTION,'true')==='true';
function setTheme(t,persist){
 if(!valid(t))return;theme=t;root.dataset.theme=t;
 document.querySelectorAll('[data-set-theme]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.setTheme===t)));
 document.querySelectorAll('[data-theme-name]').forEach(x=>x.textContent=themes[t]);
 const seal=$('i-seal'),favicon=$('officine-favicon');
 if(seal&&favicon){const c=colors[t],svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="10" fill="${c[0]}"/><g fill="none" stroke="${c[1]}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${seal.innerHTML}</g></svg>`;favicon.href='data:image/svg+xml,'+encodeURIComponent(svg)}
 if(persist)write(THEME,t);
}
function setBanner(persist){
 $('banner')?.classList.toggle('compact',compact);$('banner-toggle')?.setAttribute('aria-expanded',String(!compact));
 const label=$('banner-toggle-label');if(label)label.textContent=compact?'Déployer la bannière':'Réduire la bannière';if(persist)write(COMPACT,compact);
}
function setMotion(persist){
 const effective=animate&&!reduced.matches;root.dataset.animate=String(effective);
 document.querySelectorAll('[data-motion]').forEach(b=>{b.textContent=reduced.matches?'Animations : réduites (système)':'Animations : '+(effective?'actives':'désactivées');b.setAttribute('aria-pressed',String(effective));b.disabled=reduced.matches});
 if(!effective)$('transition-fx')?.classList.remove('play');if(persist)write(MOTION,animate);
}
function playFx(){if(root.dataset.animate!=='true')return;const fx=$('transition-fx');if(!fx)return;fx.classList.remove('play');void fx.offsetWidth;fx.classList.add('play')}
const groups={dash:'dash',med:'med',cpt:'cpt',alc:'alc',fin:'fin',adm:'gear'};
const pages={dash:'dash',patients:'med',consult:'med',orders:'order',inv:'invoice',purch:'basket',stock:'box',recipes:'alc',atelier:'gear',tarifs:'tag',stats:'chart',charges:'fin',salaries:'fin',journal:'book',settings:'gear'};
function icon(id){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use');svg.setAttribute('class','symbol'+(id==='gear'?' gear':''));svg.setAttribute('aria-hidden','true');use.setAttribute('href','#i-'+id);svg.appendChild(use);return svg}
// Remplace les pictogrammes de présentation sans changer le texte d'origine ni les actions.
const glyphs={'⚠':['alert','Alerte'],'📜':['order','Commande'],'🧾':['invoice','Facture'],'✚':['med','Consultation'],'⚗':['alc','Alchimie'],'🕮':['book','Journal'],'🧺':['basket','Panier'],'🛒':['basket','Achats'],'📦':['box','Stock'],'🏷':['tag','Tarifs'],'🖨':['print','Imprimer'],'📄':['invoice','Document'],'🛠':['gear','Atelier'],'⚙':['gear','Paramètres'],'📈':['chart','Statistiques'],'±':['move','Mouvement'],'👥':['people','Membres']};
const glyphTargets='.ph,#topAct button,#mdT,#drT,#view button,#mdB button,#drB button,#mdF button,#drF button,#cartBtn';
function iconify(el){
 const first=el.firstChild;if(!first||first.nodeType!==3)return;
 const str=first.nodeValue,g=Object.keys(glyphs).find(k=>str.startsWith(k));if(!g)return;
 const [id,label]=glyphs[g],prefix=g+(/[\uFE0E\uFE0F]/.test(str.charAt(g.length))?str.charAt(g.length):''),rest=str.slice(prefix.length);
 const hidden=document.createElement('span');hidden.className='glyph-original';hidden.setAttribute('aria-hidden','true');hidden.textContent=prefix;
 const svg=icon(id);svg.classList.add('ui-glyph');
 if(el.tagName==='BUTTON'&&!rest.trim()&&!el.getAttribute('aria-label')&&!el.getAttribute('title'))el.setAttribute('aria-label',label);
 first.replaceWith(hidden,svg,document.createTextNode(rest));
}
function decorateGlyphs(node){if(node?.nodeType!==1)return;if(node.matches(glyphTargets))iconify(node);node.querySelectorAll(glyphTargets).forEach(iconify)}
function decorateNav(){
 $('nav')?.querySelectorAll('a').forEach(a=>{
  const old=/go\('([a-z0-9_-]+)'\)/i.exec(a.getAttribute('onclick')||'');const id=groups[a.dataset.sec]||(old&&pages[old[1]]);const i=a.querySelector('i');
  if(id&&i&&!i.querySelector('svg'))i.replaceChildren(icon(id));
  if(a.classList.contains('on'))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
 });
 $('subnav')?.querySelectorAll('.sn[data-k]').forEach(b=>{const id=pages[b.dataset.k];if(id&&!b.querySelector('svg'))b.prepend(icon(id))});
}
let lastPage=null;
function afterRender(){
 decorateNav();const active=$('nav')?.querySelector('a.on'),current=typeof page==='string'?page:null;
 const mark=$('page-icon');if(mark)mark.setAttribute('href','#i-'+(pages[current]||groups[active?.dataset.sec]||'dash'));
 if(!document.body.classList.contains('auth-lock')&&lastPage!==null&&current!==lastPage)playFx();lastPage=current;
}
function init(){
 setTheme(theme,false);setBanner(false);setMotion(false);decorateNav();
 document.querySelectorAll('[data-set-theme]').forEach(b=>b.addEventListener('click',()=>setTheme(b.dataset.setTheme,true)));
 $('banner-toggle')?.addEventListener('click',()=>{compact=!compact;setBanner(true)});
 document.querySelectorAll('[data-motion]').forEach(b=>b.addEventListener('click',()=>{animate=!animate;setMotion(true)}));
 if(reduced.addEventListener)reduced.addEventListener('change',()=>setMotion(false));else reduced.addListener?.(()=>setMotion(false));
 window.addEventListener('storage',e=>{if(e.key===THEME)setTheme(valid(e.newValue)?e.newValue:'imperium',false);else if(e.key===COMPACT){compact=e.newValue==='true';setBanner(false)}else if(e.key===MOTION){animate=e.newValue!=='false';setMotion(false)}});
 if(window.Officine){Officine.on('render',afterRender);Officine.on('session-reset',()=>{lastPage=null;$('transition-fx')?.classList.remove('play')})}
 // Certains rechargements rafraîchissent directement le menu. Décor idempotent sans toucher aux droits.
 const observer=new MutationObserver(decorateNav);for(const n of [$('nav'),$('subnav')])if(n)observer.observe(n,{childList:true});
 const glyphObserver=new MutationObserver(records=>{for(const r of records){if(r.target.nodeType===1&&r.target.matches(glyphTargets))iconify(r.target);for(const n of r.addedNodes)decorateGlyphs(n)}});
 for(const n of [$('view'),$('topAct'),$('md'),$('dr'),$('cartBtn')])if(n){decorateGlyphs(n);glyphObserver.observe(n,{childList:true,subtree:true})}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
