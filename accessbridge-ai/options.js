// ============================================================
// AccessBridge AI — options.js (full settings page)
// Manages: verbosity, features, optional API key override,
// optional model overrides. Opened in its own browser tab.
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

const verbositySlider  = $('verbositySlider');
const rangeFill        = $('rangeFill');
const saveBtn          = $('saveBtn');
const resetBtn         = $('resetBtn');
const apiKeyInput      = $('apiKeyInput');
const textModelInput   = $('textModelInput');
const visionModelInput = $('visionModelInput');
const testBtn          = $('testBtn');
const statusBadge      = $('statusBadge');
const statusText       = $('statusText');
const toastEl          = $('toast');

// ── Toast ──────────────────────────────────────────────────
function showToast(msg, duration = 1800) {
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
    chrome.storage.local.get(
      { ...DEFAULT_SETTINGS, apiKey: '', textModel: '', visionModel: '' },
      resolve
    )
  );

  verbositySlider.value = settings.verbosity ?? 1;
  updateSliderUI(settings.verbosity ?? 1);

  // Only show key if user has previously saved a custom one
  if (settings.apiKey) apiKeyInput.value = settings.apiKey;
  if (settings.textModel) textModelInput.value = settings.textModel;
  if (settings.visionModel) visionModelInput.value = settings.visionModel;

  Object.entries(settings.features || {}).forEach(([key, enabled]) => {
    const label = $(`toggle-${key}`);
    if (!label) return;
    const checkbox = label.querySelector('input[type=checkbox]');
    if (!checkbox) return;
    checkbox.checked = enabled;
    label.classList.toggle('enabled', enabled);
  });
}

// ── Feature Toggles ────────────────────────────────────────
document.querySelectorAll('.feature-toggle').forEach((label) => {
  label.addEventListener('click', () => {
    const checkbox = label.querySelector('input[type=checkbox]');
    setTimeout(() => label.classList.toggle('enabled', checkbox.checked), 0);
  });
});

// ── Save ───────────────────────────────────────────────────
saveBtn.addEventListener('click', async () => {
  const verbosity  = parseInt(verbositySlider.value);
  const apiKey     = apiKeyInput.value.trim();
  const textModel  = textModelInput.value.trim();
  const visionModel = visionModelInput.value.trim();
  const features   = {};

  document.querySelectorAll('.feature-toggle input[type=checkbox]').forEach((cb) => {
    features[cb.name] = cb.checked;
  });

  saveBtn.textContent = 'Saving…';
  saveBtn.disabled = true;

  await new Promise((resolve) =>
    chrome.storage.local.set({ verbosity, features, apiKey, textModel, visionModel }, resolve)
  );

  saveBtn.textContent = 'Save Changes';
  saveBtn.disabled = false;
  showToast('✓ Settings saved — reload any open tabs to apply');
});

// ── Reset ──────────────────────────────────────────────────
resetBtn.addEventListener('click', async () => {
  if (!confirm('Reset all settings to defaults? Your custom API key will be cleared.')) return;
  await new Promise((resolve) =>
    chrome.storage.local.set({ ...DEFAULT_SETTINGS, apiKey: '', textModel: '', visionModel: '' }, resolve)
  );
  loadSettings();
  showToast('Settings reset to defaults');
});

// ── Test Connection ────────────────────────────────────────
testBtn.addEventListener('click', async () => {
  statusBadge.classList.remove('show', 'ok', 'err');
  testBtn.disabled = true;
  testBtn.textContent = '⏳ Testing…';

  const result = await sendMessage({ type: 'TEST_CONNECTION' });

  testBtn.disabled = false;
  testBtn.textContent = '🔌 Test Connection';

  if (result?.ok) {
    statusBadge.className = 'status-badge show ok';
    statusText.textContent = 'Connected — API key is working';
  } else {
    statusBadge.className = 'status-badge show err';
    statusText.textContent = result?.error || 'Connection failed. Check the API key.';
  }
});

// ── Utilities ──────────────────────────────────────────────
function sendMessage(payload) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(payload, (response) => {
      if (chrome.runtime.lastError)
        resolve({ ok: false, error: chrome.runtime.lastError.message });
      else
        resolve(response);
    });
  });
}

loadSettings();
