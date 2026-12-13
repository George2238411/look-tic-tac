/* look tic tac: Back twice at home to leave the app; no exit dialog, no hint line. */
(() => {
  'use strict';

  const HOME = () => {
    const h = location.hash;
    return !h || h === '#' || h === '#/';
  };

  const GUARD = { lttBackGuard: 1 };
  const realPush = history.pushState.bind(history);
  const realReplace = history.replaceState.bind(history);

  let armed = false;
  let armTimer = null;
  let exiting = false;
  let recoverTimer = null;

  function ensureGuard() {
    let state = null;
    try { state = history.state; } catch (e) { state = null; }
    if (state && state.lttBackGuard === 1) return;
    try {
      if (state && state.tzGuard === true) { realReplace(GUARD, ''); return; }
      realPush(GUARD, '');
    } catch (e) { /* history not writable: the browser's own Back still works */ }
  }

  /* The app arms its own guard entry at home. Keep exactly one guard entry, ours. */
  history.pushState = function (state, title, url) {
    if (state && state.tzGuard) { ensureGuard(); return; }
    return realPush(state, title, url);
  };

  function armExit() {
    armed = true;
    clearTimeout(armTimer);
    armTimer = setTimeout(() => { armed = false; }, 2000);
  }

  function leaveApp() {
    armed = false;
    clearTimeout(armTimer);
    exiting = true;
    try { window.close(); } catch (e) {}
    setTimeout(() => { try { history.back(); } catch (e) {} }, 150);
    clearTimeout(recoverTimer);
    recoverTimer = setTimeout(() => {
      exiting = false;
      if (HOME()) ensureGuard();
    }, 900);
  }

  window.addEventListener('popstate', (event) => {
    if (!HOME()) return;
    if (exiting) { event.stopImmediatePropagation(); return; }
    event.stopImmediatePropagation();
    if (armed) { leaveApp(); return; }
    armExit();
    ensureGuard();
  }, true);

  /* The exit dialog and its hint line must never be visible. */
  const style = document.createElement('style');
  style.textContent =
    '.tz-modal,.tz-exit-hint{display:none!important}' +
    'html.ltt-home .tz-app-back{display:none!important}';
  (document.head || document.documentElement).appendChild(style);

  function syncChrome() {
    const home = HOME() && !document.querySelector('.tz-panel-wrap');
    document.documentElement.classList.toggle('ltt-home', home);
  }

  const root = document.getElementById('root');
  if (root && window.MutationObserver) {
    new MutationObserver(syncChrome).observe(root, { childList: true, subtree: true });
  }
  window.addEventListener('hashchange', syncChrome);
  window.addEventListener('popstate', syncChrome, true);
  syncChrome();

  /* Ask the browser to look for a newer offline copy now, so an installed
     window picks up a new version without a hard refresh. */
  if ('serviceWorker' in navigator) {
    try {
      navigator.serviceWorker.getRegistration()
        .then((reg) => { if (reg) reg.update().catch(() => {}); })
        .catch(() => {});
    } catch (e) { /* no service worker: nothing to refresh */ }
  }

  if (HOME()) ensureGuard();
})();
