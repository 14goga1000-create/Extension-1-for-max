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
    mgAnimations: false,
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

  /* AGENT-28 START · плавный индикатор выбранного чата.
     Полоска переезжает между пунктами списка. Геометрия кэшируется между
     перерисовками, поэтому даже если приложение пересоздаёт DOM или
     открывает/закрывает поиск, полоска стартует из прошлой позиции и
     доезжает до нового выбранного чата без рестарта из нуля. */
  const SELECTED_CHAT =
    '[aria-selected="true"], [class*="selected"]:not([class*="unselected"])';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let barGeo = null;      // последняя позиция полоски { y, h } в координатах списка
  let barList = null;     // список, в котором сейчас живёт полоска
  let barEl = null;       // сама полоска
  let barObserver = null; // наблюдатель за изменениями списка
  let barResize = null;   // наблюдатель за размером списка
  let barScrollList = null;
  let barRaf = 0;         // запланированный кадр
  let barItem = null;     // ячейка, под которой сейчас стоит полоска (OPT2-28)

  function findChatItem(list, selected) {
    const cell = selected.closest('.cell');
    if (cell && cell.parentElement === list) return cell;
    let item = selected;
    while (item && item.parentElement !== list) item = item.parentElement;
    if (!item || item === list || item.classList.contains('mg-indicator')) return null;
    return item;
  }

  /* strong-совпадение - настоящий aria-selected; weak - эвристика по классу.
     При strict=true возвращаются только strong-совпадения. */
  function selectedItem(list, strict) {
    let weak = null;
    for (const el of list.querySelectorAll(SELECTED_CHAT)) {
      const item = findChatItem(list, el);
      if (!item) continue;
      if (el.closest('[aria-selected="true"]')) return item;
      if (!strict && !weak) weak = item;
    }
    return weak;
  }

  function positionIndicator(animate) {
    const list = barList;
    const bar = barEl;
    if (!list || !bar || !bar.isConnected) return;

    const listRect = list.getBoundingClientRect();
    if (listRect.width <= 0) return; // список скрыт (панель свёрнута) - не трогаем полоску

    const item = selectedItem(list);
    const itemRect = item ? item.getBoundingClientRect() : null;
    barItem = item || null; // OPT2-28: нужен наблюдателю, чтобы не реагировать на чужие ячейки
    if (!item || !itemRect || itemRect.height <= 0) {
      /* Выбранный чат отфильтрован поиском или скрыт: полоска плавно гаснет,
         но запоминает позицию, чтобы вернуться именно оттуда. */
      bar.classList.remove('mg-indicator--visible');
      return;
    }

    const y = Math.round((itemRect.top - listRect.top + list.scrollTop + 8) * 100) / 100;
    const h = Math.round(Math.max(12, itemRect.height - 16) * 100) / 100;
    const snap = !animate || reduceMotion.matches;

    if (snap) bar.style.setProperty('transition', 'none', 'important');
    bar.style.transform = `translate3d(0, ${y}px, 0)`;
    bar.style.height = `${h}px`;
    bar.classList.add('mg-indicator--visible');
    barGeo = { y, h };

    if (snap) {
      void bar.offsetHeight; // фиксируем стартовую точку до включения transition
      bar.style.removeProperty('transition');
    }
  }

  /* Мутации, скролл и ресайз сливаются в один кадр: полоска не перезапускается
     чаще раза в кадр и не теряет события, пришедшие в том же кадре. */
  function scheduleBar() {
    if (barRaf || document.hidden) return;
    barRaf = requestAnimationFrame(() => {
      barRaf = 0;
      positionIndicator(true);
    });
  }

  function detachBar() {
    if (barObserver) { barObserver.disconnect(); barObserver = null; }
    if (barResize) { barResize.disconnect(); barResize = null; }
    if (barScrollList) {
      barScrollList.removeEventListener('scroll', scheduleBar);
      barScrollList = null;
    }
    if (barRaf) { cancelAnimationFrame(barRaf); barRaf = 0; }
    barList = null;
    barEl = null;
    barItem = null; // OPT2-28
  }

  function attachBar(list) {
    detachBar();
    barList = list;
    if (getComputedStyle(list).position === 'static') list.style.position = 'relative';

    let bar = list.querySelector(':scope > .mg-indicator');
    const fresh = !bar;
    if (fresh) {
      bar = document.createElement('div');
      bar.className = 'mg-indicator';
      bar.setAttribute('aria-hidden', 'true');
      if (barGeo) {
        // Стартуем из позиции прошлого списка - без прыжка в (0, 0).
        bar.style.setProperty('transition', 'none', 'important');
        bar.style.transform = `translate3d(0, ${barGeo.y}px, 0)`;
        bar.style.height = `${barGeo.h}px`;
        bar.classList.add('mg-indicator--visible');
      }
      list.appendChild(bar);
    }
    barEl = bar;

    /* OPT2-28: реагируем только на то, что реально может сдвинуть полоску -
       сам список, выбранную ячейку и смену выбора. Текст последнего сообщения,
       бейджи и прочая перерисовка чужих ячеек полоску не трогают. */
    barObserver = new MutationObserver((records) => {
      for (const record of records) {
        if (record.target === bar || bar.contains(record.target)) continue;
        if (record.type === 'childList') {
          if (record.target === list) { scheduleBar(); return; }
          if (
            barItem &&
            (barItem === record.target ||
              barItem.contains(record.target) ||
              [...record.addedNodes].some((n) => n.contains(barItem)) ||
              [...record.removedNodes].some((n) => n.contains(barItem)))
          ) {
            scheduleBar();
            return;
          }
          continue;
        }
        scheduleBar();
        return;
      }
    });
    barObserver.observe(list, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['class', 'aria-selected', 'hidden', 'data-selected'],
    });

    if (typeof ResizeObserver === 'function') {
      barResize = new ResizeObserver(scheduleBar);
      barResize.observe(list);
    }
    barScrollList = list;
    list.addEventListener('scroll', scheduleBar, { passive: true });

    if (fresh && barGeo) {
      void bar.offsetHeight;
      requestAnimationFrame(() => {
        if (barEl !== bar) return;
        bar.style.removeProperty('transition');
        positionIndicator(true);
      });
    } else if (fresh) {
      positionIndicator(false); // первая установка - сразу на место, без въезда из (0, 0)
    } else {
      scheduleBar();
    }
  }

  function ensureIndicator() {
    if (!settings.mgEnabled) {
      detachBar();
      barGeo = null;
      document.querySelectorAll('.mg-indicator').forEach((el) => el.remove());
      return;
    }
    const lists = Array.from(document.querySelectorAll('.chatList'));
    if (!lists.length) {
      /* OPT2-28: списков нет - снимаем наблюдатели, чтобы не держать мёртвый DOM. */
      if (barList) detachBar();
      return;
    }
    const visible = lists.filter((el) => el.getBoundingClientRect().width > 0);

    /* Приоритет: не дёргать полоску, если текущий список видим и в нём есть
       выбор. Иначе - видимый список с настоящим aria-selected, затем с
       эвристическим «selected», затем текущий, затем первый видимый. */
    let list = null;
    if (barList && visible.includes(barList) && selectedItem(barList)) list = barList;
    if (!list) list = visible.find((el) => selectedItem(el, true)) || null;
    if (!list) list = visible.find((el) => selectedItem(el)) || null;
    if (!list && barList && visible.includes(barList)) list = barList;
    if (!list) list = visible[0] || lists[0];

    document.querySelectorAll('.mg-indicator').forEach((el) => {
      if (el.parentElement !== list) el.remove();
    });

    if (list !== barList || !list.querySelector(':scope > .mg-indicator')) {
      attachBar(list);
    } else {
      positionIndicator(true);
    }
  }

  window.addEventListener('resize', scheduleBar, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) scheduleBar();
  });
  /* AGENT-28 END */

  chrome.storage.sync.get(DEFAULTS, (stored) => apply(stored || DEFAULTS));

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    const next = {};
    for (const [key, value] of Object.entries(changes)) next[key] = value.newValue;
    apply(next);
  });

  /* OPT2-28 START · никакого опроса раз в 1.5 секунды.
     Тёмная схема возвращается точечно по мутациям атрибутов темы, индикатор
     пересобирается только когда меняется состав списков чатов или пропадает
     сама полоска. В простое не выполняется ни одной проверки. */
  const themeObserver = new MutationObserver((records) => {
    if (!settings.mgEnabled || !settings.mgForceDark) return;
    for (const record of records) {
      const el = record.target;
      if (el.nodeType !== 1) continue;
      if (el.getAttribute('data-color-scheme') === 'dark') continue; // это наша же запись
      if (el === root || (el.hasAttribute('data-color-theme') && el.hasAttribute('data-color-scheme'))) {
        forceDark();
        return;
      }
    }
  });
  themeObserver.observe(root, {
    subtree: true,
    attributes: true,
    attributeFilter: ['data-color-scheme', 'data-color-theme'],
  });

  let ensureQueued = false;
  function scheduleEnsure() {
    if (ensureQueued) return;
    ensureQueued = true;
    requestAnimationFrame(() => {
      ensureQueued = false;
      if (document.hidden) return;
      ensureIndicator();
    });
  }

  /* Список чатов появляется/пересоздаётся редко, поэтому наблюдаем за деревом
     документов, но реагируем только на добавление .chatList и на удаление
     текущего списка/полоски - остальные мутации отсеиваются дешёвыми проверками. */
  const listObserver = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type !== 'childList') continue;
      for (const node of record.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (barList && barList.contains(node)) continue; // элементы текущего списка
        if (node.classList.contains('chatList') || node.querySelector('.chatList')) {
          scheduleEnsure();
          return;
        }
      }
      for (const node of record.removedNodes) {
        if (node.nodeType !== 1) continue;
        if ((barList && node.contains(barList)) || (barEl && node.contains(barEl))) {
          scheduleEnsure();
          return;
        }
      }
    }
  });

  function observeLists() {
    if (!document.body) return;
    listObserver.observe(document.body, { childList: true, subtree: true });
    scheduleEnsure(); // первый проход: список мог быть отрисован до нас
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', observeLists, { once: true });
  } else {
    observeLists();
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) scheduleEnsure();
  });
  /* OPT2-28 END */

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', ensureAmbient, { once: true });
  } else {
    ensureAmbient();
  }
})();
