if (typeof importScripts === 'function') importScripts('shared.js');

const MENU = [
  { id: 'read', title: 'Speed read', ai: false },
  { id: 'summarize', title: 'Summarize', ai: true },
  { id: 'eli5', title: "Explain like I'm 5", ai: true },
  { id: 'rewrite', title: 'Rewrite', ai: true },
];

const COMMANDS = {
  'read-selection': 'read',
  'rewrite-selection': 'rewrite',
  'summarize-selection': 'summarize',
  'eli5-selection': 'eli5',
};

class AiError extends Error {}

async function loadSettings() {
  return { ...RSVP_DEFAULTS, ...(await chrome.storage.sync.get(RSVP_DEFAULTS)) };
}

async function setupMenus() {
  const { provider } = await loadSettings();
  await chrome.contextMenus.removeAll();
  for (const item of MENU) {
    chrome.contextMenus.create({
      id: item.id,
      title: item.title,
      contexts: ['selection'],
      visible: !item.ai || provider !== 'none',
    });
  }
}

chrome.runtime.onInstalled.addListener(setupMenus);
chrome.runtime.onStartup.addListener(setupMenus);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'sync' || !changes.provider) return;
  const visible = changes.provider.newValue !== 'none';
  for (const item of MENU.filter((entry) => entry.ai)) chrome.contextMenus.update(item.id, { visible });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab?.id || !MENU.some((item) => item.id === info.menuItemId)) return;
  const fromFrame = await selectionIn(tab.id, { frameIds: [info.frameId ?? 0] });
  await openCard(tab.id, info.menuItemId, fromFrame || info.selectionText || '');
});

chrome.commands.onCommand.addListener(async (command, tab) => {
  const action = COMMANDS[command];
  if (!action) return;
  const target = tab ?? (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  if (target?.id) await openCard(target.id, action, await pageSelection(target.id));
});

chrome.action.onClicked.addListener(async (tab) => {
  if (tab?.id) await openCard(tab.id, 'read', await pageSelection(tab.id));
});

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === 'open-settings') chrome.runtime.openOptionsPage();
});

async function pageSelection(tabId) {
  return (await selectionIn(tabId, { allFrames: true })) || (await selectionIn(tabId, {}));
}

async function selectionIn(tabId, frames) {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId, ...frames },
      func: () => {
        const el = document.activeElement;
        const isField =
          el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && /^(text|search|email|url)$/i.test(el.type)));
        const fieldText = isField ? el.value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0) : '';
        return fieldText || window.getSelection()?.toString() || '';
      },
    });
    return results.map((result) => result.result).find((text) => text && text.trim()) ?? '';
  } catch {
    return '';
  }
}

async function openCard(tabId, action, text) {
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['src/shared.js', 'src/content.js'] });
    await chrome.scripting.executeScript({
      target: { tabId },
      func: (selectedAction, selectedText) => window.__rsvp.open(selectedAction, selectedText),
      args: [action, text || null],
    });
  } catch (error) {
    console.warn('RSVP Reader cannot run on this page:', error.message);
  }
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'ai') return;
  const controller = new AbortController();
  let builtin = null;
  const send = (message) => {
    try {
      port.postMessage(message);
    } catch {
      controller.abort();
    }
  };

  port.onDisconnect.addListener(() => {
    controller.abort();
    builtin?.disconnect();
  });

  port.onMessage.addListener(async ({ action, text }) => {
    const settings = await loadSettings();
    try {
      if (settings.provider === 'local') {
        await streamLocal(settings, action, text, controller.signal, send);
        send({ type: 'done' });
      } else if (settings.provider === 'builtin') {
        builtin = await connectBuiltin(send);
        builtin.postMessage({ messages: rsvpMessages(action, text, '') });
      } else {
        throw new AiError('AI actions are turned off. Choose a provider in Settings.');
      }
    } catch (error) {
      if (!controller.signal.aborted) send({ type: 'error', message: describeError(error, settings) });
    }
  });
});

