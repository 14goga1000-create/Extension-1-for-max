/* MAX Glass Business · логика попапа */

const DEFAULTS = {
  mgEnabled: true,
  mgAnimations: false,
  mgAccent: '#5b9dff',
  mgGlass: 45,
  mgCleanChat: true,
  mgForceDark: true,
};

const $ = (id) => document.getElementById(id);

const toggles = ['mgEnabled', 'mgAnimations', 'mgCleanChat', 'mgForceDark'];
const accentInput = $('mgAccent');
const glassInput = $('mgGlass');
const glassOut = $('glassOut');
const swatches = [...document.querySelectorAll('.swatch[data-color]')];

let state = { ...DEFAULTS };

function paint() {
  document.documentElement.style.setProperty('--accent', state.mgAccent);
  toggles.forEach((id) => {
    $(id).checked = Boolean(state[id]);
  });
  accentInput.value = state.mgAccent;
  glassInput.value = state.mgGlass;
  glassOut.textContent = `${state.mgGlass}%`;
  swatches.forEach((s) => {
    s.classList.toggle('active', s.dataset.color.toLowerCase() === state.mgAccent.toLowerCase());
  });
}

function save(patch) {
  state = { ...state, ...patch };
  paint();
  chrome.storage.sync.set(patch);
}

chrome.storage.sync.get(DEFAULTS, (stored) => {
  state = { ...DEFAULTS, ...(stored || {}) };
  paint();
});

toggles.forEach((id) => {
  $(id).addEventListener('change', (e) => save({ [id]: e.target.checked }));
});

swatches.forEach((s) => {
  s.addEventListener('click', () => save({ mgAccent: s.dataset.color }));
});

accentInput.addEventListener('input', (e) => {
  document.documentElement.style.setProperty('--accent', e.target.value);
});

accentInput.addEventListener('change', (e) => save({ mgAccent: e.target.value }));

glassInput.addEventListener('input', (e) => {
  glassOut.textContent = `${e.target.value}%`;
});

glassInput.addEventListener('change', (e) => save({ mgGlass: Number(e.target.value) }));

$('reset').addEventListener('click', () => {
  chrome.storage.sync.remove(Object.keys(DEFAULTS));
  state = { ...DEFAULTS };
  paint();
});

$('openMax').addEventListener('click', (e) => {
  e.preventDefault();
  chrome.tabs.create({ url: 'https://web.max.ru/' });
});
