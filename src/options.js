const $ = (id) => document.getElementById(id);
const NUMERIC = new Set(['wpm', 'chunk', 'fontSize', 'temperature']);
const LIVE_KEYS = ['wpm', 'chunk', 'fontSize', 'theme', 'temperature'];
const saveTimers = {};
let settings;

function save(key, value) {
  settings[key] = value;
  clearTimeout(saveTimers[key]);
  saveTimers[key] = setTimeout(() => chrome.storage.sync.set({ [key]: value }), 250);
  renderOutputs();
}

function renderOutputs() {
  $('wpm-value').textContent = `${settings.wpm} wpm`;
  $('fontSize-value').textContent = `${settings.fontSize} px`;
  $('temperature-value').textContent = settings.temperature.toFixed(1);
}

function setStatus(id, text, kind = '') {
  const el = $(id);
  el.textContent = text;
  el.className = `status ${kind}`;
}

function showPanels() {
  $('local-panel').hidden = settings.provider !== 'local';
  $('builtin-panel').hidden = settings.provider !== 'builtin';
}

function baseUrl() {
  return $('baseUrl').value.trim().replace(/\/+$/, '');
}

async function connect() {
  let pattern;
  try {
    pattern = rsvpOriginPattern(baseUrl());
  } catch {
    setStatus('local-status', 'Enter a URL like http://localhost:1234/v1', 'error');
    return;
  }
  save('baseUrl', baseUrl());
  const granted = await chrome.permissions.request({ origins: [pattern] });
  if (!granted) {
    setStatus('local-status', 'Access was not granted, so the extension cannot talk to the server.', 'error');
    return;
  }
  await refreshModels();
}

async function refreshModels() {
  const base = baseUrl();
  setStatus('local-status', 'Connecting...');
  try {
    const response = await fetch(`${base}/models`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const { data = [] } = await response.json();
    const ids = data.map((entry) => entry.id).filter((id) => !/embed/i.test(id));
    fillModels(ids);
    if (ids.length) setStatus('local-status', `Connected. ${ids.length} model${ids.length > 1 ? 's' : ''} found.`, 'ok');
    else setStatus('local-status', 'Connected, but no chat models found. Download one first.', 'error');
  } catch (error) {
    const message = /403/.test(error.message)
      ? `Cannot reach ${base}. Ollama needs OLLAMA_ORIGINS set, see the README.`
      : rsvpUnreachableMessage(base);
    setStatus('local-status', message, 'error');
  }
}

function fillModels(ids) {
  const select = $('model');
  const options = ['', ...new Set([...ids, settings.model].filter(Boolean))];
  select.replaceChildren(
    ...options.map((id) => {
      const option = document.createElement('option');
      option.value = id;
      option.textContent = id || 'First available';
      if (id && !ids.includes(id)) option.textContent += ' (not on server)';
      return option;
    }),
  );
  select.value = settings.model;
}

async function initBuiltin() {
  const input = $('builtin-choice').querySelector('input');
  if (!('LanguageModel' in self)) {
    input.disabled = true;
    $('builtin-note').textContent = 'Not available in this browser.';
    return;
  }
  const availability = await LanguageModel.availability(RSVP_BUILTIN_OPTIONS);
  const messages = {
    available: ['Ready. The model is downloaded.', 'ok'],
    downloadable: ['The model needs a one-time download (a few GB).', ''],
    downloading: ['The model is downloading...', ''],
    unavailable: ["This device doesn't meet the model's hardware requirements.", 'error'],
  };
  const [text, kind] = messages[availability] ?? [`Status: ${availability}`, ''];
  setStatus('builtin-status', text, kind);
  $('download').hidden = availability !== 'downloadable' && availability !== 'downloading';
}

async function downloadBuiltin() {
  setStatus('builtin-status', 'Starting download...');
  try {
    const session = await LanguageModel.create({
      ...RSVP_BUILTIN_OPTIONS,
      monitor(monitor) {
        monitor.addEventListener('downloadprogress', (event) =>
          setStatus('builtin-status', `Downloading... ${Math.round(event.loaded * 100)}%`),
        );
      },
    });
    session.destroy();
    await initBuiltin();
  } catch (error) {
    setStatus('builtin-status', `Download failed: ${error.message}`, 'error');
  }
}

async function init() {
  settings = { ...RSVP_DEFAULTS, ...(await chrome.storage.sync.get(RSVP_DEFAULTS)) };

  for (const key of LIVE_KEYS) {
    const el = $(key);
    el.value = settings[key];
    el.addEventListener('input', () => save(key, NUMERIC.has(key) ? Number(el.value) : el.value));
  }

  $('baseUrl').value = settings.baseUrl;
  $('baseUrl').addEventListener('change', () => save('baseUrl', baseUrl()));
  $('model').addEventListener('change', (event) => save('model', event.target.value));
  fillModels([]);

  for (const radio of document.querySelectorAll('input[name="provider"]')) {
    radio.checked = radio.value === settings.provider;
    radio.addEventListener('change', () => {
      save('provider', radio.value);
      showPanels();
    });
  }

  for (const button of document.querySelectorAll('[data-preset]')) {
    button.addEventListener('click', () => {
      $('baseUrl').value = button.dataset.preset;
      if (settings.baseUrl !== button.dataset.preset) save('model', '');
      connect();
    });
  }

  $('connect').addEventListener('click', connect);
  $('download').addEventListener('click', downloadBuiltin);

  renderOutputs();
  showPanels();
  initBuiltin();

  const hasAccess = await chrome.permissions
    .contains({ origins: [rsvpOriginPattern(settings.baseUrl)] })
    .catch(() => false);
  if (hasAccess) refreshModels();
  else setStatus('local-status', 'Click Connect to allow access to the server.');
}

init();
