/* js/00-core.js : socle d'extension de l'Officine. Chargé en premier ; ne fait rien tout seul. */
(function(){
'use strict';
if(window.Officine)return;
const views=Object.create(null),gates=Object.create(null),hooks=Object.create(null);
const safe=(name,fn)=>{try{return fn();}catch(e){console.error('[Officine] '+name,e);}};
const O={
  version:'2026-12-19',
  /* Ajoute une rubrique au menu : Officine.addPage({key,icon,label,render,canOpen,before}) */
  addPage(d){
    views[d.key]=d.render;
    if(d.canOpen)gates[d.key]=d.canOpen;
    if(typeof PAGES!=='undefined'&&!PAGES.some(p=>p[0]===d.key)){
      const i=PAGES.findIndex(p=>p[0]===(d.before||'settings'));
      PAGES.splice(i<0?PAGES.length:i,0,[d.key,d.icon||'•',d.label||d.key]);
    }
  },
  view(key){return views[key]||null;},
  canOpen(key){const g=gates[key];return g?!!safe('canOpen '+key,g):true;},
  /* Remplace une fonction globale en gardant l'ancienne : Officine.wrap('openCart',old=>function(){...}) */
  wrap(name,make){
    const old=window[name];
    if(typeof old!=='function'){console.warn('[Officine] fonction introuvable : '+name);return false;}
    window[name]=make(old);return true;
  },
  on(evt,fn){(hooks[evt]||(hooks[evt]=[])).push(fn);},
  emit(evt,...args){(hooks[evt]||[]).forEach(f=>safe('hook '+evt,()=>f(...args)));},
  safe
};
window.Officine=O;
O.wrap('render',old=>function(){const r=old.apply(this,arguments);O.emit('render');return r;});
O.wrap('authOpenApp',old=>function(){const r=old.apply(this,arguments);O.emit('auth-resolved');return r;});
})();