function describeError(error, settings) {
  if (error instanceof AiError) return error.message;
  if (error.name === 'TypeError') {
    return `Cannot reach ${settings.baseUrl}. Make sure LM Studio or Ollama is running and its server is started.`;
  }
  return error.message || String(error);
}

async function streamLocal(settings, action, text, signal, send) {
  const base = settings.baseUrl.replace(/\/+$/, '');
  const hasAccess = await chrome.permissions.contains({ origins: [rsvpOriginPattern(base)] });
  if (!hasAccess) throw new AiError(`No access to ${base} yet. Open Settings and click Connect.`);

  send({ type: 'status', text: 'Waiting for the model...' });
  const model = settings.model || (await firstModel(base, signal));
  const response = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: rsvpMessages(action, text, model),
      temperature: settings.temperature,
      stream: true,
    }),
    signal,
  });
  if (!response.ok) throw new AiError(await httpErrorMessage(response));

  const emit = thinkFilter((delta) => send({ type: 'delta', text: delta }));
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  let announcedThinking = false;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      const chunk = JSON.parse(data);
      if (chunk.error) throw new AiError(chunk.error.message || String(chunk.error));
      const delta = chunk.choices?.[0]?.delta ?? {};
      if (delta.content) emit(delta.content);
      else if ((delta.reasoning_content || delta.reasoning) && !announcedThinking) {
        announcedThinking = true;
        send({ type: 'status', text: 'Model is thinking...' });
      }
    }
  }
}

async function firstModel(base, signal) {
  const response = await fetch(`${base}/models`, { signal });
  if (!response.ok) throw new AiError(await httpErrorMessage(response));
  const { data = [] } = await response.json();
  const model = data.map((entry) => entry.id).find((id) => !/embed/i.test(id));
  if (!model) throw new AiError('The server has no chat model. Download one in LM Studio or run "ollama pull".');
  return model;
}

async function httpErrorMessage(response) {
  if (response.status === 403) {
    return 'The server refused the request (403). For Ollama, set OLLAMA_ORIGINS to "chrome-extension://*,moz-extension://*" and restart it.';
  }
  let detail = '';
  try {
    const body = await response.json();
    detail = body.error?.message || body.error || body.message || '';
  } catch {}
  return `Server error ${response.status}${detail ? `: ${detail}` : ''}`;
}

function thinkFilter(emit) {
  let state = 'start';
  let buffer = '';
  return (chunk) => {
    if (state === 'pass') return emit(chunk);
    buffer += chunk;
    if (state === 'start') {
      const head = buffer.trimStart();
      if (head.length < 7 && '<think>'.startsWith(head)) return;
      if (!head.startsWith('<think>')) {
        state = 'pass';
        emit(buffer);
        buffer = '';
        return;
      }
      state = 'think';
    }
    const end = buffer.indexOf('</think>');
    if (end === -1) return;
    const rest = buffer.slice(end + 8).trimStart();
    state = 'pass';
    buffer = '';
    if (rest) emit(rest);
  };
}

async function connectBuiltin(send) {
  if (!chrome.offscreen) throw new AiError("This browser has no built-in model. Choose Local server in Settings.");
  try {
    await chrome.offscreen.createDocument({
      url: 'src/offscreen.html',
      reasons: ['WORKERS'],
      justification: 'Runs the browser built-in language model',
    });
  } catch (error) {
    if (!/single offscreen/i.test(error.message)) throw error;
  }
  const port = chrome.runtime.connect({ name: 'builtin' });
  let finished = false;
  port.onMessage.addListener((message) => {
    if (message.type === 'done' || message.type === 'error') finished = true;
    send(message);
  });
  port.onDisconnect.addListener(() => {
    if (!finished) send({ type: 'error', message: 'The built-in model stopped unexpectedly. Try again.' });
  });
  return port;
}
