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
    ensureIndicator();
  }

  /* Плавный индикатор выбранного чата: полоска переезжает между пунктами списка. */
  const SELECTED_CHAT =
    '[aria-selected="true"], [class*="selected"]:not([class*="unselected"])';

  function positionIndicator(list, bar) {
    const selected = list.querySelector(SELECTED_CHAT);
    if (!selected) {
      bar.classList.remove('mg-indicator--visible');
      return;
    }
    let item = selected.closest('.cell');
    if (!item || item.parentElement !== list) {
      item = selected;
      while (item && item.parentElement !== list) item = item.parentElement;
    }
    if (!item) return;
    const listRect = list.getBoundingClientRect();
    const itemRect = item.getBoundingClientRect();
    const y = itemRect.top - listRect.top + list.scrollTop + 8;
    const h = Math.max(12, itemRect.height - 16);
    bar.style.transform = `translate3d(0, ${y}px, 0)`;
    bar.style.height = `${h}px`;
    bar.classList.add('mg-indicator--visible');
  }

  function ensureIndicator() {
    if (!settings.mgEnabled) {
      document.querySelectorAll('.mg-indicator').forEach((el) => el.remove());
      return;
    }
    const lists = document.querySelectorAll('.chatList');
    const list = Array.from(lists).find((el) => el.getBoundingClientRect().width > 0) || lists[0];
    if (!list) return;
    if (getComputedStyle(list).position === 'static') list.style.position = 'relative';
    let bar = list.querySelector(':scope > .mg-indicator');
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'mg-indicator';
      bar.setAttribute('aria-hidden', 'true');
      list.appendChild(bar);
      let frame = 0;
      const schedule = () => {
        if (frame) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          positionIndicator(list, bar);
        });
      };
      new MutationObserver(schedule).observe(list, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['class', 'aria-selected'],
      });
      window.addEventListener('resize', schedule);
    }
    positionIndicator(list, bar);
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
    ensureIndicator();
  }, 1500);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', ensureAmbient, { once: true });
  } else {
    ensureAmbient();
  }
})();
