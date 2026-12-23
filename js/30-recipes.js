/* js/30-recipes.js v1 : onglet Recettes (tableau enrichi, recherche, rentabilité), production et Atelier par formulation.
   Nécessite js/10-tooltips.js v2 corrigé (OfficineTip.evalFormula) et js/00-core.js. */
(function(){
'use strict';
if(window.OfficineRecipes||!window.Officine)return;
if(!window.OfficineTip||!OfficineTip.evalFormula){console.warn('[Officine] js/30-recipes.js : js/10-tooltips.js (v2 corrigé) requis');return;}
const T=OfficineTip;
const norm=s=>(window.OfficinePicker&&OfficinePicker.norm)?OfficinePicker.norm(s):String(s==null?'':s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const R={q:'',ing:'',fam:'',grp:'',only:false,sort:'az'},AT={order:null};
const st=document.createElement('style');
st.textContent='.rcp .ok{color:var(--vert)}.rcp .ko{color:var(--rouge)}.rcp .nu{color:var(--gris)}.rcp .eff{max-width:250px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;color:var(--tx2);font-size:11px}';
document.head.appendChild(st);
const E=esc;
const sellV=p=>{const s=T.priceInfo(p,'sell');return s.state==='unknown'?null:s.v;};
const nl=(a,b,dir)=>a==null&&b==null?0:a==null?1:b==null?-1:dir*(a-b);

/* ---------- données ---------- */
function rows(){
  const out=[];
  DB.products.forEach(p=>{
    if(p.archived)return;
    const fl=T.formulasOf(p);
    fl.forEach(f=>{
      const e=T.evalFormula(f),pr=T.profit(p,e.cost);
      out.push({p,f,e,pr,multi:fl.length>1,
        text:norm([p.name].concat(p.aliases||[],[p.category,(p.meta&&p.meta.effect)||'',(p.meta&&p.meta.group)||'',f.label]).join(' ')),
        ings:f.lines.map(l=>{const ip=P(l.pid);return norm(PN(l.pid)+' '+((ip&&ip.aliases)||[]).join(' '));})});
    });
  });
  return out;
}
const fOf=(p,key)=>{const l=T.formulasOf(p);return l.find(f=>(f.variantId||'')===(key||''))||(l.length===1?l[0]:null);};

/* ---------- tableau ---------- */
function row(r){
  const p=r.p,f=r.f,e=r.e,pr=r.pr,fin=canFinance(),cu=E(DB.settings.currency),sv=T.priceInfo(p,'sell');
  const key=f.variantId||'';
  const ing=e.rows.map(x=>'<span class="'+(x.ok?'ok':'ko')+'">'+E(x.name)+' '+fmt(x.need)+' ('+fmt(x.av)+')</span>').join(', ');
  const mc=pr?(pr.m>0?'var(--vert)':pr.m<0?'var(--rouge)':'var(--tx)'):'var(--gris)';
  const eff=p.meta&&p.meta.effect;
  return '<tr class="clk" onclick="openProd(\''+p.id+'\')"><td><b>'+E(p.name)+'</b>'+(r.multi?'<div class="tiny" style="color:var(--or2)">'+E(f.label||'Formulation principale')+'</div>':'')+
   '<div class="tiny muted"><span class="tag '+(FCL[p.family]||'t-autre')+'">'+E(p.family)+'</span> '+E((p.meta&&p.meta.group)||p.category||'')+'</div></td>'+
   '<td>'+(eff?'<div class="eff">'+E(eff)+'</div>':'<span class="nu">Ø</span>')+'</td>'+
   '<td class="small">'+ing+'</td>'+
   '<td class="right mono">'+fmt(e.y)+'</td>'+
   '<td class="right mono '+(e.units>0?'ok':'ko')+'"><b>'+fmt(e.units)+'</b></td>'+
   (fin?'<td class="right mono '+(e.cost==null?'nu':'')+'">'+(e.cost==null?'Ø':fmt(e.cost))+'</td>':'')+
   '<td class="right mono '+(sv.state==='unknown'?'nu':'')+'">'+(sv.state==='unknown'?'Ø':fmt(sv.v))+'</td>'+
   (fin?'<td class="right mono" style="color:'+mc+'">'+(pr?(pr.m>0?'+':'')+fmt(pr.m):'Ø')+'</td><td class="right mono" style="color:'+(pr&&pr.pct!=null?mc:'var(--gris)')+'">'+(pr&&pr.pct!=null?(pr.pct>0?'+':'')+fmt(pr.pct)+' %':'Ø')+'</td>':'')+
   '<td class="right" style="white-space:nowrap"><button class="b-s" onclick="event.stopPropagation();OfficineRecipes.lot(\''+p.id+'\',\''+key+'\')">Lot</button> '+
   (canWrite()?'<button class="b-s b-or" onclick="event.stopPropagation();OfficineRecipes.produce(\''+p.id+'\',\''+key+'\')">Produire</button> <button class="b-s" onclick="event.stopPropagation();OfficineRecipes.atelier(\''+p.id+'\',\''+key+'\')">Atelier</button> ':'')+
   '<button class="b-i" title="Ajouter au panier" onclick="event.stopPropagation();addCart(\''+p.id+'\',1)">🧺</button></td></tr>';
}
function vRecipes(){
  document.getElementById('topAct').innerHTML=canWrite()?'<button class="b-or" onclick="openProduce()">⚗ Lancer une production</button><button onclick="openNewAtelier()">🛠 Nouvel ordre Atelier</button><button onclick="newRecipeProduct()">+ Produit avec recette</button>':'';
  const fin=canFinance(),all=rows(),q=norm(R.q).split(' ').filter(Boolean),ings=R.ing.split(/[,;]+/).map(norm).filter(Boolean);
  let l=all.filter(r=>(!R.fam||r.p.family===R.fam)&&(!R.grp||((r.p.meta&&r.p.meta.group)||'')===R.grp)&&(!R.only||r.e.units>0)&&q.every(w=>r.text.includes(w))&&ings.every(k=>r.ings.some(n=>n.includes(k))));
  const cmp={az:(a,b)=>a.p.name.localeCompare(b.p.name,'fr')||String(a.f.label).localeCompare(String(b.f.label),'fr'),
   cost:(a,b)=>nl(a.e.cost,b.e.cost,1),price:(a,b)=>nl(sellV(a.p),sellV(b.p),-1),
   profit:(a,b)=>nl(a.pr?a.pr.pct:null,b.pr?b.pr.pct:null,-1)||nl(a.pr?a.pr.m:null,b.pr?b.pr.m:null,-1)};
  l=l.slice().sort((a,b)=>(R.sort!=='az'?cmp[R.sort](a,b):0)||cmp.az(a,b));
  const groups=[...new Set(all.map(r=>(r.p.meta&&r.p.meta.group)||'').filter(Boolean))].sort();
  const sortOpts=[['az','Alphabétique'],['price','Prix de vente']].concat(fin?[['cost','Coût de production'],['profit','Rentabilité']]:[]);
  let h='<div class="rcp"><div class="pan pad row" style="margin-bottom:10px">'+
   '<input id="rq" placeholder="Nom, alias ou effet…" value="'+E(R.q)+'" style="flex:1;min-width:170px" oninput="OfficineRecipes.s(\'q\',this.value);preserveSearch(this,vRecipes)">'+
   '<input id="rIng" placeholder="Ingrédients (séparés par une virgule)" value="'+E(R.ing)+'" style="flex:1;min-width:190px" oninput="OfficineRecipes.s(\'ing\',this.value);preserveSearch(this,vRecipes)">'+
   '<select style="width:150px" onchange="OfficineRecipes.s(\'fam\',this.value);vRecipes()"><option value="">Toutes familles</option>'+FAM.map(f=>'<option'+(R.fam===f?' selected':'')+'>'+f+'</option>').join('')+'</select>'+
   (groups.length?'<select style="width:140px" onchange="OfficineRecipes.s(\'grp\',this.value);vRecipes()"><option value="">Tous effets</option>'+groups.map(g=>'<option'+(R.grp===g?' selected':'')+'>'+E(g)+'</option>').join('')+'</select>':'')+
   '<label class="chk" style="margin:0"><input type="checkbox" '+(R.only?'checked':'')+' onchange="OfficineRecipes.s(\'only\',this.checked);vRecipes()">Réalisables</label>'+
   '<select style="width:160px" onchange="OfficineRecipes.s(\'sort\',this.value);vRecipes()">'+sortOpts.map(o=>'<option value="'+o[0]+'"'+(R.sort===o[0]?' selected':'')+'>Tri : '+o[1]+'</option>').join('')+'</select>'+
   '<button class="b-s" onclick="OfficineRecipes.clear()">Effacer</button><span class="muted small">'+l.length+' formulation(s) sur '+all.length+'</span></div>';
  h+='<div class="pan scrollx"><table style="min-width:'+(fin?1180:900)+'px"><thead><tr><th>Préparation</th><th>Effet</th><th>Ingrédients : requis (en stock)</th><th class="right">Rend.</th><th class="right">Réalisables</th>'+
   (fin?'<th class="right">Coût unitaire</th>':'')+'<th class="right">Prix vente</th>'+(fin?'<th class="right">Marge</th><th class="right">Marge %</th>':'')+'<th class="right">Actions</th></tr></thead><tbody>'+
   (l.map(row).join('')||'<tr><td colspan="'+(fin?10:6)+'" class="empty">Aucune préparation ne correspond</td></tr>')+'</tbody></table></div>';
  if(fin)h+='<p class="small muted" style="margin-top:8px">Coût et marge : estimations d\'après les prix d\'achat renseignés. Ø : au moins un prix inconnu ou à confirmer, ou calcul impossible. Une marge nulle (0) est une vraie marge nulle. Aucun effet sur la trésorerie ni sur les statistiques réelles.</p>';
  h+='<div class="pan" style="margin-top:10px"><div class="ph">Ingrédients les plus sollicités</div>'+ingUsage()+'</div></div>';
  setContent('view',h);
}
window.vRecipes=vRecipes;

/* ---------- boîtes de dialogue (production, Atelier, lot) ---------- */
function syncV(pSel,vSel){
  const p=P(val(pSel)),s=document.getElementById(vSel);
  if(!s)return null;
  const fl=p?T.formulasOf(p):[];
  if(s.dataset.pid!==(p?p.id:'')){
    s.dataset.pid=p?p.id:'';
    s.innerHTML=(fl.length>1?'<option value="">Choisir la formulation</option>':'')+fl.map(f=>'<option value="'+E(f.variantId||'main')+'">'+E(f.label||'Formulation principale')+'</option>').join('');
  }
  const box=s.closest('.f');if(box)box.style.display=fl.length>1?'':'none';
  return {p,fl,f:fl.length===1?fl[0]:(fl.find(x=>(x.variantId||'main')===s.value)||null)};
}
function preview(pSel,vSel,nSel,boxId){
  const box=document.getElementById(boxId);if(!box)return;
  const s=syncV(pSel,vSel);let n=0;try{n=num(val(nSel));}catch(e){}
  if(!s||!s.p){box.innerHTML='<div class="empty">Choisissez un produit.</div>';return;}
  if(!s.f){box.innerHTML='<div class="empty">Choisissez la formulation à fabriquer.</div>';return;}
  if(!(n>0)){box.innerHTML='<div class="empty">Saisissez une quantité positive.</div>';return;}
  const y=num(s.f.yield)||1,rws=s.f.lines.map(l=>{const need=Number((num(l.qty)*n/y).toFixed(10)),av=qty(l.pid);return{name:PN(l.pid),need,av,miss:Math.max(0,Number((need-av).toFixed(10)))};});
  const miss=rws.filter(r=>r.miss>0);
  box.innerHTML='<div class="sep"></div><table><thead><tr><th>Ingrédient</th><th class="right">Nécessaire</th><th class="right">Disponible</th><th class="right">Manquant</th></tr></thead><tbody>'+
   rws.map(r=>'<tr><td>'+E(r.name)+'</td><td class="right mono">'+fmt(r.need)+'</td><td class="right mono">'+fmt(r.av)+'</td><td class="right mono '+(r.miss>0?'ko':'ok')+'"><b>'+fmt(r.miss)+'</b></td></tr>').join('')+'</tbody></table>'+
   (miss.length?'<div class="fiche" style="border-color:var(--rouge);margin-top:9px"><b class="ko">Ingrédients insuffisants : la production sera refusée.</b></div>':'<div class="fiche" style="border-color:var(--vert);margin-top:9px"><b class="ok">✓ Tous les ingrédients sont disponibles.</b></div>');
}
const prodOptions=pid=>'<option value="">Choisir</option>'+DB.products.filter(p=>!p.archived&&T.formulasOf(p).length).sort((a,b)=>a.name.localeCompare(b.name,'fr')).map(p=>'<option value="'+p.id+'"'+(p.id===pid?' selected':'')+'>'+E(p.name)+'</option>').join('');
function preselect(vSel,key){const s=document.getElementById(vSel);if(s&&key!==undefined&&[...s.options].some(o=>o.value===(key||'main')))s.value=key||'main';}

function produce(pid,key,n0){
  if(!canWrite())return noWrite();
  openM('⚗ Production','<div class="rcp"><div class="g g2"><div class="f"><label>Produit à fabriquer</label><select id="fP" onchange="OfficineRecipes.dlg()">'+prodOptions(pid)+'</select></div>'+
   '<div class="f"><label>Quantité à produire</label><input id="fN" value="'+(n0>0?inputNumber(n0):'1')+'" oninput="OfficineRecipes.dlg()"></div></div>'+
   '<div class="f"><label>Formulation</label><select id="rpV" onchange="OfficineRecipes.dlg()"></select></div><div id="rpCalc"></div></div>',
   '<button class="b-or" onclick="OfficineRecipes.go()">Lancer la production</button><button onclick="closeM()">Annuler</button>',680);
  syncV('fP','rpV');preselect('rpV',key);preview('fP','rpV','fN','rpCalc');
}
const dlg=()=>preview('fP','rpV','fN','rpCalc');
async function go(){
  if(!canWrite())return noWrite();
  try{
    const s=syncV('fP','rpV'),n=num(val('fN'));
    if(!s||!s.p)return toast('Choisissez un produit');
    if(!s.f)return toast('Choisissez la formulation à fabriquer');
    if(!(n>0))return toast('Quantité positive requise');
    const a={product:s.p.id,qty:n,variant:s.f.variantId||s.p.id,source:'Recettes'};          /* identifiant du produit = formulation principale choisie explicitement */
    const res=await keyedCall('fn_officine_craft','craft_v',a,t=>({p_request_id:t,p_product_id:a.product,p_qty:a.qty,p_order_id:null,p_expected:null,p_source:a.source,p_variant_id:a.variant}));
    if(!res||!res.ok)return toast('Ingrédients insuffisants : production refusée');
    closeM();closeD();await Repo.loadAll();toast(fmt(n)+' × '+s.p.name+' produit(s)');
  }catch(e){dbErr(e);}
}
function atelier(pid,key,qty0,orderRef){
  if(!canWrite())return noWrite();
  AT.order=orderRef||null;
  openM('+ Nouvel ordre Atelier','<div class="rcp"><div class="g g2"><div class="f"><label>Produit à fabriquer</label><select id="naP" onchange="OfficineRecipes.atDlg()">'+prodOptions(pid)+'</select></div>'+
   '<div class="f"><label>Quantité</label><input id="naQ" value="'+(qty0>0?inputNumber(qty0):'1')+'" oninput="OfficineRecipes.atDlg()"></div></div>'+
   '<div class="f"><label>Formulation</label><select id="naV" onchange="OfficineRecipes.atDlg()"></select></div>'+
   '<div class="f"><label>Alchimiste</label><input id="naA" value="'+E(DB.settings.practitioner||'')+'"></div><div id="naCalc"></div></div>',
   '<button class="b-or" onclick="OfficineRecipes.atGo()">Créer l\'ordre</button><button onclick="closeM()">Annuler</button>',620);
  syncV('naP','naV');preselect('naV',key);preview('naP','naV','naQ','naCalc');
}
const atDlg=()=>preview('naP','naV','naQ','naCalc');
async function atGo(){
  if(!canWrite())return noWrite();
  try{
    const s=syncV('naP','naV'),n=num(val('naQ'));
    if(!s||!s.p)return toast('Choisissez un produit');
    if(!s.f)return toast('Choisissez la formulation à fabriquer');
    if(!(n>0))return toast('Quantité positive requise');
    const a={product:s.p.id,qty:n,alch:val('naA').trim(),order:AT.order||null,variant:s.f.variantId||s.p.id};
    const o=await keyedCall('fn_officine_atelier_create','atelier_create_v',a,t=>({p_request_id:t,p_product_id:a.product,p_qty:a.qty,p_alchimiste:a.alch,p_order_ref:a.order,p_variant_id:a.variant}));
    closeM();await Repo.loadAll();toast('Ordre '+(o&&o.num?o.num:'')+' créé');
  }catch(e){dbErr(e);}
}
function lot(pid,key){
  const p=P(pid),f=p&&fOf(p,key);if(!f)return;
  openM('Calculer un lot : '+E(p.name)+(f.label?' ('+E(f.label)+')':''),'<div class="rcp"><div class="f"><label>Nombre de fabrications</label><input id="rpB" value="1" inputmode="numeric" oninput="OfficineRecipes.lotCalc(\''+p.id+'\',\''+(key||'')+'\')"></div><div id="rpL"></div></div>','<button onclick="closeM()">Fermer</button>',580);
  lotCalc(pid,key);
}
function lotCalc(pid,key){
  const p=P(pid),f=p&&fOf(p,key),box=document.getElementById('rpL');if(!f||!box)return;
  let n=0;try{n=num(val('rpB'));}catch(e){}
  if(!Number.isInteger(n)||n<1||n>9999){box.innerHTML='<div class="empty">Saisissez entre 1 et 9 999 fabrications.</div>';return;}
  const e=T.evalFormula(f),y=num(f.yield)||1,fin=canFinance();
  box.innerHTML='<p><b>'+fmt(y*n)+'</b> unité(s) produite(s)'+(fin&&e.cost!=null?' · coût estimé du lot : <b>'+fmt(e.cost*y*n)+' '+E(DB.settings.currency)+'</b>':'')+'</p><table><thead><tr><th>Ingrédient</th><th class="right">Nécessaire</th><th class="right">En stock</th><th class="right">Manquant</th></tr></thead><tbody>'+
   f.lines.map(l=>{const need=Number((num(l.qty)*n).toFixed(10)),av=qty(l.pid),m=Math.max(0,Number((need-av).toFixed(10)));return '<tr><td>'+E(PN(l.pid))+'</td><td class="right mono">'+fmt(need)+'</td><td class="right mono">'+fmt(av)+'</td><td class="right mono '+(m>0?'ko':'ok')+'"><b>'+fmt(m)+'</b></td></tr>';}).join('')+
   '</tbody></table><div class="tiny muted" style="margin-top:6px">Simulation locale : aucun stock n\'est lu côté serveur ni modifié.</div>';
}

/* ---------- raccordement au code existant ---------- */
window.openProduce=function(pid){const n=document.getElementById('prodN');produce(pid,undefined,n?num(n.value)||1:1);};
window.openNewAtelier=function(){atelier('');};
Officine.wrap('sendToAtelier',old=>function(pid,qty0,orderRef){
  const p=P(pid);
  if(p&&T.formulasOf(p).length>1){atelier(pid,undefined,qty0,orderRef);return Promise.resolve(null);}
  return old.call(this,pid,qty0,orderRef);
});
Officine.wrap('needs',old=>function(pid,n,vid){                       /* besoins d'un ordre : sa propre formulation */
  const p=P(pid),v=vid&&p&&(p.variantsAll||[]).find(x=>x.id===vid);
  if(!v)return old.call(this,pid,n);
  const y=num(v.yield_qty)||1;
  return v.lines.map(l=>{const need=Number((num(l.qty)*n/y).toFixed(10)),av=qty(l.pid);return{pid:l.pid,name:PN(l.pid),need,av,miss:Math.max(0,Number((need-av).toFixed(10)))};});
});
function decorateAtelier(){                          /* formulation imposée par l'ordre, visible par tous les rôles */
  if(page!=='atelier'||!DB)return;
  document.querySelectorAll('#view tr[onclick^="toggleAt("]').forEach(tr=>{
    if(tr.dataset.rcp)return;
    const m=/toggleAt\('([^']+)'/.exec(tr.getAttribute('onclick')||'');if(!m)return;
    const o=DB.atelier.find(x=>x.id===m[1]),p=o&&P(o.pid);if(!o||!p)return;
    tr.dataset.rcp='1';
    const v=o.variantId&&(p.variantsAll||[]).find(x=>x.id===o.variantId),td=tr.children[2];
    if(v&&td)td.insertAdjacentHTML('beforeend','<div class="tiny muted">Formulation : '+E(v.label)+'</div>');
  });
}
Officine.wrap('vAtelier',old=>function(){const r=old.apply(this,arguments);decorateAtelier();return r;});
Officine.on('render',decorateAtelier);
window.OfficineRecipes={s:(k,v)=>{R[k]=v;},clear:()=>{R.q='';R.ing='';R.fam='';R.grp='';R.only=false;R.sort='az';vRecipes();},
 dlg,go,produce,atelier,atDlg,atGo,lot,lotCalc,state:R};
})();
