// ============================================================
// AccessBridge AI — popup.js
// Controls: verbosity slider + feature toggles only.
// API key and model are managed in options.html (separate page).
// ============================================================

const DEFAULT_SETTINGS = {
  verbosity: 1,
  features: {
    semanticSimplifier: true,
    spatialDescriber: true,
    githubDecoder: true,
    socialSignal: true,
    jargonTooltips: true
  }
};

const $ = (id) => document.getElementById(id);

const verbositySlider = $('verbositySlider');
const rangeFill = $('rangeFill');
const saveBtn = $('saveBtn');
const toastEl = $('toast');

// ── Toast ──────────────────────────────────────────────────
function showToast(msg, duration = 1600) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  setTimeout(() => toastEl.classList.remove('show'), duration);
}

// ── Slider UI ──────────────────────────────────────────────
function updateSliderUI(val) {
  const v = parseInt(val);
  const pct = (v / 2) * 100;
  rangeFill.style.width = `${pct}%`;
  const thumb = document.getElementById('rangeThumb');
  if (thumb) thumb.style.left = `${pct}%`;
  [0, 1, 2].forEach((i) =>
    $(`label-${i}`)?.classList.toggle('active', i === v)
  );
}

verbositySlider.addEventListener('input', () =>
  updateSliderUI(verbositySlider.value)
);

// ── Load settings ──────────────────────────────────────────
async function loadSettings() {
  const settings = await new Promise((resolve) =>
    chrome.storage.local.get(DEFAULT_SETTINGS, resolve)
  );

  verbositySlider.value = settings.verbosity ?? 1;
  updateSliderUI(settings.verbosity ?? 1);

  Object.entries(settings.features || {}).forEach(([key, enabled]) => {
    const label = $(`toggle-${key}`);
    if (!label) return;
    const checkbox = label.querySelector('input[type=checkbox]');
    if (!checkbox) return;
    checkbox.checked = enabled;
    label.classList.toggle('enabled', enabled);
  });
}

// ── Feature toggle click handler ───────────────────────────
document.querySelectorAll('.feature-toggle').forEach((label) => {
  label.addEventListener('click', () => {
    const checkbox = label.querySelector('input[type=checkbox]');
    // Use setTimeout 0 so the checked state has already flipped
    setTimeout(() => label.classList.toggle('enabled', checkbox.checked), 0);
  });
});

// ── Save ───────────────────────────────────────────────────
saveBtn.addEventListener('click', async () => {
  const verbosity = parseInt(verbositySlider.value);
  const features = {};

  document.querySelectorAll('.feature-toggle input[type=checkbox]').forEach((cb) => {
    features[cb.name] = cb.checked;
  });

  saveBtn.textContent = 'Saving…';
  saveBtn.disabled = true;

  await new Promise((resolve) =>
    chrome.storage.local.set({ verbosity, features }, resolve)
  );

  saveBtn.textContent = 'Save';
  saveBtn.disabled = false;
  showToast('✓ Saved');
});

// ── Open Options Page ──────────────────────────────────────
$('openOptionsBtn').addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

loadSettings();
