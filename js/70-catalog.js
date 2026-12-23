/* js/70-catalog.js v2 : catalogue protégé (coûts réservés aux administrateurs et membres), formulations, effets, alias.
   Compatible AVANT et APRÈS 08c. Nécessite 08b installé (colonnes explicites). */
(function(){
'use strict';
if(!window.Officine||(window.OfficineCatalog&&window.OfficineCatalog.version>=2))return;
const PCOLS='id,name,family,category,weight,value,sell_price,sell_price_known,lot,sellable,active,threshold,notes,archived,created_at,updated_at,created_by,updated_by';
const ACOLS='id,num,product_id,qty,status,alchimiste,order_ref,created_at,done_at,created_by,produced_qty,variant_id';
const INFO={protected:null,probe:null};
let EXTRAS={info:new Map(),variants:new Map(),aliases:new Map()},CAT_CHANNEL=null,hiddenAt=0,sched=0,running=false,again=false,wantRender=false;
const idKey=()=>sessionKey();
const msg=e=>(e&&e.message)||String(e);
const missing=e=>/PGRST202|42883|Could not find|does not exist|schema cache/i.test(msg(e)+' '+((e&&e.code)||''));
const push=(m,k,v)=>{const a=m.get(k);if(a)a.push(v);else m.set(k,[v]);};

/* Lecture privée : réponse ignorée si l'identité a changé pendant l'appel (course session ou rôle). */
async function privateRows(fn,table,cols){
  if(!canFinance())return null;
  const key=idKey();let rows=null;
  try{rows=await withTimeout(rpc(fn,{}),15000,'Délai dépassé');}
  catch(e){
    if(!missing(e))throw new Error('Données de coût indisponibles : '+msg(e));
    const r=await SB.from(table).select(cols).order('id');           /* avant 08c ou 08d uniquement */
    rows=r.error?null:r.data;
  }
  return key===idKey()?rows:null;
}
const loadCosts=async()=>{const r=await privateRows('fn_officine_catalog_costs','products','id,buy_price,buy_price_known');return r&&r.map(x=>x.b!==undefined?x:{id:x.id,b:x.buy_price,k:x.buy_price_known});};
const loadACosts=async()=>{const r=await privateRows('fn_officine_atelier_costs','atelier_orders','id,cost');return r&&r.map(x=>x.c!==undefined?x:{id:x.id,c:x.cost,p:null});};
async function loadExtras(){
  const x={info:new Map(),variants:new Map(),aliases:new Map()};
  try{
    const [inf,vars,vl,al]=await Promise.all([SB.from('officine_recipe_info').select('*').order('product_id'),q('recipe_variants'),q('recipe_variant_lines'),q('officine_product_aliases')]);
    if(inf.error)throw inf.error;
    (inf.data||[]).forEach(r=>x.info.set(r.product_id,r));
    const lines=new Map();vl.forEach(l=>push(lines,l.variant_id,{pid:l.ingredient_id,qty:num(l.qty)}));
    vars.forEach(v=>push(x.variants,v.product_id,{...v,lines:lines.get(v.id)||[]}));
    al.forEach(a=>push(x.aliases,a.product_id,a.alias));
  }catch(e){console.warn('[Officine] formulations indisponibles (08b non installé ?)',e);}
  return x;
}
Officine.wrap('q',old=>async function(table,cols){
  if(table==='products'){
    const key=idKey();
    const [rows,extras,costs]=await Promise.all([old.call(this,table,cols||PCOLS),loadExtras(),loadCosts()]);
    if(costs){const m=new Map(costs.map(c=>[c.id,c]));rows.forEach(r=>{const c=m.get(r.id);if(c){r.buy_price=c.b;r.buy_price_known=c.k;}});}
    if(key===idKey())EXTRAS=extras;return rows;
  }
  if(table==='atelier_orders'){
    const [rows,costs]=await Promise.all([old.call(this,table,cols||ACOLS),loadACosts()]);
    if(costs){const m=new Map(costs.map(c=>[c.id,c]));rows.forEach(r=>{const c=m.get(r.id);if(c){r.cost=c.c;r.cost_partial=c.p;}});}
    return rows;
  }
  return old.call(this,table,cols);
});
/* Aucun chargement ne s'applique à une identité périmée : les chargements sont sérialisés et rejoués si l'identité change. */
Officine.wrap('loadSharedData',old=>async function(doRender){
  if(doRender)wantRender=true;
  if(running){again=true;return;}
  running=true;
  try{do{again=false;
    if(!CURRENT_PROFILE||!CURRENT_PROFILE.actif||SIGNING_OUT)break;          /* aucun utilisateur actif : aucun chargement */
    const key=idKey(),w=wantRender;wantRender=false;await old.call(this,w);
    if(key!==idKey()){again=true;wantRender=wantRender||w;}
  }while(again);}
  finally{running=false;}
});
Officine.wrap('mapProduct',old=>function(p,ri){
  const o=old.call(this,p,ri),x=EXTRAS,info=x.info.get(p.id)||null;
  o.buyKnown=p.buy_price_known;o.sellKnown=p.sell_price_known;
  if(p.buy_price===undefined)o.buyPrice=null;                       /* non autorisé : jamais présenté comme 0 */
  o.aliases=x.aliases.get(p.id)||[];
  o.meta=info?{effect:info.effect||'',duration:info.duration||'',group:info.grp||'',source:info.source||'',reference:info.reference||''}:null;
  const all=x.variants.get(p.id)||[];o.variantsAll=all;
  const vs=all.filter(v=>!v.archived).sort((a,b)=>(a.sort-b.sort)||String(a.label).localeCompare(String(b.label),'fr'));
  const list=[];
  if(o.recipe.length)list.push({label:(info&&info.default_label)||'',yield:o.recipeYield,lines:o.recipe,variantId:null});
  vs.forEach(v=>list.push({label:v.label,yield:num(v.yield_qty),lines:v.lines,variantId:v.id}));
  if(list.length>1&&!list[0].label)list[0].label='Formulation principale';
  o.formulas=list.length?list:null;
  return o;
});
Officine.wrap('mapAtelier',old=>function(x){
  const o=old.call(this,x);o.variantId=x.variant_id||null;
  if(x.cost===undefined||x.cost===null)o.cost=null;                 /* absent ou non autorisé : jamais 0 */
  else{o.cost=num(x.cost);o.costPartial=(x.cost_partial===undefined||x.cost_partial===null)?null:!!x.cost_partial;}
  return o;
});

/* ---------- temps réel (inchangé par rapport à la v1) ---------- */
function probe(){
  if(!INFO.probe)INFO.probe=(async()=>{
    try{await rpc('fn_officine_catalog_info',{});INFO.protected=true;}
    catch(e){if(missing(e))INFO.protected=false;else{INFO.protected=null;INFO.probe=null;}}
    return INFO.protected;
  })();
  return INFO.probe;
}
function startNew(){
  if(typeof SHARED_CHANNEL!=='undefined'&&SHARED_CHANNEL)SB.removeChannel(SHARED_CHANNEL);
  if(CAT_CHANNEL){SB.removeChannel(CAT_CHANNEL);CAT_CHANNEL=null;}
  const reload=()=>{if(!statsOnly())scheduleSharedReload();};
  const core=['stock','stock_movements','recipes','recipe_lines','patients','consultations','consultation_items','orders','order_lines','invoices','invoice_lines','payments','purchases','purchase_lines','journal','app_settings','profiles','officine_expenses','officine_reminders','officine_expense_payments'];
  const list=statsOnly()?core.filter(t=>t==='profiles'):core;const ch=SB.channel('officine-shared');
  list.forEach(t=>ch.on('postgres_changes',{event:'*',schema:'public',table:t,...(t==='profiles'?{filter:'user_id=eq.'+currentUserId()}:{})},t==='profiles'?refreshAccess:reload));
  ch.subscribe(s=>{const st=document.getElementById('saveSt');if(st)st.textContent=s==='SUBSCRIBED'?'temps réel':'connexion…';});
  SHARED_CHANNEL=ch;
  if(statsOnly())return;const c2=SB.channel('officine-catalog');
  c2.on('postgres_changes',{event:'INSERT',schema:'public',table:'officine_catalog_events'},reload);
  ['recipe_variants','recipe_variant_lines','officine_recipe_info','officine_product_aliases'].forEach(t=>c2.on('postgres_changes',{event:'*',schema:'public',table:t},reload));
  c2.subscribe();CAT_CHANNEL=c2;
}
Officine.wrap('startRealtime',old=>function(){const self=this,key=idKey();if(!CURRENT_PROFILE?.actif||SIGNING_OUT)return;probe().then(p=>{if(key!==idKey()||!CURRENT_PROFILE?.actif||SIGNING_OUT)return;if(p===false&&!statsOnly())old.call(self);else startNew();});});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)hiddenAt=Date.now();
  else if(hiddenAt&&Date.now()-hiddenAt>60000&&DB&&!statsOnly()&&CURRENT_PROFILE&&CURRENT_PROFILE.actif)scheduleSharedReload();
});
setInterval(()=>{if(!document.hidden&&DB&&!statsOnly()&&CURRENT_PROFILE&&CURRENT_PROFILE.actif)scheduleSharedReload();},300000);

