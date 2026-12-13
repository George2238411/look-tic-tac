(()=>{
  let lastBackAt=0;
  const home=()=>!location.hash.startsWith('#/week/');
  history.pushState({lookTicTacBackGuard:true},'');
  addEventListener('popstate',event=>{
    if(!home()) return;
    event.stopImmediatePropagation();
    const now=Date.now();
    if(lastBackAt && now-lastBackAt<=2000){
      lastBackAt=0;
      history.go(-2);
      return;
    }
    lastBackAt=now;
    history.pushState({lookTicTacBackGuard:true},'');
  },true);
})();
