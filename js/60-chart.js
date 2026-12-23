/* js/60-chart.js v1 : courbe des statistiques avec axes, graduations, ligne de zéro et infobulles. */
(function(){
'use strict';
if(window.OfficineChart||!window.Officine)return;
const W=720,H=300,L=66,R=18,TP=16,B=50,PW=W-L-R,PH=H-TP-B;
let PTS=[],tip=null;
const st=document.createElement('style');
st.textContent='.ofc{background:var(--pan);border:1px solid var(--line);border-radius:6px;padding:10px;margin:12px 0}.ofc svg{width:100%;height:auto;display:block}.ofc text{fill:var(--tx2);font:10px system-ui,sans-serif}.ofc .hit{cursor:pointer;fill:transparent}.ofc .hit:focus{outline:none}.ofc .hit:focus+.dot,.ofc .hit:hover+.dot{stroke:var(--tx);stroke-width:2}.ofc details{margin-top:8px}#ofc-tip{position:fixed;left:0;top:0;z-index:86;min-width:210px;max-width:310px;background:var(--pan2);color:var(--tx);border:1px solid var(--line2);border-top:3px solid var(--or);border-radius:6px;box-shadow:0 10px 30px rgba(0,0,0,.6);padding:8px 10px;font-size:12px;line-height:1.5;visibility:hidden;pointer-events:none}#ofc-tip.on{visibility:visible}#ofc-tip b{font-variant-numeric:tabular-nums}';
document.head.appendChild(st);
const ms=s=>{const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(s));return m?Date.UTC(+m[1],+m[2]-1,+m[3]):NaN;};
const fd=(t,y)=>{const d=new Date(t);return String(d.getUTCDate()).padStart(2,'0')+'/'+String(d.getUTCMonth()+1).padStart(2,'0')+(y?'/'+String(d.getUTCFullYear()).slice(2):'');};
function niceTicks(mn,mx,n){
  if(mn===mx){mn-=1;mx+=1;}
  const raw=(mx-mn)/Math.max(1,n),p=Math.pow(10,Math.floor(Math.log10(raw))),f=raw/p,step=(f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*p;
  const a=Math.floor(mn/step)*step,b=Math.ceil(mx/step)*step,t=[];
  for(let v=a;v<=b+step/2;v+=step)t.push(Math.round(v/step)*step);
  return t;
}
function xTicks(t0,t1){
  const days=Math.round((t1-t0)/864e5);if(days<=0)return [t0];
  const steps=[1,2,3,5,7,10,14,15,30,60,90,180,365],want=Math.max(1,Math.ceil(days/6)),step=steps.find(s=>s>=want)||365,out=[];
  for(let d=0;d<=days;d+=step)out.push(t0+d*864e5);
  return out;
}
function render(series){
  const pts=(series||[]).map(s=>({t:ms(s.date),cum:num(s.cum),r:num(s.r),d:num(s.d)})).filter(p=>Number.isFinite(p.t)).sort((a,b)=>a.t-b.t);
  PTS=pts;
  if(!pts.length)return '<div class="empty">Aucune donnée disponible pour cette période.</div>';
  const cu=esc(DB.settings.currency),t0=pts[0].t,t1=pts[pts.length-1].t,span=Math.max(1,t1-t0),yearly=(t1-t0)>300*864e5;
  const vals=pts.map(p=>p.cum).concat([0]),ticks=niceTicks(Math.min.apply(null,vals),Math.max.apply(null,vals),5),yMin=ticks[0],yMax=ticks[ticks.length-1];
  const X=t=>(pts.length===1||t1===t0)?L+PW/2:L+(t-t0)/span*PW,Y=v=>TP+(yMax-v)/(yMax-yMin)*PH,y0=Y(0);
  let s='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Courbe du cumul en '+cu+' du '+fd(t0,1)+' au '+fd(t1,1)+'"><defs><clipPath id="ofc-up"><rect x="0" y="0" width="'+W+'" height="'+y0+'"/></clipPath><clipPath id="ofc-dn"><rect x="0" y="'+y0+'" width="'+W+'" height="'+(H-y0)+'"/></clipPath></defs>';
  ticks.forEach(v=>{const y=Y(v);s+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y+'" y2="'+y+'" stroke="var(--line)" stroke-opacity=".6"/><text x="'+(L-8)+'" y="'+(y+3)+'" text-anchor="end">'+fmt(v)+'</text>';});
  s+='<text x="14" y="'+(TP+PH/2)+'" transform="rotate(-90 14 '+(TP+PH/2)+')" text-anchor="middle">Montant ('+cu+')</text>';
  if(pts.length>1){
    let line='M'+X(pts[0].t)+' '+Y(pts[0].cum);
    for(let i=1;i<pts.length;i++)line+=' L'+X(pts[i].t)+' '+Y(pts[i-1].cum)+' L'+X(pts[i].t)+' '+Y(pts[i].cum);
    const area='M'+X(pts[0].t)+' '+y0+' L'+line.slice(1)+' L'+X(pts[pts.length-1].t)+' '+y0+' Z';
    s+='<path d="'+area+'" fill="var(--vert)" fill-opacity=".2" clip-path="url(#ofc-up)"/><path d="'+area+'" fill="var(--rouge)" fill-opacity=".22" clip-path="url(#ofc-dn)"/>';
    s+='<path d="'+line+'" fill="none" stroke="var(--or2)" stroke-width="2" stroke-linejoin="round"/>';
  }
  s+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y0+'" y2="'+y0+'" stroke="var(--or)" stroke-width="1.5" stroke-dasharray="5 4"/>';
  s+='<line x1="'+L+'" x2="'+L+'" y1="'+TP+'" y2="'+(H-B)+'" stroke="var(--line2)"/><line x1="'+L+'" x2="'+(W-R)+'" y1="'+(H-B)+'" y2="'+(H-B)+'" stroke="var(--line2)"/>';
  xTicks(t0,t1).forEach(t=>{const x=X(t);s+='<line x1="'+x+'" x2="'+x+'" y1="'+(H-B)+'" y2="'+(H-B+5)+'" stroke="var(--line2)"/><text x="'+x+'" y="'+(H-B+18)+'" text-anchor="middle">'+fd(t,yearly)+'</text>';});
  s+='<text x="'+(L+PW/2)+'" y="'+(H-8)+'" text-anchor="middle">Date</text>';
  const hr=Math.max(4,Math.min(10,PW/pts.length/2)),dr=pts.length>120?2:3.5;
  pts.forEach((p,i)=>{
    const col=p.cum>0?'var(--vert)':p.cum<0?'var(--rouge)':'var(--tx2)';
    s+='<g><circle class="hit" data-i="'+i+'" cx="'+X(p.t)+'" cy="'+Y(p.cum)+'" r="'+hr+'" tabindex="0" role="button" aria-label="'+fd(p.t,1)+' : cumul '+fmt(p.cum)+' '+cu+'"/><circle class="dot" cx="'+X(p.t)+'" cy="'+Y(p.cum)+'" r="'+dr+'" fill="'+col+'" pointer-events="none"/></g>';
  });
  s+='</svg>';
  const legend='<div class="tiny muted">Vert : cumul positif · Rouge : cumul négatif · Pointillés : zéro · Survolez, touchez ou parcourez un point au clavier pour le détail du jour.</div>';
  const table=pts.length<=120?'<details><summary class="small muted" style="cursor:pointer">Données de la courbe ('+pts.length+' jour(s) avec mouvement)</summary><div class="scrollx"><table style="min-width:420px"><thead><tr><th>Date</th><th class="right">Encaissements</th><th class="right">Dépenses</th><th class="right">Cumul</th></tr></thead><tbody>'+
    pts.map(p=>'<tr><td>'+fd(p.t,1)+'</td><td class="right mono">'+fmt(p.r)+'</td><td class="right mono">'+fmt(p.d)+'</td><td class="right mono" style="color:'+(p.cum>0?'var(--vert)':p.cum<0?'var(--rouge)':'var(--tx)')+'">'+fmt(p.cum)+'</td></tr>').join('')+'</tbody></table></div></details>':'';
  return '<div class="ofc">'+s+legend+table+'</div>';
}
function place(x,y){
  const w=tip.offsetWidth,h=tip.offsetHeight,vw=document.documentElement.clientWidth,vh=document.documentElement.clientHeight;
  let l=x+14,t=y+14;if(l+w>vw-8)l=x-14-w;if(l<8)l=8;if(t+h>vh-8)t=y-14-h;if(t<8)t=8;
  tip.style.left=l+'px';tip.style.top=t+'px';
}
function showTip(i,x,y){
  const p=PTS[i];if(!p)return;
  if(!tip){tip=document.createElement('div');tip.id='ofc-tip';tip.setAttribute('role','tooltip');document.body.appendChild(tip);}
  const cu=esc(DB.settings.currency),net=p.r-p.d,sg=v=>v>0?'var(--vert)':v<0?'var(--rouge)':'var(--tx)';
  tip.innerHTML='<div class="tiny muted">'+esc(new Date(p.t).toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}))+'</div>'+
   '<div>Cumul : <b style="color:'+sg(p.cum)+'">'+(p.cum>0?'+':'')+fmt(p.cum)+' '+cu+'</b></div><div>Encaissements du jour : <b>'+fmt(p.r)+'</b></div><div>Dépenses du jour : <b>'+fmt(p.d)+'</b></div>'+
   '<div>Net du jour : <b style="color:'+sg(net)+'">'+(net>0?'+':'')+fmt(net)+' '+cu+'</b></div>';
  tip.classList.add('on');place(x,y);
}
const hideTip=()=>{if(tip)tip.classList.remove('on');};
const hitOf=e=>e.target&&e.target.closest?e.target.closest('.hit'):null;
document.addEventListener('pointerover',e=>{const c=hitOf(e);if(c&&e.pointerType!=='touch')showTip(+c.dataset.i,e.clientX,e.clientY);});
document.addEventListener('pointermove',e=>{if(tip&&tip.classList.contains('on')&&hitOf(e))place(e.clientX,e.clientY);},{passive:true});
document.addEventListener('pointerout',e=>{if(hitOf(e)&&!(e.relatedTarget&&e.relatedTarget.closest&&e.relatedTarget.closest('.hit')))hideTip();});
document.addEventListener('click',e=>{const c=hitOf(e);if(c)showTip(+c.dataset.i,e.clientX,e.clientY);else hideTip();});
document.addEventListener('focusin',e=>{const c=hitOf(e);if(c){const r=c.getBoundingClientRect();showTip(+c.dataset.i,r.left+r.width/2,r.top);}});
document.addEventListener('focusout',e=>{if(hitOf(e))hideTip();});
document.addEventListener('keydown',e=>{if(e.key==='Escape')hideTip();},true);
Officine.on('session-reset',()=>{PTS=[];hideTip();if(tip)tip.replaceChildren();});
window.renderFinanceSVG=render;
window.OfficineChart={version:1,niceTicks,xTicks};
})();
