/* App install + offline support.
 * Opened as local files (file://) the page works as a normal page: no manifest,
 * no service worker (browsers don't allow them there). Served over http(s),
 * this adds the manifest, registers sw.js, and shows an "Install app" button when the
 * browser offers one.
 */
(() => {
  'use strict';

  const hosted = location.protocol === 'https:' || location.protocol === 'http:';
  const canSave = hosted && 'serviceWorker' in navigator;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let installPrompt = null;

  // Classes for CSS, set before the page draws: the "All projects" link only shows on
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

  const installBtn = () => document.getElementById('pwa-install');

  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installPrompt = e;
    const btn = installBtn();
    if (btn) btn.hidden = false;
  });
  addEventListener('appinstalled', () => {
    installPrompt = null;
    const btn = installBtn();
    if (btn) btn.hidden = true;
  });

  document.addEventListener('DOMContentLoaded', () => {
    const btn = installBtn();
    if (!btn) return;
    btn.hidden = !installPrompt;
    btn.addEventListener('click', async () => {
      const p = installPrompt;
      if (!p) return;
      installPrompt = null;
      btn.hidden = true;
      await p.prompt();
    });
  });

  function showUpdateToast() {
    if (document.querySelector('.pwa-toast')) return;
    const t = document.createElement('div');
    t.className = 'pwa-toast';
    t.setAttribute('role', 'status');
    t.innerHTML = '<span>A new version is ready.</span>';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Reload';
    btn.addEventListener('click', () => location.reload());
    t.appendChild(btn);
    document.body.appendChild(t);
  }
})();
