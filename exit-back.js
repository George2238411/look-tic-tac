/* look tic tac - Back button, version 3 (2026-12-14)

   Back closes the top layer (add / edit / details / backup) and leaves the screen
   under it exactly as it was. At home the first press is always swallowed, and two
   presses in a row leave the app.

   Version 3 never reads history.state to decide whether a spare entry is needed:
   a restored history entry can carry an old guard state, and trusting it left the
   app with nothing behind it, so the very first Back press closed the app. A spare
   entry is now pushed on load and after every swallowed press, the app's own
   programmatic history.back() can no longer eat that spare, and every tap or
   visible page re-arms it. */
(() => {
  'use strict';

  const GUARD = { lttBackGuard: 1 };
  const LAYER = { lttLayer: 1 };
  const ARM_MS = 3000;   /* window in which a second press leaves the app */
  const EXIT_MS = 700;   /* time given to the app to close itself */

  const HOME_OF = (hash) => !hash || hash === '#' || hash === '#/';
  const HOME = () => HOME_OF(location.hash);

  const realPush = history.pushState.bind(history);
  const realReplace = history.replaceState.bind(history);
  const realBack = history.back.bind(history);

  const layers = () => document.querySelectorAll('.tz-panel-wrap').length;

  let spare = 0;      /* guard entries we hold above the app's own entry */
  let layerHeld = 0;  /* entries we hold for open panels */
  let appHeld = 0;    /* entries the app pushed itself (week/day screens) */
  let ownPops = 0;    /* pops we asked for ourselves */
  let armed = false;  /* a first press just happened: the next one leaves */
  let drained = false;/* the app is sitting on its first entry on purpose */
  let exiting = false;
  let armTimer = null;
  let exitTimer = null;

  function pushGuard() {
    try { realPush(GUARD, ''); spare += 1; } catch (e) { /* history not writable */ }
  }

  /* One spare entry above the app, so a single press can never empty the stack. */
  function ensureSpare() {
    if (exiting || armed || drained) return;
    if (spare < 1) pushGuard();
  }

  function pushLayer() {
    try { realPush(LAYER, ''); layerHeld += 1; } catch (e) { /* the panel just stays open */ }
  }

  /* Drop one of our panel entries without treating it as a Back press. */
  function dropLayerEntry() {
    if (layerHeld <= 0) return;
    layerHeld -= 1;
    ownPops += 1;
    try { realBack(); } catch (e) { ownPops -= 1; }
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

  /* One entry per open panel, one spare above everything, nothing extra. */
  function syncLayers() {
    const open = layers();
    if (open > 0) { drained = false; armed = false; clearTimeout(armTimer); }
    ensureSpare();  /* the spare always sits under the panel entries */
    while (layerHeld < open) pushLayer();
    while (layerHeld > open) dropLayerEntry();
  }

  /* The first press at home: swallow it and keep the app on its first history entry.
     The next Back press is then a plain system Back with nothing behind it, which is
     exactly what closes an installed app. A tap puts the spare entry back. */
  function armExit() {
    armed = true;
    drained = true;
    spare = 0;
    showToast('اضغط رجوع مرة تانية للخروج');
    clearTimeout(armTimer);
    armTimer = setTimeout(() => { armed = false; hideToast(); }, ARM_MS);
  }

  /* A short hint, only while the app waits for the second press. */
  let toastEl = null;
  let toastTimer = null;
  function showToast(text) {
    try {
      if (!toastEl) {
        toastEl = document.createElement('div');
        toastEl.className = 'ltt-back-toast';
        toastEl.setAttribute('role', 'status');
        (document.body || document.documentElement).appendChild(toastEl);
      }
      toastEl.textContent = text;
      toastEl.style.opacity = '1';
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toastEl.style.opacity = '0'; }, 1800);
    } catch (e) { /* no hint: Back still behaves the same */ }
  }
  function hideToast() {
    clearTimeout(toastTimer);
    if (toastEl) toastEl.style.opacity = '0';
  }

  /* The second press in a row: leave the app for real. Close the window where the
     host allows it, then walk out of our own history entries in one step and let
     Back carry the page out, which is what closes an installed app. */
  function leaveApp() {
    armed = false;
    clearTimeout(armTimer);
    exiting = true;
    spare = 0;
    layerHeld = 0;
    appHeld = 0;
    hideToast();
    try { window.close(); } catch (e) { /* installed app: not allowed */ }
    setTimeout(() => { try { history.go(-3); } catch (e) { /* clamped to the first entry */ } }, 0);
    setTimeout(() => { try { realBack(); } catch (e) { /* nothing behind us */ } }, 140);
    clearTimeout(exitTimer);
    exitTimer = setTimeout(() => {
      exiting = false;
      drained = true;  /* stay on the first entry: the next press closes the app */
    }, EXIT_MS);
  }

  /* A tap means the user is not double-pressing Back: go back to a safe state. */
  function onInteract() {
    armed = false;
    clearTimeout(armTimer);
    hideToast();
    drained = false;
    ensureSpare();
  }

  /* Keep the app's own history calls from eating our spare entry. */
  history.pushState = function (state, title, url) {
    if (state && state.tzGuard) { ensureSpare(); return; }
    const out = realPush(state, title, url);
    appHeld += 1;
    return out;
  };

  history.replaceState = function (state, title, url) {
    return realReplace(state, title, url);
  };

  history.back = function () {
    /* the app's own "leave" path: never let it consume the spare by itself */
    if (spare > 0 && !exiting) return;
    ownPops += 1;
    realBack();
  };

  window.addEventListener('popstate', (event) => {
    if (ownPops > 0) { ownPops -= 1; event.stopImmediatePropagation(); ensureSpare(); return; }

    if (appHeld > 0) { appHeld -= 1; return; }

    if (layerHeld > 0) {
      /* The press landed on one of our panel entries: close the panel. */
      event.stopImmediatePropagation();
      layerHeld -= 1;
      armed = false;
      clearTimeout(armTimer);
      closeTopLayer();
      syncLayers();
      return;
    }

    if (spare > 0) spare -= 1;

    if (!HOME()) {
      /* A route screen: the app's own history decides where Back goes. */
      armed = false;
      clearTimeout(armTimer);
      drained = false;
      return;
    }

    event.stopImmediatePropagation();
    const wasArmed = armed;
    armed = false;
    clearTimeout(armTimer);
    if (exiting) return;
    if (wasArmed) { leaveApp(); return; }
    armExit();
  }, true);

  /* The exit dialog and its hint line must never be visible. */
  const style = document.createElement('style');
  style.textContent =
    '.tz-modal,.tz-exit-hint{display:none!important}' +
    'html.ltt-home .tz-app-back{display:none!important}' +
    '.ltt-back-toast{position:fixed;inset-inline:0;bottom:18px;margin:0 auto;width:max-content;' +
    'max-width:88vw;background:rgba(30,91,69,.94);color:#f4efec;font-size:14px;line-height:1.6;' +
    'padding:8px 16px;border-radius:999px;box-shadow:0 6px 18px rgba(0,0,0,.18);text-align:center;' +
    'opacity:0;transition:opacity .25s ease;pointer-events:none;z-index:9999}';
  (document.head || document.documentElement).appendChild(style);

  function syncChrome() {
    const home = HOME() && !document.querySelector('.tz-panel-wrap');
    document.documentElement.classList.toggle('ltt-home', home);
  }

  const root = document.getElementById('root');
  if (root && window.MutationObserver) {
    new MutationObserver(() => { syncChrome(); syncLayers(); })
      .observe(root, { childList: true, subtree: true });
  }

  ['pointerdown', 'keydown', 'click'].forEach((type) => {
    window.addEventListener(type, onInteract, { capture: true, passive: true });
  });
  window.addEventListener('hashchange', () => { syncChrome(); syncLayers(); });
  window.addEventListener('pageshow', () => { drained = false; syncChrome(); syncLayers(); });
  window.addEventListener('focus', () => { drained = false; ensureSpare(); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { drained = false; ensureSpare(); }
  });

  /* The app pushes a guard entry of its own while it mounts, before this file runs.
     Fold it into ours, so the app keeps exactly one spare entry and two presses in a
     row still leave it. The spare is pushed again once that step has settled. */
  let folded = false;
  if (history.state && history.state.tzGuard === true) {
    ownPops += 1;
    try { realBack(); folded = true; } catch (e) { ownPops -= 1; }
  }

  syncChrome();
  syncLayers();  /* pushes the spare entry unconditionally: never trust a restored history.state */
  if (folded) setTimeout(() => { ensureSpare(); syncChrome(); }, 200);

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