/* ---------- interface recrue : aucun montant d'achat affiché (la protection réelle est dans la base) ---------- */
const isRecrue=()=>!!CURRENT_PROFILE&&CURRENT_PROFILE.actif&&!CURRENT_PROFILE.stats_only&&CURRENT_PROFILE.role==='recrue';
function dropCols(table,labels){
  const idx=[...table.querySelectorAll('thead th')].map((t,i)=>labels.includes(t.textContent.trim())?i:-1).filter(i=>i>=0).reverse();
  if(!idx.length)return;
  table.querySelectorAll('tr').forEach(tr=>{const c=[...tr.children];idx.forEach(i=>{if(c[i]&&c[i].colSpan<=1)c[i].remove();});});
}
function strip(){
  if(!isRecrue())return;
  document.querySelectorAll('#view table,#drB table').forEach(t=>dropCols(t,['Prix achat','Marge','Marge %','Coût unitaire']));
  document.querySelectorAll('#view .kpi,#drB .kpi').forEach(k=>{const l=((k.querySelector('.k')||{}).textContent||'').trim();if(/^(Coût total d'achat|Marge potentielle)/.test(l))k.remove();});
  document.querySelectorAll('#drB .kv>div').forEach(d=>{if((((d.querySelector('span')||{}).textContent)||'').trim()==='Prix achat')d.remove();});
  document.querySelectorAll('#drB .f').forEach(f=>{const l=f.querySelector('label');if(l&&/^Prix d.achat$/i.test(l.textContent.trim()))f.remove();});
  document.querySelectorAll('#view .small').forEach(s=>{if(/Coût de revient/.test(s.textContent)&&s.closest('div[style*="background:#100c08"]'))s.remove();});
  document.querySelectorAll('#view td[style*="width:110px"]').forEach(td=>td.remove());
}
new MutationObserver(()=>{if(!isRecrue()||sched)return;sched=requestAnimationFrame(()=>{sched=0;strip();});}).observe(document.body,{childList:true,subtree:true});
Officine.on('render',strip);
Officine.on('session-reset',()=>{try{if(CAT_CHANNEL){SB.removeChannel(CAT_CHANNEL);CAT_CHANNEL=null;}}catch(e){}try{if(SHARED_CHANNEL){SB.removeChannel(SHARED_CHANNEL);SHARED_CHANNEL=null;}}catch(e){}EXTRAS={info:new Map(),variants:new Map(),aliases:new Map()};});
window.OfficineCatalog={version:2,probe,strip};
})();
