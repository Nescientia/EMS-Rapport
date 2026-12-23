/* js/50-visitor.js : interface du rôle Visiteur. La restriction réelle est appliquée par le serveur (fn_officine_stats). */
(function(){
'use strict';
if(window.OfficineVisitor||!window.Officine)return;
Officine.wrap('vStats',old=>function(){
  const v=typeof statsOnly==='function'&&statsOnly();
  if(v)statsMode={type:'days',days:7,from:'',to:''};
  const r=old.apply(this,arguments);
  if(v){const view=document.getElementById('view'),bar=view&&view.querySelector('.pan.pad.row');if(bar)bar.remove();}   /* plus de sélecteur de dates */
  return r;
});
window.OfficineVisitor={version:1};
})();
