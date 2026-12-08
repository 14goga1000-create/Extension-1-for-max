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

  /* Плавный индикатор выбранного чата: полоска переезжает между пунктами.
     Геометрия кэшируется между перерисовками списка, поэтому даже если
     приложение пересоздаёт DOM, полоска стартует из прошлой позиции
     и красиво доезжает до нового выбранного чата. */
  const SELECTED_CHAT =
    '[aria-selected="true"], [class*="selected"]:not([class*="unselected"])';
  let barGeo = null;

  function findChatItem(list, selected) {
    const cell = selected.closest('.cell');
    if (cell && cell.parentElement === list) return cell;
    let item = selected;
    while (item && item.parentElement !== list) item = item.parentElement;
    return item;
  }

  function selectedItem(list) {
    for (const el of list.querySelectorAll(SELECTED_CHAT)) {
      const item = findChatItem(list, el);
      if (item) return item;
    }
    return null;
  }

  function positionIndicator(list, bar, animate) {
    const item = selectedItem(list);
    if (!item) {
      bar.classList.remove('mg-indicator--visible');
      return;
    }
    const listRect = list.getBoundingClientRect();
    const itemRect = item.getBoundingClientRect();
    const y = Math.round((itemRect.top - listRect.top + list.scrollTop + 8) * 100) / 100;
    const h = Math.round(Math.max(12, itemRect.height - 16) * 100) / 100;

    if (!animate) bar.style.setProperty('transition', 'none', 'important');
    bar.style.transform = `translate3d(0, ${y}px, 0)`;
    bar.style.height = `${h}px`;
    bar.classList.add('mg-indicator--visible');
    barGeo = { y, h };
    if (!animate) {
      void bar.offsetHeight; // фиксируем стартовую точку до включения transition
      bar.style.removeProperty('transition');
    }
  }

  function ensureIndicator() {
    if (!settings.mgEnabled) {
      barGeo = null;
      document.querySelectorAll('.mg-indicator').forEach((el) => el.remove());
      return;
    }
    const lists = document.querySelectorAll('.chatList');
    const list = Array.from(lists).find((el) => el.getBoundingClientRect().width > 0) || lists[0];
    if (!list) return;
    document.querySelectorAll('.mg-indicator').forEach((el) => {
      if (el.parentElement !== list) el.remove();
    });
    if (getComputedStyle(list).position === 'static') list.style.position = 'relative';
    let bar = list.querySelector(':scope > .mg-indicator');
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'mg-indicator';
      bar.setAttribute('aria-hidden', 'true');
      if (barGeo) {
        bar.style.setProperty('transition', 'none', 'important');
        bar.style.transform = `translate3d(0, ${barGeo.y}px, 0)`;
        bar.style.height = `${barGeo.h}px`;
      }
      list.appendChild(bar);
      if (barGeo) void bar.offsetHeight;
      requestAnimationFrame(() => {
        bar.style.removeProperty('transition');
        positionIndicator(list, bar, barGeo !== null);
      });
      let last = 0;
      const schedule = () => {
        if (document.hidden) return;
        const now = performance.now();
        if (now - last < 16) return; // не чаще одного кадра
        last = now;
        positionIndicator(list, bar, true);
      };
      new MutationObserver(schedule).observe(list, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['class', 'aria-selected'],
      });
      window.addEventListener('resize', schedule);
    }
    positionIndicator(list, bar, true);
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
