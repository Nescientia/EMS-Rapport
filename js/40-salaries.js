/* js/40-salaries.js v2 : rubrique Salaires. Données = fonctions serveur fn_officine_payroll_* ; rien n'est copié dans DB,
   ni exporté, ni envoyé au Journal ou à Discord. Toute donnée privée est liée à une identité et purgée si elle change. */
(function(){
'use strict';
if(window.OfficinePayroll||!window.Officine)return;
const KIND={salaire:'Salaire',prime:'Prime exceptionnelle'},FREQ={hebdomadaire:'Hebdomadaire',mensuel:'Mensuel',ponctuel:'Ponctuel'},ROLE={administrateur:'Administrateur',membre:'Membre',recrue:'Recrue'};
const uid=id=>/^[0-9a-fA-F-]{36}$/.test(String(id))?String(id):'';
const iso=d=>dateInput(d.getTime());
const monthRange=ref=>{const d=new Date(ref+'T12:00:00');return [iso(new Date(d.getFullYear(),d.getMonth(),1)),iso(new Date(d.getFullYear(),d.getMonth()+1,0))];};
const weekRange=ref=>{const d=new Date(ref+'T12:00:00'),k=(d.getDay()+6)%7,a=new Date(d.getFullYear(),d.getMonth(),d.getDate()-k),b=new Date(a.getFullYear(),a.getMonth(),a.getDate()+6);return [iso(a),iso(b)];};
const kpi=(k,v,d)=>'<div class="kpi"><div class="k">'+k+'</div><div class="v">'+v+'</div><div class="d">'+(d||'')+'</div></div>';
const statusTag=d=>num(d.remaining)<=0.000001?'<span class="tag t-ok">Soldé</span>':num(d.paid)>0?'<span class="tag t-b">Partiel</span>':'<span class="tag t-w">À verser</span>';

/* Identité : utilisateur + profil + rôle + droits. Toute donnée privée appartient à UNE clé. */
const sk=()=>{const p=CURRENT_PROFILE||{};return [currentUserId()||'',p.user_id||'',p.role||'',p.actif?1:0,p.stats_only?1:0].join('|');};
const S={key:'',seq:0,from:'',to:'',user:'',data:null,mine:null,at:0,open:{}};
const PAID={key:'',state:'idle',amount:0,at:0,seq:0};          /* idle | loading | ok | error */
let inflight='',lastPage='';
function purge(){
  prunePending();S.key=sk();S.seq++;S.data=null;S.mine=null;S.at=0;S.user='';S.open={};S.from='';S.to='';inflight='';
  PAID.key=S.key;PAID.seq++;PAID.state='idle';PAID.amount=0;PAID.at=0;
  const md=document.getElementById('md'),mf=document.getElementById('mdF');       /* une fenêtre de saisie ouverte ne survit pas */
  if(md&&mf&&md.classList.contains('on')&&/OfficinePayroll/.test(mf.innerHTML))closeM();
}
function sync(){if(S.key!==sk()){purge();return true;}return false;}
const find=id=>((S.data&&S.data.dues)||[]).find(x=>x.id===id);

async function load(force){
  sync();
  if(!force&&inflight===S.key)return;
  const key=S.key,seq=++S.seq,admin=isAdmin();inflight=key;
  try{
    const r=admin?await withTimeout(rpc('fn_officine_payroll_list',{p_from:S.from||null,p_to:S.to||null}),20000,'Délai dépassé')
                 :await withTimeout(rpc('fn_officine_payroll_mine',{}),20000,'Délai dépassé');
    if(key!==sk()||seq!==S.seq)return;                           /* réponse d'une ancienne session ou d'une requête plus récente */
    if(admin)S.data=r;else S.mine=r;
    S.at=Date.now();
    if(page==='salaries')draw();
  }catch(e){
    if(key!==sk()||seq!==S.seq)return;
    const v=document.getElementById('view');
    if(page==='salaries'&&v)v.innerHTML='<div class="empty">Chargement impossible : '+esc(e.message||String(e))+'</div>';
  }finally{if(seq===S.seq)inflight='';}
}
async function refresh(){S.at=0;await load(true);loadTotal(true);}

function view(){
  sync();                                                         /* purge avant tout dessin */
  if(!S.from){const r=monthRange(iso(new Date()));S.from=r[0];S.to=r[1];}
  document.getElementById('topAct').innerHTML='';
  const have=isAdmin()?S.data:S.mine;
  if(have)draw();else document.getElementById('view').innerHTML='<div class="empty">Chargement…</div>';
  if(!have||Date.now()-S.at>15000)load(false);
}
function draw(){
  if(sync()){view();return;}
  if(page!=='salaries')return;
  isAdmin()?drawAdmin():drawMine();
}

function drawAdmin(){
  const D=S.data;if(!D)return;
  const sm=D.summary||{},dues=(D.dues||[]).filter(d=>!S.user||d.user_id===S.user);
  document.getElementById('topAct').innerHTML='<button class="b-or" onclick="OfficinePayroll.edit(\'\',\'salaire\')">+ Rémunération</button><button onclick="OfficinePayroll.edit(\'\',\'prime\')">+ Prime exceptionnelle</button>';
  let h='<div class="pan pad row" style="margin-bottom:10px">'+
   '<label style="margin:0">Du <input id="payFrom" type="date" value="'+esc(S.from)+'" style="width:150px"></label>'+
   '<label style="margin:0">Au <input id="payTo" type="date" value="'+esc(S.to)+'" style="width:150px"></label>'+
   '<button onclick="OfficinePayroll.apply()">Appliquer</button>'+
   '<button onclick="OfficinePayroll.range(\'week\')">Cette semaine</button><button onclick="OfficinePayroll.range(\'month\')">Ce mois</button><button onclick="OfficinePayroll.range(\'prev\')">Mois précédent</button><button onclick="OfficinePayroll.range(\'all\')">Tout</button>'+
   '<select style="width:220px" onchange="OfficinePayroll.member(this.value)"><option value="">Tous les membres</option>'+(D.members||[]).map(m=>'<option value="'+uid(m.user_id)+'"'+(m.user_id===S.user?' selected':'')+'>'+esc(m.name)+' ('+esc(ROLE[m.role]||m.role)+')</option>').join('')+'</select></div>';
  h+='<div class="g g4" style="margin-bottom:10px">'+kpi('Dû sur la période',sp(sm.due_in_period),'rémunérations dont la période recoupe la sélection')+kpi('Versé sur la période',sp(sm.paid_in_period),'versements effectifs, déduits de la trésorerie')+kpi('Reste à verser (total)',sp(sm.remaining_total),'toutes périodes')+kpi('Total versé (historique)',sp(sm.paid_total))+'</div>';
  const rows=dues.map(d=>{
    const open=!!S.open[d.id],pays=d.payments||[];
    let r='<tr><td><b>'+esc(d.member_name)+'</b></td><td>'+esc(KIND[d.kind]||d.kind)+'</td><td>'+esc(FREQ[d.frequency]||d.frequency)+'</td><td class="small">'+frDate(d.period_start)+' au '+frDate(d.period_end)+'</td>'+
     '<td class="right mono">'+fmt(d.amount)+'</td><td class="right mono">'+fmt(d.paid)+'</td><td class="right mono" style="color:'+(num(d.remaining)>0?'var(--jaune)':'var(--vert)')+'">'+fmt(d.remaining)+'</td><td>'+statusTag(d)+'</td><td class="small muted">'+esc(d.comment||'')+'</td>'+
     '<td class="right" style="white-space:nowrap">'+(num(d.remaining)>0?'<button class="b-s b-v" onclick="OfficinePayroll.pay(\''+uid(d.id)+'\')">Verser</button> ':'')+
     '<button class="b-s" onclick="OfficinePayroll.edit(\''+uid(d.id)+'\')">Modifier</button> '+
     (pays.length?'<button class="b-s" onclick="OfficinePayroll.toggle(\''+uid(d.id)+'\')">'+(open?'Masquer':'Versements ('+pays.length+')')+'</button> ':'')+
     (num(d.paid)<=0?'<button class="b-s b-r" onclick="OfficinePayroll.cancel(\''+uid(d.id)+'\')">Annuler</button>':'')+'</td></tr>';
    if(open&&pays.length)r+='<tr><td colspan="10" style="padding:0"><div style="background:#100c08;padding:8px 14px"><table><tbody>'+pays.map(p=>'<tr'+(p.voided_at?' style="opacity:.55;text-decoration:line-through"':'')+'><td class="tiny muted" style="width:150px">'+dt(p.paid_at)+'</td><td class="right mono" style="width:100px"><b>'+fmt(p.amount)+'</b></td><td class="small muted">'+esc(p.note||'')+(p.voided_at?' (annulé : '+esc(p.void_reason||'')+')':'')+'</td><td class="right">'+(p.voided_at?'':'<button class="b-s b-r" onclick="OfficinePayroll.voidPay(\''+uid(p.id)+'\')">Annuler le versement</button>')+'</td></tr>').join('')+'</tbody></table></div></td></tr>';
    return r;
  }).join('');
  h+='<div class="pan scrollx"><table style="min-width:980px"><thead><tr><th>Membre</th><th>Type</th><th>Fréquence</th><th>Période</th><th class="right">Montant</th><th class="right">Versé</th><th class="right">Reste</th><th>État</th><th>Commentaire</th><th class="right">Actions</th></tr></thead><tbody>'+(rows||'<tr><td colspan="10" class="empty">Aucune rémunération pour cette sélection</td></tr>')+'</tbody></table></div>';
  h+='<div class="gs" style="margin-top:10px"><div class="pan"><div class="ph">Récapitulatif par membre (période)</div>'+
   ((sm.by_member||[]).length?'<table><thead><tr><th>Membre</th><th class="right">Dû</th><th class="right">Versé</th></tr></thead><tbody>'+sm.by_member.map(m=>'<tr><td>'+esc(m.name)+'</td><td class="right mono">'+fmt(m.due)+'</td><td class="right mono">'+fmt(m.paid)+'</td></tr>').join('')+'</tbody></table>':'<div class="empty">Rien sur la période</div>')+'</div>'+
   '<div class="pan"><div class="ph">Dépenses salariales par mois (13 derniers mois)</div>'+
   ((sm.by_month||[]).length?'<table><thead><tr><th>Mois</th><th class="right">Versé</th></tr></thead><tbody>'+sm.by_month.map(m=>'<tr><td>'+esc(m.month)+'</td><td class="right mono">'+fmt(m.paid)+'</td></tr>').join('')+'</tbody></table>':'<div class="empty">Aucun versement</div>')+'</div></div>';
  h+='<p class="small muted" style="margin-top:10px">Un salaire ou une prime n\'est déduit de la trésorerie qu\'au versement effectif, jamais à l\'attribution. Ne saisissez pas les mêmes sommes dans Charges et rappels : elles seraient comptées deux fois. Les montants individuels n\'apparaissent ni dans le Journal, ni dans les charges, ni dans Discord.</p>';
  setContent('view',h);
}
function drawMine(){
  const M=S.mine;if(!M)return;
  document.getElementById('topAct').innerHTML='<span class="tag t-n">Vos rémunérations</span>';
  const dues=M.dues||[],tot=dues.reduce((a,d)=>({amount:a.amount+num(d.amount),paid:a.paid+num(d.paid)}),{amount:0,paid:0});
  let h='<div class="g g4" style="margin-bottom:10px">'+kpi('Total attribué',sp(tot.amount))+kpi('Déjà versé',sp(tot.paid))+kpi('Reste à percevoir',sp(Math.max(0,tot.amount-tot.paid)))+'</div>';
  h+='<div class="pan scrollx"><table style="min-width:720px"><thead><tr><th>Type</th><th>Fréquence</th><th>Période</th><th class="right">Montant</th><th class="right">Versé</th><th class="right">Reste</th><th>État</th><th>Commentaire</th></tr></thead><tbody>'+
   (dues.map(d=>'<tr><td>'+esc(KIND[d.kind]||d.kind)+'</td><td>'+esc(FREQ[d.frequency]||d.frequency)+'</td><td class="small">'+frDate(d.period_start)+' au '+frDate(d.period_end)+'</td><td class="right mono">'+fmt(d.amount)+'</td><td class="right mono">'+fmt(d.paid)+'</td><td class="right mono">'+fmt(d.remaining)+'</td><td>'+statusTag(d)+'</td><td class="small muted">'+esc(d.comment||'')+(d.payments&&d.payments.length?'<div class="tiny">'+d.payments.map(p=>dOnly(p.paid_at)+' : '+fmt(p.amount)).join(' · ')+'</div>':'')+'</td></tr>').join('')||'<tr><td colspan="8" class="empty">Aucune rémunération enregistrée à votre nom</td></tr>')+'</tbody></table></div>';
  setContent('view',h);
}

/* ---- actions (administrateurs) ---- */
function apply(){if(!isAdmin())return;S.from=val('payFrom');S.to=val('payTo');S.at=0;load(true);}
function range(k){
  if(!isAdmin())return;
  const t=iso(new Date());
  if(k==='week'){const r=weekRange(t);S.from=r[0];S.to=r[1];}else if(k==='month'){const r=monthRange(t);S.from=r[0];S.to=r[1];}
  else if(k==='prev'){const d=new Date(),r=monthRange(iso(new Date(d.getFullYear(),d.getMonth()-1,15)));S.from=r[0];S.to=r[1];}else{S.from='';S.to='';}
  S.at=0;load(true);
}
function member(u){S.user=u;draw();}
function toggle(id){S.open[id]=!S.open[id];draw();}
function fill(){
  const f=val('payFreq'),ref=val('payStart')||iso(new Date());
  const r=f==='hebdomadaire'?weekRange(ref):f==='mensuel'?monthRange(ref):[ref,ref];
  document.getElementById('payStart').value=r[0];document.getElementById('payEnd').value=r[1];
}
function edit(id,kind){
  if(!isAdmin())return noWrite();
  const d=id?find(id):null;if(id&&!d)return;
  const today=iso(new Date()),k=d?d.kind:(kind||'salaire'),f=d?d.frequency:(k==='prime'?'ponctuel':'hebdomadaire');
  let ps,pe;if(d){ps=d.period_start;pe=d.period_end;}else{const r=f==='hebdomadaire'?weekRange(today):f==='mensuel'?monthRange(today):[today,today];ps=r[0];pe=r[1];}
  const locked=d&&num(d.paid)>0,auto=d?'':' onchange="OfficinePayroll.fill()"';
  const b='<div class="g g2"><div class="f"><label>Membre</label><select id="payUser"'+(locked?' disabled':'')+'><option value="">Choisir un membre</option>'+((S.data&&S.data.members)||[]).map(m=>'<option value="'+uid(m.user_id)+'"'+(d&&m.user_id===d.user_id?' selected':'')+'>'+esc(m.name)+' ('+esc(ROLE[m.role]||m.role)+')</option>').join('')+'</select></div>'+
   '<div class="f"><label>Type</label><select id="payKind">'+Object.keys(KIND).map(x=>'<option value="'+x+'"'+(x===k?' selected':'')+'>'+KIND[x]+'</option>').join('')+'</select></div>'+
   '<div class="f"><label>Fréquence</label><select id="payFreq"'+auto+'>'+Object.keys(FREQ).map(x=>'<option value="'+x+'"'+(x===f?' selected':'')+'>'+FREQ[x]+'</option>').join('')+'</select></div>'+
   '<div class="f"><label>Montant ('+esc(DB.settings.currency)+')</label><input id="payAmount" inputmode="decimal" value="'+(d?inputNumber(d.amount):'')+'"></div>'+
   '<div class="f"><label>Début de période</label><input id="payStart" type="date" value="'+esc(ps)+'"'+auto+'></div>'+
   '<div class="f"><label>Fin de période</label><input id="payEnd" type="date" value="'+esc(pe)+'"></div></div>'+
   '<div class="f"><label>Commentaire (visible par le membre concerné)</label><textarea id="payNote" rows="2">'+esc(d?d.comment:'')+'</textarea></div>'+
   '<div class="small muted">Le montant est libre : aucune formule automatique. Rien n\'est déduit de la trésorerie avant un versement effectif.'+(locked?' Le membre ne peut plus être changé : des versements existent.':'')+'</div>';
  openM(d?'Modifier la rémunération':'Nouvelle rémunération',b,'<button class="b-or" onclick="OfficinePayroll.saveEdit(\''+(d?uid(d.id):'')+'\')">Enregistrer</button><button onclick="closeM()">Annuler</button>',640);
}
async function saveEdit(id){
  if(!isAdmin())return noWrite();
  try{
    const amount=num(val('payAmount')),user=val('payUser'),start=val('payStart'),end=val('payEnd'),d=id?find(id):null;
    if(!user)return toast('Choisissez un membre');
    if(!(amount>0))return toast('Le montant doit être positif');
    if(!start||!end||end<start)return toast('Période invalide');
    const a={id:id||null,user,kind:val('payKind'),freq:val('payFreq'),start,end,amount,comment:val('payNote').trim(),expected:d?num(d.amount):null};
    await keyedCall('fn_officine_payroll_due_save','payroll_due_save',a,t=>({p_request_id:t,p_id:a.id,p_user:a.user,p_kind:a.kind,p_frequency:a.freq,p_start:a.start,p_end:a.end,p_amount:a.amount,p_comment:a.comment,p_expected:a.expected}));
    closeM();toast('Rémunération enregistrée');await refresh();
  }catch(e){dbErr(e);}
}
/* ---- Versements : demande conservée à l'identique (reprise sûre, y compris après rechargement ou minuit) ---- */
const PKEY=due=>'officine_pay_pending_'+(currentUserId()||'')+'_'+due;
const store=()=>{try{return window.sessionStorage;}catch(e){return null;}};      /* session d'onglet : effacée à la fermeture */
const readPend=due=>{const s=store();if(!s)return null;try{const v=JSON.parse(s.getItem(PKEY(due))||'null');if(v&&Date.now()-v.ts<48*36e5)return v;s.removeItem(PKEY(due));return null;}catch(e){return null;}};
const writePend=(due,a)=>{const s=store();if(s)try{s.setItem(PKEY(due),JSON.stringify({due:a.due,amount:a.amount,date:a.date,note:a.note,ts:Date.now()}));}catch(e){}};
const dropPend=due=>{const s=store();if(s)try{s.removeItem(PKEY(due));}catch(e){}};
const PPREFIX='officine_pay_pending_';
function purgePending(){[window.sessionStorage,window.localStorage].forEach(s=>{try{Object.keys(s).filter(k=>k.startsWith(PPREFIX)).forEach(k=>s.removeItem(k));}catch(e){}});}   /* déconnexion : tout */
/* Rechargement du même onglet, même administrateur : la demande est CONSERVÉE (reprise à l'identique).
   Autre identité, perte du rôle administrateur, expiration : supprimée. Jamais de donnée privée dans localStorage. */
function prunePending(){
  const s=store(),keep=isAdmin()?PPREFIX+(currentUserId()||'')+'_':null;
  try{if(s)Object.keys(s).filter(k=>k.startsWith(PPREFIX)).forEach(k=>{
    if(!keep||!k.startsWith(keep)){s.removeItem(k);return;}
    try{const v=JSON.parse(s.getItem(k)||'null');if(!v||Date.now()-v.ts>=48*36e5)s.removeItem(k);}catch(e){s.removeItem(k);}});}catch(e){}
}
function cleanLegacyStorage(){try{Object.keys(window.localStorage).filter(k=>k.startsWith(PPREFIX)).forEach(k=>localStorage.removeItem(k));}catch(e){}}
function purgeAll(){purgePending();purge();}
const transient=e=>/Réponse non reçue|déjà en cours|Failed to fetch|NetworkError|network|timeout|Délai/i.test((e&&e.message)||String(e));
function dropPending(id){
  if(!ask('Abandonner cette demande ? Vérifiez d\'abord que le versement n\'existe pas déjà dans la liste des versements.'))return;
  dropPend(id);pay(id);
}
function pay(id){
  if(!isAdmin())return noWrite();
  const d=find(id);if(!d)return;
  const today=iso(new Date()),pend=readPend(id),lock=!!pend,dis=lock?' disabled':'';
  const dup=lock&&(d.payments||[]).some(p=>!p.voided_at&&Math.abs(num(p.amount)-pend.amount)<1e-9&&iso(new Date(p.paid_at))===pend.date);
  const banner=lock?'<div class="fiche" style="border-color:var(--jaune)"><b>Demande de versement non confirmée</b> : '+fmt(pend.amount)+' du '+frDate(pend.date)+'. Elle a peut-être déjà été enregistrée : <b>consultez d\'abord la liste des versements de cette rémunération</b>.'+(dup?' <b>Un versement identique figure déjà dans la liste.</b>':'')+' La reprise réutilise la même clé : le serveur renvoie le versement déjà enregistré au lieu d\'en créer un second. Les champs sont verrouillés pour conserver cette clé. <button class="b-s" onclick="OfficinePayroll.dropPending(\''+uid(id)+'\')">Abandonner la reprise</button></div>':'';
  const amt=lock?pend.amount:num(d.remaining),dte=lock?pend.date:today,memo=lock?pend.note:'';
  openM('Verser : '+esc(d.member_name),banner+'<div class="fiche">'+esc(KIND[d.kind]||d.kind)+' du '+frDate(d.period_start)+' au '+frDate(d.period_end)+'<div class="kv"><div><span>Montant</span><b>'+fmt(d.amount)+'</b></div><div><span>Déjà versé</span><b>'+fmt(d.paid)+'</b></div><div><span>Reste</span><b>'+fmt(d.remaining)+'</b></div></div></div>'+
   '<div class="g g2"><div class="f"><label>Montant versé</label><input id="payAmt" inputmode="decimal" value="'+inputNumber(amt)+'"'+dis+'></div><div class="f"><label>Date du versement</label><input id="payDate" type="date" max="'+today+'" value="'+esc(dte)+'"'+dis+'></div></div>'+
   '<div class="f"><label>Note (facultatif)</label><input id="payMemo" value="'+esc(memo)+'"'+dis+'></div><div class="small muted">Le versement est déduit de la trésorerie à cette date. Un paiement partiel est possible.</div>',
   '<button class="b-or" onclick="OfficinePayroll.savePay(\''+uid(id)+'\')">'+(lock?'Reprendre la demande':'Enregistrer le versement')+'</button><button onclick="closeM()">Annuler</button>',560);
}
async function savePay(id){
  if(!isAdmin())return noWrite();
  const gen=sessionKey();
  try{
    const d=find(id);if(!d)return;
    const pend=readPend(id);                                   /* demande en attente : ses valeurs priment sur les champs */
    const amount=pend?pend.amount:num(val('payAmt')),date=pend?pend.date:val('payDate'),note=pend?pend.note:val('payMemo').trim();
    if(!(amount>0))return toast('Le montant doit être positif');
    if(!pend&&amount>num(d.remaining)+1e-9)return toast('Versement supérieur au reste à verser ('+fmt(d.remaining)+')');
    if(!date||date>iso(new Date()))return toast('Date de versement invalide');
    const a={due:id,amount,date,note};                        /* contenu stable : même demande = même signature = même clé */
    if(!pend)writePend(id,a);
    await keyedCall('fn_officine_payroll_pay','payroll_pay',a,t=>({p_request_id:t,p_due:a.due,p_amount:a.amount,p_paid_at:new Date(a.date+'T12:00:00').toISOString(),p_note:a.note}));
    if(gen!==sessionKey())return;
    dropPend(id);closeM();toast('Versement enregistré');await refresh();
  }catch(e){if(gen!==sessionKey())return;if(!transient(e))dropPend(id);else if(readPend(id))pay(id);dbErr(e);}
}
async function cancel(id){
  if(!isAdmin())return noWrite();
  const why=prompt('Motif de l\'annulation (obligatoire) :','');if(why===null)return;
  if(!why.trim())return toast('Le motif est obligatoire');
  try{await keyedCall('fn_officine_payroll_due_cancel','payroll_due_cancel',{id,why:why.trim()},t=>({p_request_id:t,p_id:id,p_reason:why.trim()}));toast('Rémunération annulée');await refresh();}catch(e){dbErr(e);}
}
async function voidPay(id){
  if(!isAdmin())return noWrite();
  const why=prompt('Motif de l\'annulation du versement (obligatoire) :','');if(why===null)return;
  if(!why.trim())return toast('Le motif est obligatoire');
  if(!ask('Annuler ce versement ? Le montant revient dans la trésorerie.'))return;
  try{await keyedCall('fn_officine_payroll_void','payroll_void',{id,why:why.trim()},t=>({p_request_id:t,p_payment:id,p_reason:why.trim()}));toast('Versement annulé');await refresh();}catch(e){dbErr(e);}
}

/* ---- Tableau de bord (administrateurs) : « Dépenses » inclut les salaires versés, jamais un faux solde ---- */
async function loadTotal(force){
  if(!isAdmin())return;
  sync();
  if(PAID.state==='loading'&&!force)return;
  const key=sk(),seq=++PAID.seq;PAID.state='loading';
  try{
    const v=num(await withTimeout(rpc('fn_officine_payroll_total',{}),15000,'Total des salaires indisponible'));
    if(key!==sk()||seq!==PAID.seq)return;
    PAID.amount=v;PAID.state='ok';PAID.at=Date.now();
  }catch(e){
    if(key!==sk()||seq!==PAID.seq)return;
    PAID.state='error';PAID.amount=0;console.warn('[Officine] total des salaires',e);
  }
  if(page==='dash')render();            /* un seul rendu : le crochet ne relance rien tant que l'état n'est pas « idle » */
}
Officine.wrap('dep',old=>function(){return old()+((isAdmin()&&PAID.key===sk()&&PAID.state==='ok')?PAID.amount:0);});
function patchDash(){
  if(PAID.state==='ok'&&PAID.key===sk())return;
  const loading=PAID.state==='idle'||PAID.state==='loading';
  document.querySelectorAll('#view .kpi').forEach(k=>{
    const lab=((k.querySelector('.k')||{}).textContent||'').trim();
    if(lab!=='Dépenses'&&lab!=='Solde de trésorerie')return;
    const v=k.querySelector('.v'),d=k.querySelector('.d');
    if(v)v.textContent=loading?'Chargement…':'Indisponible';
    if(d)d.textContent=loading?'salaires versés en cours de calcul':'total des salaires indisponible : revenez sur le tableau de bord pour réessayer';
  });
}
Officine.on('render',()=>{
  sync();
  const back=page==='dash'&&lastPage!=='dash';lastPage=page;
  if(!isAdmin()||page!=='dash')return;
  if(back&&(PAID.state==='error'||(PAID.state==='ok'&&Date.now()-PAID.at>30000)))PAID.state='idle';
  if(PAID.state==='idle')loadTotal(false);
  patchDash();
});

Officine.addPage({key:'salaries',icon:'💰',label:'Salaires',before:'settings',
  canOpen:()=>!!CURRENT_PROFILE&&CURRENT_PROFILE.actif&&!CURRENT_PROFILE.stats_only&&['administrateur','membre'].includes(CURRENT_PROFILE.role),
  render:view});
Officine.wrap('signOutDiscord',old=>function(){purgeAll();return old.apply(this,arguments);});
cleanLegacyStorage();
Officine.on('auth-resolved',prunePending);
if(CURRENT_PROFILE&&CURRENT_PROFILE.actif)prunePending();      /* module chargé après l'authentification : l'identité est déjà connue */
Officine.on('session-reset',purge);
window.OfficinePayroll={edit,saveEdit,fill,pay,savePay,dropPending,purgeAll,cancel,voidPay,toggle,apply,range,member,refresh};
})();
