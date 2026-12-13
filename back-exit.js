(()=>{
  let lastBackAt=0, currentHash=location.hash, exiting=false;
  const startedAt=history.length;
  addEventListener('hashchange',()=>{currentHash=location.hash;});
  history.pushState({lookTicTacBackGuard:true},'');
  addEventListener('popstate',event=>{
    if(exiting){event.stopImmediatePropagation();return;}
    const wasHome=!currentHash.startsWith('#/week/');
    const nowHome=!location.hash.startsWith('#/week/');
    if(!wasHome)return;
    if(!nowHome){currentHash=location.hash;return;}
    event.stopImmediatePropagation();
    const now=Date.now();
    if(lastBackAt && now-lastBackAt<=2000){
      lastBackAt=0;
      exiting=true;
      if(history.length>startedAt+1) history.go(-2);
      else history.back();
      return;
    }
    lastBackAt=now;
    history.pushState({lookTicTacBackGuard:true},'');
  },true);
})();
