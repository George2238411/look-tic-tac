/* look tic tac: Back closes the top layer, then Back twice at home to leave the app.
   Every open panel (add / edit / backup) gets its own history entry, so the phone's
   Back button closes that panel and leaves the screen under it exactly as it was. */
(() => {
  'use strict';

  const HOME_OF = (hash) => !hash || hash === '#' || hash === '#/';
  const HOME = () => HOME_OF(location.hash);

  const GUARD = { lttBackGuard: 1 };
  const LAYER = { lttLayer: 1 };
  const realPush = history.pushState.bind(history);
  const realReplace = history.replaceState.bind(history);

  /* A layer is any panel the app shows on top of a screen. */
  const layers = () => document.querySelectorAll('.tz-panel-wrap').length;

  let pushed = 0;      /* history entries we hold for open layers */
  let ownPops = 0;     /* popstates we caused ourselves */
  let lastHash = location.hash; /* the screen the user came from */
  let armed = false;
  let armTimer = null;
  let exiting = false;
  let recoverTimer = null;

  function stateNow() {
    try { return history.state; } catch (e) { return null; }
  }

  /* Keep one guard entry as the floor, so one Back at home never leaves the app. */
  function ensureGuard() {
    const state = stateNow();
    if (state && (state.lttBackGuard === 1 || state.lttLayer === 1)) return;
    try {
      if (state && state.tzGuard === true) { realReplace(GUARD, ''); return; }
      realPush(GUARD, '');
    } catch (e) { /* history not writable: the browser's own Back still works */ }
  }

  /* The app arms its own guard entry at home. Keep exactly one guard entry, ours. */
  history.pushState = function (state, title, url) {
    if (state && state.tzGuard) { ensureGuard(); return; }
    const out = realPush(state, title, url);
    lastHash = location.hash;
    return out;
  };

  history.replaceState = function (state, title, url) {
    const out = realReplace(state, title, url);
    lastHash = location.hash;
    return out;
  };

  function pushLayer() {
    try {
      realPush(LAYER, '');
      pushed += 1;
    } catch (e) { /* no history: the panel just stays open */ }
  }

  /* Drop one of our layer entries without treating it as a Back press. */
  function popLayer() {
    if (pushed <= 0) return;
    pushed -= 1;
    const state = stateNow();
    if (state && state.lttLayer === 1) {
      ownPops += 1;
      try { history.back(); } catch (e) { ownPops -= 1; }
    }
  }

  /* Close the panel the app has on top, the same way its own Back button does. */
  function closeTopLayer() {
    const before = layers();
    try {
      window.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true,
      }));
    } catch (e) { /* fall through to the panel's own button */ }
    if (layers() < before) return;
    const panel = document.querySelector('.tz-panel-wrap');
    if (!panel) return;
    const cancel = Array.from(panel.querySelectorAll('.tz-panel-actions .tz-btn'))
      .find((b) => (b.textContent || '').trim() === 'إلغاء');
    const btn = panel.querySelector('.tz-x') || cancel || panel.querySelector('.tz-panel-head button');
    if (btn) { try { btn.click(); } catch (e) { /* nothing else to close */ } }
  }

  function syncHome() {
    if (!HOME() || layers() > 0) return;
    ensureGuard();
  }

  /* Keep one history entry per open panel, and none when every panel is closed. */
  function syncLayers() {
    const open = layers();
    while (pushed < open) pushLayer();
    while (pushed > open) popLayer();
    syncHome();
  }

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
    const from = lastHash;
    lastHash = location.hash;

    if (ownPops > 0) {
      ownPops -= 1;
      event.stopImmediatePropagation();
      return;
    }

    const open = layers();
    if (open > 0) {
      /* Back closes the top panel and leaves the screen under it as it was. */
      event.stopImmediatePropagation();
      armed = false;
      clearTimeout(armTimer);
      pushed = Math.max(0, open - 1);
      closeTopLayer();
      syncHome();
      return;
    }

    if (!HOME()) { pushed = 0; return; }

    if (exiting) { event.stopImmediatePropagation(); return; }
    event.stopImmediatePropagation();

    /* A press that just came back from another screen (the week view) closed that
       screen. Only a press taken while already home counts toward leaving. */
    if (!HOME_OF(from)) {
      armed = false;
      clearTimeout(armTimer);
      ensureGuard();
      return;
    }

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
    lastHash = location.hash;
  }

  const root = document.getElementById('root');
  if (root && window.MutationObserver) {
    new MutationObserver(() => { syncChrome(); syncLayers(); })
      .observe(root, { childList: true, subtree: true });
  }
  window.addEventListener('hashchange', () => { lastHash = location.hash; syncChrome(); syncLayers(); });
  window.addEventListener('popstate', () => { syncChrome(); syncLayers(); }, true);
  window.addEventListener('pageshow', syncLayers);
  syncChrome();
  syncLayers();

  /* Ask the browser to look for a newer offline copy now, so an installed
     window picks up a new version without a hard refresh. */
  if ('serviceWorker' in navigator) {
    try {
      navigator.serviceWorker.getRegistration()
        .then((reg) => { if (reg) reg.update().catch(() => {}); })
        .catch(() => {});
    } catch (e) { /* no service worker: nothing to refresh */ }
  }
})();
