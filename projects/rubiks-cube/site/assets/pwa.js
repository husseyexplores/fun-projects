/* App install + offline support.
 * Opened as local files (file://) the pages work as normal pages: no manifest,
 * no service worker (browsers don't allow them there). Served over http(s),
 * this adds the manifest, registers sw.js, and runs the install card on the home page.
 */
(() => {
  const hosted = location.protocol === 'https:' || location.protocol === 'http:';
  const canSave = hosted && 'serviceWorker' in navigator;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let installPrompt = null;

  // Classes for CSS, set before the page draws: e.g. the "All projects" link only shows on
  // the hosted site (where ../ is the homepage), not in local files or the installed app.
  if (hosted) document.documentElement.classList.add('hosted');
  if (standalone) document.documentElement.classList.add('installed');

  if (hosted) {
    // Added from script so file:// pages don't log a blocked-manifest error.
    const link = document.createElement('link');
    link.rel = 'manifest';
    link.href = 'manifest.webmanifest';
    document.head.appendChild(link);
  }

  if (canSave) {
    const hadWorker = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').catch((err) => console.warn('Offline support unavailable:', err));
    // A new version was installed while this page was open.
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadWorker) showUpdateToast(); });
  }

  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installPrompt = e;
    renderCard();
  });
  addEventListener('appinstalled', () => { installPrompt = null; renderCard(true); });

  function showUpdateToast() {
    if (document.querySelector('.pwa-toast')) return;
    const t = document.createElement('div');
    t.className = 'pwa-toast';
    t.setAttribute('role', 'status');
    t.innerHTML = '<span>The guide was updated.</span>';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn';
    btn.textContent = 'Reload';
    btn.addEventListener('click', () => location.reload());
    t.appendChild(btn);
    document.body.appendChild(t);
  }

  // Home page card (#pwa-card): offline status + install button / instructions.
  let offlineReady = false;
  function renderCard(justInstalled) {
    const card = document.getElementById('pwa-card');
    if (!card) return;
    if (!hosted) {
      card.innerHTML = '<p><b>You\'re viewing the local files.</b> Everything works here, but you can\'t install from local files. ' +
        'To install it as an app, open the hosted version of this guide.</p>';
      return;
    }
    const status = !canSave
      ? 'This browser can\'t save the guide for offline use.'
      : offlineReady ? '<b>Saved for offline use ✓</b> Every page works without internet in this browser.'
      : 'Saving every page for offline use…';
    let how;
    if (standalone || justInstalled) how = '<b>Installed ✓</b> Open it from your home screen or app list.';
    else if (installPrompt) how = '<button class="btn" type="button" id="pwa-install">Install app</button>';
    else if (ios) how = 'On iPhone or iPad: open this page in <b>Safari</b>, tap <b>Share</b>, then <b>Add to Home Screen</b>.';
    else how = 'To install: use your browser menu → <b>Install app</b> or <b>Add to Home Screen</b>. (Firefox on desktop can\'t install apps, but the offline copy still works.)';
    card.innerHTML = '<p style="margin-top:0">' + status + '</p><p style="margin-bottom:0">' + how + '</p>';
    const btn = document.getElementById('pwa-install');
    if (btn) btn.addEventListener('click', async () => {
      const p = installPrompt;
      installPrompt = null;
      await p.prompt();
      renderCard();
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    renderCard();
    if (canSave) navigator.serviceWorker.ready.then(() => { offlineReady = true; renderCard(); });
  });
})();
