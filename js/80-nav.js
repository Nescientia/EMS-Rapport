/* js/80-nav.js v1 : navigation en 6 rubriques avec sous-onglets. Les droits ne sont PAS recalculés ici :
   on relit, page par page, ce que renderNav() d'origine a affiché pour le rôle courant (pages et compteurs). */
(function(){
'use strict';
if(window.OfficineNav||!window.Officine)return;
const SECTIONS=[
 {key:'dash',label:'Tableau de bord',icon:'▦',pages:['dash']},
 {key:'med',label:'Médecine',icon:'☥',pages:['patients','consult']},
 {key:'cpt',label:'Comptoir',icon:'🧾',pages:['orders','inv','purch']},
 {key:'alc',label:'Alchimie',icon:'⚗',pages:['stock','recipes','atelier','tarifs']},
 {key:'fin',label:'Finances',icon:'📈',pages:['stats','charges','salaries']},
 {key:'adm',label:'Administration',icon:'⚙',pages:['journal','settings']}
];
let LAST={},VIS=[],CUR=[];
const st=document.createElement('style');
st.textContent='#subnav{display:flex;gap:2px;padding:0 14px;background:var(--pan);border-bottom:1px solid var(--line);overflow-x:auto;flex-shrink:0}#subnav[hidden]{display:none}'+
 '#subnav .sn{background:none;border:0;border-bottom:2px solid transparent;border-radius:0;padding:8px 14px;font-size:12.5px;font-weight:600;color:var(--tx2);cursor:pointer}'+
 '#subnav .sn:hover{color:var(--tx);background:none;border-bottom-color:transparent}#subnav .sn.on{color:var(--or2);border-bottom-color:var(--or)}'+
 '#subnav .sn b{margin-left:6px;background:var(--or);color:#2a1a08;font-size:9.5px;padding:0 5px;border-radius:8px}'+
 '#subnav .sn:focus-visible,nav a:focus-visible{outline:2px solid var(--or);outline-offset:-2px}';
document.head.appendChild(st);
const PAGE=k=>PAGES.find(p=>p[0]===k);

/* Pages que l'ancienne navigation a affichées pour ce rôle, avec leur compteur (<b>n</b>). */
function readOld(nav){
  const out=[];
  nav.querySelectorAll('a').forEach(a=>{
    const m=/go\('([A-Za-z0-9_-]+)'\)/.exec(a.getAttribute('onclick')||'');if(!m)return;
    const b=a.querySelector('b');out.push({key:m[1],badge:b?(parseInt(b.textContent,10)||0):0});
  });
  return out;
}
function plan(vis){
  const by=new Map(vis.map(v=>[v.key,v])),placed=new Set(),secs=SECTIONS.map(s=>{const keys=s.pages.filter(k=>by.has(k));keys.forEach(k=>placed.add(k));return {...s,keys,by};});
  const extra=vis.map(v=>v.key).filter(k=>!placed.has(k));
  if(extra.length)secs[secs.length-1].keys.push(...extra);              /* page ajoutée plus tard : rangée, jamais perdue */
  return secs.filter(s=>s.keys.length);
}
function build(){
  const nav=document.getElementById('nav');if(!nav)return;
  const vis=readOld(nav);if(!vis.length)return;                          /* lecture impossible : la navigation d'origine reste en place */
  VIS=vis.map(v=>v.key);CUR=plan(vis);
  const active=CUR.find(s=>s.keys.includes(page));
  if(active)LAST[active.key]=page;
  nav.innerHTML=CUR.map(s=>{
    const n=s.keys.reduce((a,k)=>a+s.by.get(k).badge,0),names=s.keys.map(k=>(PAGE(k)||[])[2]||k).join(', ');
    return '<a role="button" tabindex="0" data-sec="'+s.key+'" title="'+esc(names)+'" class="'+(active&&active.key===s.key?'on':'')+'" onclick="OfficineNav.open(\''+s.key+'\')"><i>'+s.icon+'</i>'+esc(s.label)+(n?'<b>'+n+'</b>':'')+'</a>';
  }).join('');
  drawSub(active);
}
function drawSub(active){
  const sub=document.getElementById('subnav');if(!sub)return;
  if(!active||active.keys.length<2){sub.hidden=true;sub.replaceChildren();return;}
  sub.hidden=false;sub.setAttribute('role','tablist');
  sub.innerHTML=active.keys.map(k=>{
    const b=active.by.get(k).badge,p=PAGE(k)||[k,'',k];
    return '<button class="sn'+(k===page?' on':'')+'" role="tab" aria-selected="'+(k===page)+'" data-k="'+esc(k)+'" onclick="go(\''+esc(k)+'\')">'+esc(p[2])+(b?'<b>'+b+'</b>':'')+'</button>';
  }).join('');
}
function open(sec){
  const s=CUR.find(x=>x.key===sec);if(!s)return;
  go((LAST[sec]&&s.keys.includes(LAST[sec]))?LAST[sec]:s.keys[0]);        /* go() applique ses propres contrôles d'accès */
}
Officine.wrap('renderNav',old=>function(){const r=old.apply(this,arguments);try{build();}catch(e){console.error('[Officine] navigation',e);}return r;});
document.addEventListener('keydown',e=>{
  const a=e.target&&e.target.closest?e.target.closest('nav a[data-sec]'):null;
  if(a&&(e.key==='Enter'||e.key===' ')){e.preventDefault();open(a.dataset.sec);return;}
  const t=e.target&&e.target.closest?e.target.closest('#subnav .sn'):null;
  if(t&&(e.key==='ArrowRight'||e.key==='ArrowLeft')){
    const all=[...document.querySelectorAll('#subnav .sn')],i=all.indexOf(t),n=all[(i+(e.key==='ArrowRight'?1:all.length-1))%all.length];
    if(n){e.preventDefault();n.focus();}
  }
});
Officine.on('session-reset',()=>{LAST={};VIS=[];CUR=[];const s=document.getElementById('subnav');if(s){s.hidden=true;s.replaceChildren();}});
(function init(){
  const main=document.querySelector('main'),wrap=main&&main.querySelector('.wrap');
  if(!main||!wrap||document.getElementById('subnav'))return;
  const sub=document.createElement('div');sub.id='subnav';sub.hidden=true;main.insertBefore(sub,wrap);
})();
window.OfficineNav={version:1,open,visible:()=>VIS.slice(),sections:()=>CUR.map(s=>({key:s.key,pages:s.keys.slice()}))};
})();
