/* MAX Glass Business · попап: чисто визуальные штрихи.
   Логика настроек живёт в popup.js; здесь только CSS-переменные оформления. */

(() => {
  'use strict';

  const slider = document.getElementById('mgGlass');
  if (!slider) return;

  const DEFAULTS = { mgGlass: Number(slider.value) || 45 };

  function paintFill(value) {
    const min = Number(slider.min) || 0;
    const max = Number(slider.max) || 100;
    const num = Number(value);
    const pct = (((Number.isFinite(num) ? num : DEFAULTS.mgGlass) - min) / (max - min)) * 100;
    slider.style.setProperty('--fill', `${Math.max(0, Math.min(100, pct)).toFixed(2)}%`);
  }

  paintFill(slider.value);
  slider.addEventListener('input', (e) => paintFill(e.target.value));

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
    chrome.storage.sync.get(DEFAULTS, (stored) => paintFill(stored && stored.mgGlass));
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'sync' || !changes.mgGlass) return;
      paintFill(changes.mgGlass.newValue);
    });
  }
})();

/* === AGENT-29 START === */
/* Полировка: живой отклик значения, состояние перетаскивания и акцентная
   подсветка кастомного свотча. Только оформление, логика не затрагивается. */
(() => {
  'use strict';

  const root = document.documentElement;
  const slider = document.getElementById('mgGlass');
  const glassOut = document.getElementById('glassOut');
  const customSwatch = document.querySelector('.swatch--custom');
  const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (customSwatch) {
    const paintAccent = () => {
      const accent = getComputedStyle(root).getPropertyValue('--accent').trim() || '#5b9dff';
      customSwatch.style.setProperty('--c', accent);
    };

    paintAccent();
    if (typeof MutationObserver !== 'undefined') {
      new MutationObserver(paintAccent).observe(root, { attributes: true, attributeFilter: ['style'] });
    }
  }

  if (slider && glassOut && !calm) {
    let tick = 0;
    slider.addEventListener('input', () => {
      glassOut.classList.remove('is-tick');
      void glassOut.offsetWidth;
      glassOut.classList.add('is-tick');
      window.clearTimeout(tick);
      tick = window.setTimeout(() => glassOut.classList.remove('is-tick'), 340);
    });
  }

  if (slider) {
    const release = () => slider.classList.remove('is-dragging');
    slider.addEventListener('pointerdown', () => slider.classList.add('is-dragging'));
    slider.addEventListener('pointerup', release);
    slider.addEventListener('pointercancel', release);
    slider.addEventListener('blur', release);
  }
})();
/* === AGENT-29 END === */
