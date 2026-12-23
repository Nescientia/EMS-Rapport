/* js/45-tarifs.js v1 : écran Tarifs avec distinction Ø (inconnu) / 0 (vrai zéro). Écrit via fn_officine_price_set (08b/08d). */
(function(){
'use strict';
if(window.OfficineTarifs||!window.Officine||!window.OfficineTip)return;
const T=OfficineTip,E=esc,TF={q:'',fam:'',flag:''};
let busy=false;
const norm=s=>(window.OfficinePicker&&OfficinePicker.norm)?OfficinePicker.norm(s):String(s||'').toLowerCase();
const usedAny=pid=>usedIn(pid).length>0||DB.products.some(x=>(x.variantsAll||[]).some(v=>(v.lines||[]).some(l=>l.pid===pid)));
const legacy=(p,k)=>{const pi=T.priceInfo(p,k);return pi.state==='unknown'&&pi.legacy&&(k==='buy'||p.sellable);};
function cell(p,k,step,dis){
  const pi=T.priceInfo(p,k),unk=pi.state==='unknown',id="'"+p.id+"','"+k+"'";
  const hint=legacy(p,k)?'<div class="tiny" style="color:var(--jaune)">à confirmer '+(dis?'':'<button class="b-s" onclick="OfficineTarifs.confirm('+id+',true)">c\'est 0</button> <button class="b-s" onclick="OfficineTarifs.confirm('+id+',false)">Ø</button>')+'</div>':'';
  return '<td class="right"><div class="pxc"><button class="b-i"'+(unk||dis?' disabled':'')+' onclick="OfficineTarifs.adj('+id+',-'+step+')">−</button>'+
   '<input value="'+(unk?'':inputNumber(pi.v))+'" placeholder="Ø"'+(dis?' disabled':'')+' onchange="OfficineTarifs.set('+id+',this.value)">'+
   '<button class="b-i"'+(unk||dis?' disabled':'')+' onclick="OfficineTarifs.adj('+id+','+step+')">+</button></div>'+hint+'</td>';
}
function valCell(p,step,dis){
  return '<td class="right"><div class="pxc"><button class="b-i" onclick="txAdj(\''+p.id+'\',\'value\',-'+step+')"'+dis+'>−</button><input value="'+inputNumber(p.value)+'" onchange="txSet(\''+p.id+'\',\'value\',this.value)"'+dis+'><button class="b-i" onclick="txAdj(\''+p.id+'\',\'value\','+step+')"'+dis+'>+</button></div></td>';
}
function vTarifs(){
  document.getElementById('topAct').innerHTML='<button onclick="go(\'stock\')">📦 Ouvrir le stock</button>';
  const fin=canFinance(),wr=canWrite(),dis=wr?'':' disabled',step=num(DB.settings.priceStep)||0.05,cu=E(DB.settings.currency);
  const all=DB.products.filter(p=>!p.archived);
  let l=all.slice();const q=norm(TF.q);
  if(q)l=l.filter(p=>norm(p.name+' '+(p.aliases||[]).join(' ')).includes(q));
  if(TF.fam)l=l.filter(p=>p.family===TF.fam);
  if(TF.flag==='confirm')l=l.filter(p=>(fin&&legacy(p,'buy'))||legacy(p,'sell'));
  if(TF.flag==='recipe')l=l.filter(p=>fin&&legacy(p,'buy')&&usedAny(p.id));
  l.sort((a,b)=>a.family.localeCompare(b.family)||a.name.localeCompare(b.name));
  let stock=0,buy=0,buyX=0,sell=0,sellX=0,marg=0,margX=0;
  all.forEach(p=>{const q0=qty(p.id),b=T.priceInfo(p,'buy'),s=T.priceInfo(p,'sell');stock+=q0*num(p.value);
    if(b.state!=='unknown')buy+=q0*b.v;else if(q0>0)buyX++;
    if(s.state!=='unknown')sell+=q0*s.v;else if(q0>0)sellX++;
    if(b.state!=='unknown'&&s.state!=='unknown')marg+=q0*(s.v-b.v);else if(q0>0)margX++;});
  const kpi=(k,v,d,c)=>'<div class="kpi"><div class="k">'+k+'</div><div class="v" style="'+(c?'color:'+c:'')+'">'+v+'</div><div class="d">'+(d||'')+'</div></div>';
  let h='<div class="g g4" style="margin-bottom:10px">'+kpi('Valeur totale du stock',fmt(stock),'valeur des objets')+
   (fin?kpi('Coût d\'achat du stock',fmt(buy),'prix connus seulement'+(buyX?' : '+buyX+' produit(s) en stock sans prix, Ø':''))+
    kpi('Valeur de vente du stock',fmt(sell),'prix connus seulement'+(sellX?' : '+sellX+' produit(s) en stock sans prix, Ø':''))+
    kpi('Marge potentielle',fmt(marg),'produits aux deux prix connus'+(margX?' ; '+margX+' exclu(s)':''),marg>0?'var(--vert)':marg<0?'var(--rouge)':''):
    kpi('Valeur de vente du stock',fmt(sell),'prix connus seulement'+(sellX?' : '+sellX+' produit(s) sans prix, Ø':'')))+'</div>';
  h+='<div class="pan pad row" style="margin-bottom:10px"><input id="tq" placeholder="Rechercher…" value="'+E(TF.q)+'" style="flex:1;min-width:170px" oninput="OfficineTarifs.f(\'q\',this.value);preserveSearch(this,vTarifs)">'+
   '<select style="width:155px" onchange="OfficineTarifs.f(\'fam\',this.value);vTarifs()"><option value="">Toutes familles</option>'+FAM.map(f=>'<option'+(TF.fam===f?' selected':'')+'>'+f+'</option>').join('')+'</select>'+
   '<select style="width:240px" onchange="OfficineTarifs.f(\'flag\',this.value);vTarifs()"><option value="">Tous les prix</option><option value="confirm"'+(TF.flag==='confirm'?' selected':'')+'>Prix à confirmer (anciens zéros)</option>'+(fin?'<option value="recipe"'+(TF.flag==='recipe'?' selected':'')+'>Ingrédients de recette à confirmer</option>':'')+'</select>'+
   '<span class="muted small">Pas</span><select style="width:80px" onchange="DB.settings.priceStep=num(this.value);vTarifs()">'+[0.05,0.1,0.2,0.25,0.5,1,5,10].map(s=>'<option value="'+s+'"'+(step===s?' selected':'')+'>'+fmt(s)+'</option>').join('')+'</select>'+
   '<span class="muted small">'+l.length+' référence(s)</span></div>';
  h+='<div class="pan scrollx"><div class="ph">🏷 Tarifs<div class="sp"></div><span class="tiny muted">Champ vide = Ø (inconnu) · 0 saisi = vrai zéro. Ces valeurs théoriques n\'affectent ni la trésorerie ni les statistiques réelles.</span></div>'+
   '<table style="min-width:'+(fin?1000:700)+'px"><thead><tr><th>Produit</th><th>Famille</th><th class="right">Qté</th><th class="right" style="width:150px">Valeur</th>'+(fin?'<th class="right" style="width:190px">Prix achat</th>':'')+'<th class="right" style="width:190px">Prix vente</th>'+(fin?'<th class="right">Marge</th><th class="right">Marge %</th>':'')+'</tr></thead><tbody>'+
   (l.map(p=>{
     const b=T.priceInfo(p,'buy'),s=T.priceInfo(p,'sell'),both=b.state!=='unknown'&&s.state!=='unknown',m=both?Math.round((s.v-b.v)*100)/100:null,pc=both&&b.v>0?(s.v-b.v)/b.v*100:null;
     const mc=m==null?'var(--gris)':m>0?'var(--vert)':m<0?'var(--rouge)':'var(--tx)';
     return '<tr><td class="clk" onclick="openProd(\''+p.id+'\')"><b>'+E(p.name)+'</b></td><td><span class="tag '+(FCL[p.family]||'t-autre')+'">'+E(p.family)+'</span></td><td class="right mono muted">'+fmt(qty(p.id))+'</td>'+
      valCell(p,step,dis)+(fin?cell(p,'buy',step,!wr):'')+cell(p,'sell',step,!wr)+
      (fin?'<td class="right mono" style="color:'+mc+'">'+(m==null?'Ø':(m>0?'+':'')+fmt(m))+'</td><td class="right mono" style="color:'+(pc==null?'var(--gris)':mc)+'">'+(pc==null?'Ø':(pc>0?'+':'')+fmt(pc)+' %')+'</td>':'')+'</tr>';
   }).join('')||'<tr><td colspan="8" class="empty">Aucun produit</td></tr>')+'</tbody></table></div>';
  setContent('view',h);
}
async function set(pid,kind,raw){
  if(!canWrite())return noWrite();
  if(busy)return toast('Enregistrement en cours');
  busy=true;
  try{
    const t=String(raw==null?'':raw).trim();let known=false,value=null;
    if(t!==''){value=num(t);if(value<0)throw new Error('Un prix ne peut pas être négatif');known=true;}
    await rpc('fn_officine_price_set',{p_id:pid,p_kind:kind,p_known:known,p_value:value});
    await Repo.loadAll();
  }catch(e){dbErr(e);}finally{busy=false;}
}
function adj(pid,kind,d){const p=P(pid),pi=p&&T.priceInfo(p,kind);if(!pi||pi.state==='unknown')return;return set(pid,kind,String(Math.max(0,decimalAdd(pi.v,d))));}
const confirm_=(pid,kind,isZero)=>set(pid,kind,isZero?'0':'');
window.vTarifs=vTarifs;
window.OfficineTarifs={set,adj,confirm:confirm_,f:(k,v)=>{TF[k]=v;},state:TF};
})();
