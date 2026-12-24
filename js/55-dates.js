/* js/55-dates.js v2 : dates effectives (achats, encaissements) ; correction des achats réservée aux administrateurs. Nécessite le SQL 10 v2.
   Les dates réelles d'enregistrement (purchases.created_at, payments.recorded_at) ne sont jamais modifiables depuis l'écran. */
(function(){
'use strict';
if(window.OfficineDates||!window.Officine)return;
let READY=null,probing=null,PAYX=new Map();
const msg=e=>(e&&e.message)||String(e);
const missing=e=>/PGRST202|42883|Could not find|does not exist|schema cache/i.test(msg(e)+' '+((e&&e.code)||''));
const uid=id=>/^[0-9a-fA-F-]{36}$/.test(String(id))?String(id):'';
const parisDay=t=>new Intl.DateTimeFormat('fr-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t));
const today=()=>parisDay(Date.now());
const paymentISO=d=>d+'T12:00:00Z';

function probe(){
  if(READY!==null||probing||!CURRENT_PROFILE||!CURRENT_PROFILE.actif||!canFinance())return;
  const key=sessionKey();probing=key;
  rpc('fn_officine_dates_info',{}).then(r=>{if(key===sessionKey())READY=!!(r&&r.version>=2);},e=>{if(key===sessionKey())READY=missing(e)?false:null;}).finally(()=>{if(probing===key)probing=null;});
}
Officine.on('render',probe);
Officine.on('auth-resolved',()=>setTimeout(probe,0));
Officine.on('session-reset',()=>{READY=null;probing=null;PAYX=new Map();});

/* ---------- données ---------- */
Officine.wrap('mapPurchase',old=>function(x,lines){
  const o=old.call(this,x,lines);
  o.recordedAt=msOf(x.created_at);o.purchasedAt=x.purchased_at?msOf(x.purchased_at):null;
  o.revision=x.revision==null?null:Number(x.revision);
  if(x.purchased_at)o.ts=o.purchasedAt;                              /* liste, tri, exclusions : date effective */
  return o;
});
Officine.wrap('q',old=>async function(table,cols){
  const gen=sessionKey(),rows=await old.call(this,table,cols);
  if(table==='payments'&&gen===sessionKey())PAYX=new Map(rows.map(r=>[r.id,{paid:r.paid_at,rec:r.recorded_at||null}]));   /* horodatage brut exigé par la correction */
  return rows;
});

/* ---------- achats ---------- */
function lockPurchase(){
  const b=document.getElementById('mdB'),f=document.getElementById('mdF');if(!b||!f)return;
  const apply=()=>{b.querySelectorAll('input,select,textarea').forEach(e=>{e.disabled=true;});b.querySelectorAll('button').forEach(e=>e.remove());};
  apply();                                      /* second passage : les champs produit sont transformés après coup */
  f.innerHTML='<span class="small muted" style="flex:1">Lecture seule : seuls les administrateurs peuvent corriger un achat enregistré.</span><button onclick="closeM()">Fermer</button>';
}
function decoratePurchase(id){
  if(READY!==true||!canWrite())return;
  const first=document.getElementById('puS');if(!first||document.getElementById('puDate')||document.getElementById('puDateRo'))return;
  const p=id?DB.purchases.find(x=>x.id===id):null,editable=!p||isAdmin(),eff=p?p.ts:Date.now(),v=localDateTime(eff),box=document.createElement('div');
  box.className='g g2';
  box.innerHTML=(editable
    ?'<div class="f"><label>Date de l\'achat (effective)</label><input id="puDate" type="datetime-local" max="'+localDateTime(Date.now())+'" value="'+v+'" data-orig="'+v+'" data-rev="'+(p&&p.revision!=null?p.revision:'')+'"></div>'
    :'<div class="f"><label>Date de l\'achat (effective)</label><input id="puDateRo" readonly value="'+esc(dt(eff))+'"></div>')+
   '<div class="f"><label>Enregistré le (date réelle)</label><input readonly value="'+esc(p?dt(p.recordedAt||p.ts):'À l\'enregistrement')+'"></div>'+
   '<div class="tiny muted" style="grid-column:1/-1;margin:-4px 0 8px">La date effective sert aux statistiques et aux courbes. Les stocks, les montants et la date réelle d\'enregistrement ne changent pas.</div>';
  first.closest('.f').before(box);
  if(p&&!editable)lockPurchase();
  if(p&&editable)document.getElementById('mdB').insertAdjacentHTML('beforeend','<div class="sep"></div><details ontoggle="if(this.open)OfficineDates.history(\''+uid(p.id)+'\')"><summary class="small muted" style="cursor:pointer">Historique des corrections</summary><div id="puHist" class="small"></div></details>');
}
Officine.wrap('editPurch',old=>function(id){const r=old.apply(this,arguments);try{decoratePurchase(id);}catch(e){console.warn('[Officine] dates',e);}return r;});
async function history(pid){
  const box=document.getElementById('puHist');if(!box||!isAdmin())return;
  const gen=sessionKey();box.textContent='Chargement…';
  try{
    const r=await rpc('fn_officine_purchase_history',{p_purchase:pid});if(gen!==sessionKey()||!box.isConnected)return;
    box.innerHTML=(r&&r.length)?'<table><tbody>'+r.map(h=>'<tr><td class="tiny muted" style="width:140px">'+dt(h.at)+'<br>'+esc(h.who||'')+'</td><td>'+esc((h.changes||[]).join(', '))+'</td><td class="right mono">'+(h.before?fmt(h.before.total):'')+(h.after?' → '+fmt(h.after.total):'')+'</td></tr>').join('')+'</tbody></table>':'<div class="empty">Aucune correction enregistrée</div>';
  }catch(e){if(gen===sessionKey()&&box.isConnected)box.textContent='Historique indisponible : '+msg(e);}
}
const oldSavePurchase=Repo.savePurchase;
Repo.savePurchase=function(id,payload,lines,receive){
  if(READY!==true)return oldSavePurchase.call(Repo,id,payload,lines,receive);       /* SQL 10 absent : circuit d'origine */
  const d=document.getElementById('puDate');payload=Object.assign({},payload);
  if(id){
    if(!isAdmin())throw new Error('Seuls les administrateurs peuvent modifier un achat existant');
    if(!d||!/^\d+$/.test(d.dataset.rev||''))throw new Error('Version de l\'achat inconnue : rechargez la page');
    payload.expected_revision=Number(d.dataset.rev);                                /* révision lue à l'ouverture du formulaire */
  }
  if(d&&d.value&&d.value!==d.dataset.orig){                                         /* date envoyée seulement si modifiée */
    const t=new Date(d.value);
    if(!Number.isFinite(t.getTime()))throw new Error('Date d\'achat invalide');
    if(t.getTime()>Date.now()+3e5)throw new Error('La date d\'achat ne peut pas être dans le futur');
    payload.purchased_at=t.toISOString();
  }
  const a={id:id||null,payload,lines,receive:!!receive};
  return keyedCall('fn_officine_purchase_save','purchase_save_v',a,t=>({p_request_id:t,p_purchase:a.id,p_payload:a.payload,p_lines:a.lines,p_receive:a.receive}));
};

/* ---------- encaissements ---------- */
function injectPayment(){
  if(READY!==true||!canWrite())return;
  const amt=document.getElementById('ivNewAmt');if(!amt||document.getElementById('ivNewDate'))return;
  const d=document.createElement('input');d.id='ivNewDate';d.type='date';d.value=today();d.max=today();d.style.width='140px';d.title='Date de l\'encaissement (rétroactive possible)';
  amt.after(d);
}
Officine.wrap('editInv',old=>function(id){const r=old.apply(this,arguments);try{injectPayment();}catch(e){console.warn('[Officine] dates',e);}return r;});
const oldAddPayment=Repo.addPayment;
Repo.addPayment=function(id,amount,note){
  const d=document.getElementById('ivNewDate');
  if(READY!==true||!d||!d.value||d.value===today())return oldAddPayment.call(Repo,id,amount,note);   /* aujourd'hui : circuit d'origine, inchangé */
  if(d.value>today())throw new Error('La date d\'encaissement ne peut pas être dans le futur');
  const a={invoice:id,amount:num(amount),date:d.value,note:note||''};
  return keyedCall('fn_officine_payment_add','payment_add',a,t=>({p_request_id:t,p_invoice:a.invoice,p_amount:a.amount,p_paid_at:paymentISO(a.date),p_note:a.note}));
};
window.payList=function(i){
  if(!i.payments||!i.payments.length)return '<div class="empty">Aucun paiement enregistré</div>';
  const can=READY===true&&canWrite();
  return '<table><tbody>'+i.payments.slice().sort((a,b)=>b.ts-a.ts).map(p=>{
    const x=PAYX.get(p.id),rec=x&&x.rec?msOf(x.rec):null,diff=rec&&Math.abs(rec-p.ts)>60000;
    return '<tr><td class="tiny muted" style="width:150px">'+dt(p.ts)+(diff?'<div class="tiny">enregistré le '+dt(rec)+'</div>':'')+'</td>'+
     '<td class="right mono" style="width:90px"><b>'+fmt(p.amount)+'</b></td><td class="tiny muted">'+esc(p.note||'')+'</td>'+
     '<td class="right" style="width:70px">'+(can?'<button class="b-s" onclick="OfficineDates.editPay(\''+uid(p.id)+'\')">Date</button>':'')+'</td></tr>'+
     '<tr id="pdr-'+uid(p.id)+'" style="display:none"><td colspan="4"></td></tr>';
  }).join('')+'</tbody></table>';
};
function editPay(pid){
  if(READY!==true||!canWrite())return noWrite();
  const inv=DB.invoices.find(i=>(i.payments||[]).some(p=>p.id===pid));if(!inv)return;
  const p=inv.payments.find(x=>x.id===pid),row=document.getElementById('pdr-'+pid);if(!row)return;
  if(row.style.display!=='none'){row.style.display='none';return;}
  row.style.display='';
  row.firstElementChild.innerHTML='<div class="row"><input id="pdD-'+pid+'" type="date" value="'+parisDay(p.ts)+'" max="'+today()+'" style="width:150px">'+
   '<input id="pdR-'+pid+'" placeholder="Motif de la correction (obligatoire)" style="flex:1;min-width:200px"><button class="b-s b-or" onclick="OfficineDates.savePay(\''+pid+'\')">Corriger</button></div>'+
   '<div class="tiny muted">Seule la date change : montant, facture, stock et statut restent identiques. La date réelle d\'enregistrement est conservée et la correction est tracée au Journal.</div>';
}
async function savePay(pid){
  if(READY!==true||!canWrite())return noWrite();
  const gen=sessionKey();
  try{
    const inv=DB.invoices.find(i=>(i.payments||[]).some(p=>p.id===pid));if(!inv)return;
    const p=inv.payments.find(x=>x.id===pid),d=val('pdD-'+pid),why=val('pdR-'+pid).trim(),x=PAYX.get(pid);
    if(!d)return toast('Choisissez la date');
    if(d>today())return toast('La date ne peut pas être dans le futur');
    if(!why)return toast('Le motif est obligatoire');
    if(!x||!x.paid)return toast('Rechargez la page avant de corriger');
    if(d===parisDay(p.ts))return toast('La date est déjà celle-ci');
    const a={payment:pid,paid:x.paid,date:d,why};
    await keyedCall('fn_officine_payment_date_set','payment_date_set',a,t=>({p_request_id:t,p_payment:a.payment,p_paid_at:paymentISO(a.date),p_expected:a.paid,p_reason:a.why}));
    if(gen!==sessionKey())return;
    await Repo.loadAll();if(gen!==sessionKey())return;toast('Date corrigée');editInv(inv.id);
  }catch(e){dbErr(e);}
}
window.OfficineDates={version:2,probe,editPay,savePay,history,ready:()=>READY};
probe();
})();
