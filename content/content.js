/* ==========================================================================
   MAX Glass Business · content script
   Читает настройки из chrome.storage, навешивает data-атрибуты на <html>
   и держит принудительно тёмную схему, если это включено.
   Ничего в приложении не перехватывает и не меняет поведение.
   ========================================================================== */

(() => {
  'use strict';

  const DEFAULTS = {
    mgEnabled: true,
    mgAnimations: true,
    mgAccent: '#5b9dff',
    mgGlass: 45,
    mgCleanChat: true,
    mgForceDark: true,
  };

  const root = document.documentElement;
  let settings = { ...DEFAULTS };

  function ensureAmbient() {
    if (document.querySelector('.mg-ambient')) return;
    const el = document.createElement('div');
    el.className = 'mg-ambient';
    el.setAttribute('aria-hidden', 'true');
    (document.body || root).appendChild(el);
  }

  function forceDark() {
    if (root.getAttribute('data-color-scheme') !== 'dark') {
      root.setAttribute('data-color-scheme', 'dark');
    }
    document.querySelectorAll('[data-color-theme][data-color-scheme]').forEach((el) => {
      if (el.getAttribute('data-color-scheme') !== 'dark') {
        el.setAttribute('data-color-scheme', 'dark');
      }
    });
  }

  function apply(next) {
    settings = { ...settings, ...next };

    root.dataset.mg = settings.mgEnabled ? 'on' : 'off';
    root.dataset.mgAnim = settings.mgAnimations ? 'on' : 'off';
    root.dataset.mgWallpaper = settings.mgCleanChat ? 'clean' : 'keep';
    root.style.setProperty('--mg-accent', settings.mgAccent || DEFAULTS.mgAccent);
    root.style.setProperty('--mg-glass', String(Number(settings.mgGlass) || DEFAULTS.mgGlass));

    if (settings.mgEnabled && settings.mgForceDark) forceDark();
    ensureAmbient();
  }

  chrome.storage.sync.get(DEFAULTS, (stored) => apply(stored || DEFAULTS));

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    const next = {};
    for (const [key, value] of Object.entries(changes)) next[key] = value.newValue;
    apply(next);
  });

  /* Приложение может перерисовать тему и сбросить схему на «светлую».
     Лёгкая страховка раз в 1.5 секунды, без наблюдателей за всем DOM. */
  setInterval(() => {
    if (settings.mgEnabled && settings.mgForceDark) forceDark();
  }, 1500);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', ensureAmbient, { once: true });
  } else {
    ensureAmbient();
  }
})();
