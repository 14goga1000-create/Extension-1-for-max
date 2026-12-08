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
