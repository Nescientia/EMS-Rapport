/* js/85-filters.js v2 : filtres des documents et alerte sur les commandes livrées sans facture définitive. Aucune requête supplémentaire. */
(function(){
'use strict';
if(window.OfficineFilters||!window.Officine)return;
const KEY='officine_filters_v1',F={hidePaid:false,hideDelivered:false},OR={q:'',st:''};
try{const s=JSON.parse(localStorage.getItem(KEY)||'{}');F.hidePaid=s.hidePaid===true;F.hideDelivered=s.hideDelivered===true;}catch(e){}
const persist=()=>{try{localStorage.setItem(KEY,JSON.stringify(F));}catch(e){}};
const norm=s=>(window.OfficinePicker&&OfficinePicker.norm)?OfficinePicker.norm(s):String(s==null?'':s).toLowerCase();
const box=(label,on,off,why,call)=>'<label class="chk" style="margin:0"'+(off?' title="'+esc(why)+'"':'')+'><input type="checkbox" '+(on?'checked ':'')+(off?'disabled ':'')+'onchange="'+call+'">'+label+'</label>';

function vInv(){
  document.getElementById('topAct').innerHTML=canWrite()?'<button class="b-or" onclick="editInv()">+ Nouvelle facture</button>':'';
  let l=DB.invoices.slice();
  if(invF.q)l=l.filter(i=>norm(i.num+' '+i.client+' '+i.org+' '+i.notes+' '+(i.lines||[]).map(x=>(x.label||'')+' '+(x.pid?PN(x.pid):'')).join(' ')).includes(norm(invF.q)));
  if(invF.st)l=l.filter(i=>i.status===invF.st);
  if(invF.from)l=l.filter(i=>i.ts>=new Date(invF.from+'T00:00:00').getTime());
  if(invF.to)l=l.filter(i=>i.ts<new Date(invF.to+'T00:00:00').setDate(new Date(invF.to+'T00:00:00').getDate()+1));
  const hiding=F.hidePaid&&!invF.st,paid=l.filter(i=>i.status==='Payé').length;
  if(hiding)l=l.filter(i=>i.status!=='Payé');
  const tot=l.filter(i=>i.status!=='Annulé').reduce((a,i)=>a+invTotal(i),0),du=l.filter(i=>i.status!=='Annulé').reduce((a,i)=>a+invRemain(i),0);
  let h='<div class="pan pad row" style="margin-bottom:10px">'+
   '<input id="iq" placeholder="N°, client, produit, note…" value="'+esc(invF.q)+'" style="flex:1;min-width:150px" oninput="invF.q=this.value;preserveSearch(this,vInv)">'+
   '<select style="width:150px" onchange="invF.st=this.value;vInv()"><option value="">Tous statuts</option>'+INVST.map(s=>'<option'+(invF.st===s?' selected':'')+'>'+s+'</option>').join('')+'</select>'+
   '<input type="date" style="width:140px" value="'+invF.from+'" onchange="invF.from=this.value;vInv()">'+
   '<input type="date" style="width:140px" value="'+invF.to+'" onchange="invF.to=this.value;vInv()">'+
   box('Masquer les factures payées',F.hidePaid,!!invF.st,'Ignoré tant qu\'un statut est sélectionné','OfficineFilters.set(\'hidePaid\',this.checked)')+
   '<button class="b-s" onclick="OfficineFilters.resetInv()">Réinit.</button>'+
   '<span class="muted small">'+l.length+' · total '+sp(tot)+' · dû '+sp(du)+(hiding&&paid?' · '+paid+' payée(s) masquée(s) <a href="#" onclick="OfficineFilters.set(\'hidePaid\',false);return false" style="color:var(--or2)">afficher</a>':'')+'</span></div>';
  h+='<div class="pan"><table><thead><tr><th>N°</th><th>Date</th><th>Client</th><th class="right">Lignes</th><th class="right">Total</th><th class="right">Payé</th><th class="right">Reste</th><th>Statut</th><th></th></tr></thead><tbody>';
  h+=l.map(i=>{const t=invTotal(i),pd=invPaid(i),rest=invRemain(i);return '<tr class="clk" onclick="editInv(\''+i.id+'\')"><td><b>'+esc(i.num)+'</b></td><td class="small muted">'+dOnly(i.ts)+'</td>'+
   '<td>'+esc(i.client||'Ø')+(i.org?'<div class="tiny muted">'+esc(i.org)+'</div>':'')+'</td>'+
   '<td class="right mono muted">'+i.lines.length+'</td><td class="right mono"><b>'+fmt(t)+'</b></td>'+
   '<td class="right mono">'+fmt(pd)+'</td><td class="right mono" style="color:'+(rest>0?'var(--jaune)':'var(--tx2)')+'">'+fmt(rest)+'</td>'+
   '<td>'+invStatusTag(i.status)+'</td>'+
   '<td class="right"><button class="b-i" onclick="event.stopPropagation();printInv(\''+i.id+'\')">🖨</button></td></tr>';}).join('')||'<tr><td colspan="9" class="empty">Aucune facture</td></tr>';
  h+='</tbody></table></div>';
  setContent('view',h);
}
function vOrders(){
  document.getElementById('topAct').innerHTML=canWrite()?'<button class="b-or" onclick="editOrder()">+ Nouvelle commande</button>':'';
  // La relation orderId est la référence fiable. Une facture annulée ou un brouillon ne clôture pas l'alerte.
  const billed=new Set(),drafts=new Set();
  (DB.invoices||[]).forEach(i=>{
    if(!i.orderId)return;
    if(['À payer','Partiellement payé','Payé'].includes(i.status))billed.add(i.orderId);
    else if(i.status==='Brouillon')drafts.add(i.orderId);
  });
  const due=o=>o.status==='Livrée'&&!billed.has(o.id);
  const noDeposit=o=>due(o)&&num(o.deposit)<=0;
  let l=DB.orders.slice().sort((a,b)=>b.ts-a.ts);
  const q=norm(OR.q);
  if(q)l=l.filter(o=>norm(o.num+' '+o.client+' '+o.notes+' '+o.wanted+' '+(o.lines||[]).map(x=>PN(x.pid)).join(' ')).includes(q));
  const pending=l.filter(due).length,urgent=l.filter(noDeposit).length;
  if(OR.st)l=l.filter(o=>OR.st==='__to_invoice'?due(o):o.status===OR.st);
  const hiding=F.hideDelivered&&!OR.st,deliv=l.filter(o=>o.status==='Livrée'&&billed.has(o.id)).length;
  if(hiding)l=l.filter(o=>o.status!=='Livrée'||due(o));
  let h='<div class="pan pad row" style="margin-bottom:10px">'+
   '<input id="oq" placeholder="N°, client, produit, note…" value="'+esc(OR.q)+'" style="flex:1;min-width:170px" oninput="OfficineFilters.ord(\'q\',this.value);preserveSearch(this,vOrders)">'+
   '<select style="width:190px" onchange="OfficineFilters.ord(\'st\',this.value);vOrders()"><option value="">Tous statuts</option><option value="__to_invoice"'+(OR.st==='__to_invoice'?' selected':'')+'>À facturer ('+pending+')</option>'+ORDST.map(s=>'<option'+(OR.st===s?' selected':'')+'>'+s+'</option>').join('')+'</select>'+
   box('Masquer les livrées facturées',F.hideDelivered,!!OR.st,'Ignoré tant qu\'un statut est sélectionné','OfficineFilters.set(\'hideDelivered\',this.checked)')+
   '<button class="b-s" onclick="OfficineFilters.resetOrd()">Réinit.</button>'+
   '<span class="muted small">'+l.length+' commande(s)'+(hiding&&deliv?' · '+deliv+' livrée(s) facturée(s) masquée(s) <a href="#" onclick="OfficineFilters.set(\'hideDelivered\',false);return false" style="color:var(--or2)">afficher</a>':'')+'</span>'+
   (pending?'<button class="b-s" style="color:var(--jaune);border-color:#6d5518" onclick="OfficineFilters.ord(\'st\',\'__to_invoice\');vOrders()">'+pending+' à facturer'+(urgent?' · '+urgent+' sans acompte':'')+'</button>':'')+'</div>';
  h+='<div class="pan"><table><thead><tr><th>N°</th><th>Date</th><th>Client</th><th>Produits</th><th class="right">Acompte</th><th class="right">Total</th><th>Souhaitée</th><th>Statut</th><th></th></tr></thead><tbody>';
  h+=l.map(o=>'<tr class="clk"'+(due(o)?' style="background:'+(noDeposit(o)?'#291610':'#241d0d')+'"':'')+' onclick="editOrder(\''+o.id+'\')"><td><b>'+esc(o.num)+'</b></td><td class="small muted">'+dOnly(o.ts)+'</td>'+
   '<td>'+esc(o.client||'Ø')+'</td><td class="small muted">'+o.lines.map(x=>esc(PN(x.pid))+'×'+fmt(x.qty)).join(', ')+'</td>'+
   '<td class="right mono">'+fmt(o.deposit)+'</td><td class="right mono"><b>'+fmt(ordTotal(o))+'</b></td>'+
   '<td class="small muted">'+esc(o.wanted||'Ø')+'</td><td>'+ordStatusTag(o.status)+(due(o)?'<div style="margin-top:4px"><span class="tag t-w">'+(drafts.has(o.id)?'Brouillon à finaliser':'À facturer')+'</span>'+(noDeposit(o)?' <span class="tag t-d">Sans acompte</span>':'')+'</div>':'')+'</td>'+
   '<td class="right"><button class="b-i" title="'+(due(o)?(drafts.has(o.id)?'Ouvrir la facture en brouillon':'Générer la facture'):'Ouvrir ou générer la facture')+'" onclick="event.stopPropagation();ordToInv(\''+o.id+'\')">🧾</button></td></tr>').join('')||'<tr><td colspan="9" class="empty">Aucune commande</td></tr>';
  h+='</tbody></table></div>';
  setContent('view',h);
}
function set(k,v){F[k]=!!v;persist();if(page==='orders')vOrders();else if(page==='inv')vInv();}
window.vInv=vInv;window.vOrders=vOrders;
window.OfficineFilters={version:2,set,ord:(k,v)=>{OR[k]=v;},state:F,
 resetInv:()=>{invF={q:'',st:'',from:'',to:''};F.hidePaid=false;persist();vInv();},
 resetOrd:()=>{OR.q='';OR.st='';F.hideDelivered=false;persist();vOrders();}};
})();
