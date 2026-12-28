import { calculateQuote } from './calculator.js';

const $ = (id) => document.getElementById(id);
const pressureFirst = document.body.dataset.focus === 'pressure';

const state = {
  windows: !pressureFirst,
  pressure: pressureFirst,
  tier: null,
  stories: '1',
  addOns: { interior: false, screens: false, tracks: false },
  surfaces: { driveway: false, patio: false, siding: false },
};

const LABELS = {
  interior: 'interior',
  screens: 'screens',
  tracks: 'tracks',
  driveway: 'driveway and walkways',
  patio: 'patio or deck',
  siding: 'house siding',
};

const chosen = (group) => Object.keys(group).filter((key) => group[key]).map((key) => LABELS[key]);

function describe(status) {
  if (!state.windows && !state.pressure) return 'Pick a service to get started.';
  if (status === 'custom') return 'Homes with 101+ panes need a custom quote. Happy to price that by phone or text.';
  if (status === 'empty') {
    return state.windows ? 'Pick how many panes you need cleaned.' : 'Pick what you need washed.';
  }
  const parts = [];
  if (state.windows) parts.push('Exterior windows', ...chosen(state.addOns));
  if (state.pressure) parts.push(...chosen(state.surfaces));
  parts.push(state.stories === '3' ? '3+ story home' : `${state.stories}-story home`);
  const text = parts.join(' · ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function refresh() {
  $('serviceWindows').checked = state.windows;
  $('servicePressure').checked = state.pressure;
  $('windowsGroup').hidden = !state.windows;
  $('pressureGroup').hidden = !state.pressure;

  const { status, total } = calculateQuote(state);
  const price = $('estimateValue');
  price.textContent = status === 'priced' ? `$${total}` : status === 'custom' ? 'Custom' : '—';
  price.dataset.state = status;
  $('estimateBreakdown').textContent = describe(status);

  const panel = $('estimatePanel');
  panel.classList.remove('is-pulse');
  void panel.offsetWidth; // restart the pulse
  panel.classList.add('is-pulse');
}

$('serviceWindows').addEventListener('change', (e) => { state.windows = e.target.checked; refresh(); });
$('servicePressure').addEventListener('change', (e) => { state.pressure = e.target.checked; refresh(); });

document.querySelectorAll('[data-tier]').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.tier = btn.dataset.tier;
    document.querySelectorAll('[data-tier]').forEach((b) => {
      b.classList.toggle('is-selected', b === btn);
      b.setAttribute('aria-pressed', String(b === btn));
    });
    refresh();
  });
});

document.querySelectorAll('input[name="stories"]').forEach((input) => {
  input.addEventListener('change', () => { state.stories = input.value; refresh(); });
});

document.querySelectorAll('[data-addon]').forEach((input) => {
  input.addEventListener('change', () => { state.addOns[input.dataset.addon] = input.checked; refresh(); });
});

document.querySelectorAll('[data-surface]').forEach((input) => {
  input.addEventListener('change', () => { state.surfaces[input.dataset.surface] = input.checked; refresh(); });
});

refresh();
