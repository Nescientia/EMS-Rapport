/* js/35-costs.js v1 : aperçu des coûts internes d'une facture. Règle = officine_private.unit_cost (08d + 08e). */
(function(){
'use strict';
if(window.OfficineCosts||!window.Officine||!window.OfficineTip||!OfficineTip.evalFormula)return;
const T=OfficineTip,prev=window.renderInvoiceCosts;
function unitCost(pid){
  const p=P(pid);if(!p)return {c:null,why:'produit introuvable'};
  const fl=T.formulasOf(p);
  if(!fl.length){const pi=T.priceInfo(p,'buy');return pi.state==='unknown'?{c:null,why:pi.legacy?'prix d\'achat à confirmer':'prix d\'achat inconnu'}:{c:pi.v,kind:'achat'};}
  const cs=fl.map(f=>T.evalFormula(f).cost);
  if(cs.some(c=>c==null))return {c:null,why:'un ingrédient sans prix connu',kind:'fabrication'};
  if(Math.max.apply(null,cs)-Math.min.apply(null,cs)>1e-6)return {c:null,why:'formulations de coûts différents',kind:'fabrication'};
  return {c:cs[0],kind:'fabrication'};
}
window.costEstimate=pid=>unitCost(pid).c;
window.renderInvoiceCosts=function(){
  const el=document.getElementById('ivCost');if(!el)return;
  let total=0,prod=0,unk=0,est=0;
  const rows=readInvLines().filter(l=>l.qty>0).map(l=>{
    let c,tag,kind=l.costKind;
    if(!l.pid){c=l.unitCost==null?0:num(l.unitCost);tag='service : coût matière non suivi';kind='service';}
    else if(l.id){c=l.unitCost;tag=c==null?'Ø historique inconnu':'enregistré';}        /* historique : jamais remplacé par une estimation */
    else{const u=unitCost(l.pid);c=u.c;kind=u.kind||kind;est++;tag=c==null?'Ø ('+u.why+')':'estimation actuelle, non enregistrée';}
    if(c==null){unk++;return '<tr><td>'+esc(l.label)+'</td><td class="muted">Ø</td><td></td><td class="tiny muted">'+esc(tag)+'</td></tr>';}
    const value=num(l.qty)*c;total+=value;if(kind==='fabrication')prod+=value;
    return '<tr><td>'+esc(l.label)+'</td><td>'+fmt(c)+' / unité</td><td>'+sp(money(value))+'</td><td class="tiny muted">'+esc(tag)+'</td></tr>';
  });
  el.innerHTML='<div class="pan pad"><b>Coûts internes</b><table><tbody>'+rows.join('')+'</tbody></table>'+
   '<p>Coût de production (matières) : '+sp(money(prod))+'<br>Coût de revient des articles : '+sp(money(total))+(unk?' <b style="color:var(--jaune)">(partiel : '+unk+' ligne(s) sans coût connu, Ø)</b>':'')+'</p>'+
   '<p class="small muted">Hors travail et frais généraux. Les coûts déjà enregistrés ne sont jamais recalculés. '+(est?'Les estimations aux prix actuels ne sont pas enregistrées : le serveur fige le coût à la validation, ou l\'enregistre inconnu (Ø) si un prix manque.':'')+'</p></div>';
};
window.OfficineCosts={unitCost};
})();
