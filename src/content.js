(() => {
  if (window.__rsvp) return;

  const CLOSING = `["'”’)\\]]*$`;
  const SENTENCE_END = new RegExp(`[.!?…]${CLOSING}`);
  const CLAUSE_END = new RegExp(`[,;:—–]${CLOSING}`);
  const MARGIN = 12;
  const GAP = 10;

  const ICON_CLOSE =
    '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 3l8 8M11 3l-8 8"/></svg>';
  const ICON_SETTINGS =
    '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M2 4h7M13 4h1M2 12h1M7 12h7"/><circle cx="11" cy="4" r="2"/><circle cx="5" cy="12" r="2"/></svg>';

  const STYLE = `
    :host { all: initial; }
    .card {
      position: fixed; z-index: 2147483647; top: 0; left: 0;
      width: min(440px, calc(100vw - 24px)); box-sizing: border-box;
      background: var(--bg); color: var(--fg);
      border: 1px solid var(--line); border-radius: 12px;
      box-shadow: 0 14px 40px rgba(0, 0, 0, 0.28), 0 2px 8px rgba(0, 0, 0, 0.16);
      font: 14px/1.5 "Segoe UI", system-ui, -apple-system, sans-serif;
      animation: pop 0.14s ease-out;
    }
    @keyframes pop { from { opacity: 0; transform: translateY(4px) scale(0.98); } }
    @keyframes blink { 50% { opacity: 0; } }
    @media (prefers-reduced-motion: reduce) { .card { animation: none; } }
    .dark { --bg: #17191e; --fg: #e8e6e3; --muted: #8b9099; --accent: #ff5a4f; --line: #2c3038; --btn: #22252c; }
    .light { --bg: #fcfbf8; --fg: #1d1d1f; --muted: #6b6f76; --accent: #d92d20; --line: #e3e0d9; --btn: #f0ede7; }
    .head {
      display: flex; align-items: center; gap: 2px;
      padding: 6px 6px 6px 14px; border-bottom: 1px solid var(--line);
      cursor: grab; user-select: none;
    }
    .head.dragging { cursor: grabbing; }
    .title { flex: 1; font-size: 13px; font-weight: 600; }
    .icon {
      display: grid; place-items: center; width: 28px; height: 28px; padding: 0;
      background: none; border: none; border-radius: 6px; color: var(--muted); cursor: pointer;
    }
    .icon:hover { background: var(--btn); color: var(--fg); }
    .body { padding: 12px 14px; }
    .foot { padding: 0 14px 12px; user-select: none; }
    .btn {
      font: inherit; font-size: 12.5px; color: var(--fg); background: var(--btn);
      border: 1px solid var(--line); border-radius: 6px; padding: 4px 10px; cursor: pointer;
    }
    .btn:hover:not(:disabled) { border-color: var(--muted); }
    .btn:disabled { opacity: 0.45; cursor: default; }
    .btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
    .row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .group { display: flex; align-items: center; gap: 4px; }
    .actions { display: flex; justify-content: flex-end; gap: 6px; }

    .stage {
      position: relative; display: flex; align-items: center; overflow: hidden;
      height: calc(var(--fs) * 2.2); cursor: pointer; user-select: none;
      font-size: var(--fs); line-height: 1;
    }
    .stage::before, .stage::after {
      content: ""; position: absolute; left: 50%; width: 2px; height: 10px;
      background: var(--line); transform: translateX(-1px);
    }
    .stage::before { top: 0; }
    .stage::after { bottom: 0; }
    .word { display: flex; width: 100%; white-space: pre; }
    .left { flex: 1; text-align: right; }
    .right { flex: 1; text-align: left; }
    .pivot { color: var(--accent); }
    .pivot.multi { color: inherit; font-size: 0.8em; }
    .progress { height: 3px; margin-top: 10px; background: var(--line); border-radius: 2px; overflow: hidden; }
    .fill { height: 100%; width: 0; background: var(--accent); transition: width 0.15s linear; }
    .wpm { min-width: 58px; font-size: 12.5px; text-align: center; font-variant-numeric: tabular-nums; }
    .meta { display: flex; justify-content: space-between; margin-top: 8px; font-size: 11.5px; color: var(--muted); }
    .time { font-variant-numeric: tabular-nums; }

    .status { color: var(--muted); font-size: 13px; }
    .status.error { color: var(--accent); }
    .output {
      max-height: min(50vh, 360px); overflow-y: auto; white-space: pre-wrap; overflow-wrap: anywhere;
      user-select: text; cursor: text;
    }
    .output.streaming::after {
      content: ""; display: inline-block; width: 7px; height: 1em; margin-left: 2px;
      vertical-align: text-bottom; background: var(--accent); animation: blink 1s steps(1) infinite;
    }
    .foot.ai { padding-top: 0; }
  `;

  const READER_BODY = `
    <div class="stage" data-action="toggle">
      <div class="word"><span class="left"></span><span class="pivot"></span><span class="right"></span></div>
    </div>
    <div class="progress"><div class="fill"></div></div>
  `;

  const READER_FOOT = `
    <div class="row">
      <div class="group">
        <button class="btn" data-action="back" title="Previous sentence (Left)">&larr;</button>
        <button class="btn primary play" data-action="toggle" title="Play / pause (Space)">Play</button>
        <button class="btn" data-action="forward" title="Next sentence (Right)">&rarr;</button>
      </div>
      <div class="group">
        <button class="btn" data-action="wpm-down" title="Slower (Down)">&minus;</button>
        <span class="wpm"></span>
        <button class="btn" data-action="wpm-up" title="Faster (Up)">+</button>
      </div>
      <div class="group">
        <button class="btn chunk" data-action="chunk" title="Words per frame"></button>
        <button class="btn" data-action="font-down" title="Smaller text">A&minus;</button>
        <button class="btn" data-action="font-up" title="Larger text">A+</button>
      </div>
    </div>
    <div class="meta">
      <span class="time"></span>
      <span>Space &middot; &larr; &rarr; &middot; &uarr; &darr; &middot; Esc</span>
    </div>
  `;

  const AI_BODY = '<div class="status"></div><div class="output" hidden></div>';

  let settings = { ...RSVP_DEFAULTS };
  let host = null;
  let ui = null;
  let mode = null;
  let target = { kind: 'none', rect: null };

  let words = [];
  let index = 0;
  let timer = null;
  let finished = false;

  let source = '';
  let output = '';
  let streaming = false;
  let port = null;

  const saveTimers = {};
  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

  function stripMarkdown(text) {
    return text
      .replace(/\r/g, '')
      .replace(/```[\s\S]*?```/g, '\n\n')
      .replace(/^(\s{0,3}#{1,6}\s.*)$/gm, '$1\n\n')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/^\s{0,3}(#{1,6}|>|[-*+•]|\d+\.)\s+/gm, '')
      .replace(/\*\*|__|`|\*/g, '');
  }

  function tokenize(text) {
    const tokens = [];
    for (const paragraph of stripMarkdown(text).split(/\n\s*\n/)) {
      const parts = paragraph.split(/\s+/).filter((part) => /[\p{L}\p{N}]/u.test(part));
      parts.forEach((part, i) => tokens.push({ text: part, paraEnd: i === parts.length - 1 }));
    }
    return tokens;
  }

  const endsSentence = (word) => word.paraEnd || SENTENCE_END.test(word.text);
  const endsClause = (word) => CLAUSE_END.test(word.text);

  function frameAt(start) {
    const frame = [];
    for (let i = start; i < words.length && frame.length < settings.chunk; i++) {
      frame.push(words[i]);
      if (endsSentence(words[i])) break;
    }
    return frame;
  }

  function frameDelay(frame) {
    const last = frame[frame.length - 1];
    const longest = Math.max(...frame.map((word) => word.text.length));
    let extra = last.paraEnd ? 1.6 : endsSentence(last) ? 1.1 : endsClause(last) ? 0.5 : 0;
    if (longest > 8) extra += 0.3;
    return (60000 / settings.wpm) * (frame.length + extra);
  }

  function pivotIndex(word) {
    const lead = Math.max(0, word.search(/[\p{L}\p{N}]/u));
    const n = word.length - lead;
    return lead + (n <= 1 ? 0 : n <= 5 ? 1 : n <= 9 ? 2 : n <= 13 ? 3 : 4);
  }

  function renderWord() {
    if (!ui || mode !== 'read') return;
    const frame = frameAt(index);
    if (frame.length === 1) {
      const text = frame[0].text;
      const p = pivotIndex(text);
      ui.left.textContent = text.slice(0, p);
      ui.pivot.textContent = text.slice(p, p + 1);
      ui.right.textContent = text.slice(p + 1);
      ui.pivot.classList.remove('multi');
    } else {
      ui.left.textContent = '';
      ui.pivot.textContent = frame.length ? frame.map((word) => word.text).join(' ') : 'Nothing to read';
      ui.right.textContent = '';
      ui.pivot.classList.add('multi');
    }
    renderReaderStatus();
  }

  function renderReaderStatus() {
    if (!ui || mode !== 'read') return;
    const total = Math.max(words.length, 1);
    const done = finished ? words.length : index;
    const seconds = Math.round(((words.length - done) * 60) / settings.wpm);
    const percent = Math.round((done / total) * 100);
    ui.fill.style.width = `${percent}%`;
    ui.time.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} left · ${words.length} words`;
    ui.wpm.textContent = `${settings.wpm} wpm`;
    ui.chunk.textContent = settings.chunk === 1 ? '1 word' : `${settings.chunk} words`;
    ui.play.textContent = timer ? 'Pause' : finished ? 'Again' : 'Play';
  }

  function step() {
    const frame = frameAt(index);
    renderWord();
    timer = setTimeout(() => {
      const next = index + frame.length;
      if (next >= words.length) {
        timer = null;
        finished = true;
        renderReaderStatus();
        return;
      }
      index = next;
      step();
    }, frameDelay(frame));
  }

  function play() {
    if (timer || !words.length) return;
    if (finished) {
      index = 0;
      finished = false;
    }
    step();
  }

  function pause() {
    clearTimeout(timer);
    timer = null;
    renderReaderStatus();
  }

  const toggle = () => (timer ? pause() : play());

  function seek(position) {
    if (!words.length) return;
    index = clamp(position, 0, words.length - 1);
    finished = false;
    if (timer) {
      clearTimeout(timer);
      step();
    } else {
      renderWord();
    }
  }

  function sentenceStart(i) {
    let j = i;
    while (j > 0 && !endsSentence(words[j - 1])) j--;
    return j;
  }

  function back() {
    const start = sentenceStart(index);
    seek(index - start <= settings.chunk && start > 0 ? sentenceStart(start - 1) : start);
  }

  function forward() {
    let j = index;
    while (j < words.length - 1 && !endsSentence(words[j])) j++;
    if (j + 1 < words.length) seek(j + 1);
  }

  function saveSetting(key, value) {
    settings[key] = value;
    clearTimeout(saveTimers[key]);
    saveTimers[key] = setTimeout(() => chrome.storage.sync.set({ [key]: value }), 400);
  }

  function adjust(key, direction) {
    const [min, max, stepSize] = RSVP_LIMITS[key];
    saveSetting(key, clamp(settings[key] + direction * stepSize, min, max));
    applyTheme();
    renderWord();
  }

  function cycleChunk() {
    saveSetting('chunk', (settings.chunk % RSVP_LIMITS.chunk[1]) + 1);
    renderWord();
  }

  function startReader(text) {
    stopAi();
    pause();
    words = tokenize(text);
    index = 0;
    finished = false;
    setMode('read');
    renderWord();
    setTimeout(() => mode === 'read' && play(), 350);
  }

  function cleanOutput(text) {
    return text
      .replace(/\*\*|__/g, '')
      .replace(/^[ \t]*[-*][ \t]+/gm, '• ')
      .trim();
  }

  function rewriteResult() {
    return cleanOutput(output).replace(/^["“]([\s\S]*)["”]$/, '$1');
  }

  function startAi(action, text) {
    pause();
    source = text;
    setMode(action);
    runAi();
  }

  function stopAi() {
    port?.disconnect();
    port = null;
    streaming = false;
  }

  function runAi() {
    stopAi();
    output = '';
    streaming = true;
    renderAi('Connecting...');
    const current = chrome.runtime.connect({ name: 'ai' });
    port = current;
    const finish = (status = '', isError = false) => {
      if (port !== current) return;
      streaming = false;
      port = null;
      current.disconnect();
      renderAi(status, isError);
    };
    current.onMessage.addListener((message) => {
      if (port !== current) return;
      if (message.type === 'status') renderAi(message.text);
      else if (message.type === 'delta') {
        output += message.text;
        renderAi();
      } else if (message.type === 'done') {
        if (cleanOutput(output)) finish();
        else finish('The model returned an empty answer. Try again.', true);
      }
      else if (message.type === 'error') finish(message.message, true);
    });
    current.onDisconnect.addListener(() => finish('Lost connection to the extension. Try again.', true));
    current.postMessage({ action: mode, text: source });
  }

  function renderAi(status = '', isError = false) {
    if (!ui || mode === 'read') return;
    const text = cleanOutput(output);
    ui.status.textContent = status;
    ui.status.hidden = !status || (Boolean(text) && !isError);
    ui.status.classList.toggle('error', isError);
    ui.output.textContent = text;
    ui.output.hidden = !text;
    ui.output.classList.toggle('streaming', streaming && Boolean(text));
    if (streaming) ui.output.scrollTop = ui.output.scrollHeight;
    for (const button of ui.foot.querySelectorAll('[data-needs-output]')) button.disabled = streaming || !text;
  }

  function canReplace() {
    return target.kind !== 'none' && target.el?.isConnected;
  }

  function aiFooter() {
    const buttons =
      mode === 'rewrite'
        ? [
            canReplace() && '<button class="btn primary" data-action="replace" data-needs-output>Replace</button>',
            '<button class="btn" data-action="copy" data-needs-output>Copy</button>',
            '<button class="btn" data-action="regenerate">Try again</button>',
          ]
        : [
            '<button class="btn primary" data-action="speed-read" data-needs-output>Speed read this</button>',
            '<button class="btn" data-action="copy" data-needs-output>Copy</button>',
            '<button class="btn" data-action="regenerate">Regenerate</button>',
          ];
    return `<div class="actions">${buttons.filter(Boolean).join('')}</div>`;
  }

  async function copy(button) {
    const text = mode === 'rewrite' ? rewriteResult() : cleanOutput(output);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    button.textContent = 'Copied';
    setTimeout(() => button.isConnected && (button.textContent = 'Copy'), 1200);
  }

  function replaceSelection() {
    const text = rewriteResult();
    const { el } = target;
    if (target.kind === 'field') {
      el.focus();
      el.setSelectionRange(target.start, target.end);
      if (!document.execCommand('insertText', false, text)) {
        el.setRangeText(text, target.start, target.end, 'end');
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
    } else {
      el.focus();
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(target.range);
      if (!document.execCommand('insertText', false, text)) {
        target.range.deleteContents();
        target.range.insertNode(document.createTextNode(text));
      }
    }
    close();
  }

  const ACTION_HANDLERS = {
    close: () => close(),
    settings: () => chrome.runtime.sendMessage({ type: 'open-settings' }),
    toggle,
    back,
    forward,
    'wpm-down': () => adjust('wpm', -1),
    'wpm-up': () => adjust('wpm', 1),
    'font-down': () => adjust('fontSize', -1),
    'font-up': () => adjust('fontSize', 1),
    chunk: cycleChunk,
    copy: (button) => copy(button),
    replace: replaceSelection,
    regenerate: runAi,
    'speed-read': () => startReader(cleanOutput(output)),
  };

  const READER_KEYS = {
    ' ': toggle,
    ArrowLeft: back,
    ArrowRight: forward,
    ArrowUp: ACTION_HANDLERS['wpm-up'],
    ArrowDown: ACTION_HANDLERS['wpm-down'],
  };

  function onKey(event) {
    const action = event.key === 'Escape' ? close : mode === 'read' ? READER_KEYS[event.key] : null;
    if (!action) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    action();
  }

  function onOutsideMouseDown(event) {
    if (!event.composedPath().includes(host)) close();
  }

  function onCardMouseDown(event) {
    if (event.target.closest('.output')) return;
    event.preventDefault();
    const head = event.target.closest('.head');
    if (!head || event.target.closest('button')) return;
    const rect = ui.card.getBoundingClientRect();
    const offsetX = event.clientX - rect.left;
    const offsetY = event.clientY - rect.top;
    head.classList.add('dragging');
    const move = (e) => moveCard(e.clientY - offsetY, e.clientX - offsetX);
    const up = () => {
      head.classList.remove('dragging');
      window.removeEventListener('mousemove', move, true);
      window.removeEventListener('mouseup', up, true);
    };
    window.addEventListener('mousemove', move, true);
    window.addEventListener('mouseup', up, true);
  }

  function onCardClick(event) {
    const button = event.target.closest('[data-action]');
    if (button && !button.disabled) ACTION_HANDLERS[button.dataset.action]?.(button);
  }

  function moveCard(top, left) {
    const { width, height } = ui.card.getBoundingClientRect();
    ui.card.style.top = `${clamp(top, MARGIN, Math.max(MARGIN, innerHeight - height - MARGIN))}px`;
    ui.card.style.left = `${clamp(left, MARGIN, Math.max(MARGIN, innerWidth - width - MARGIN))}px`;
  }

  function keepInView() {
    if (!ui) return;
    const rect = ui.card.getBoundingClientRect();
    moveCard(rect.top, rect.left);
  }

  function place(anchor) {
    const { width, height } = ui.card.getBoundingClientRect();
    if (!anchor || (!anchor.width && !anchor.height)) {
      moveCard(innerHeight * 0.22, (innerWidth - width) / 2);
      return;
    }
    const below = anchor.bottom + GAP;
    const above = anchor.top - GAP - height;
    const top =
      below + height <= innerHeight - MARGIN ? below : above >= MARGIN ? above : (innerHeight - height) / 2;
    moveCard(top, anchor.left);
  }

  function applyTheme() {
    if (!ui) return;
    ui.card.className = `card ${settings.theme}`;
    ui.card.style.setProperty('--fs', `${settings.fontSize}px`);
  }

  function setMode(next) {
    mode = next;
    ui.title.textContent = RSVP_ACTIONS[next].title;
    ui.body.innerHTML = next === 'read' ? READER_BODY : AI_BODY;
    ui.foot.innerHTML = next === 'read' ? READER_FOOT : aiFooter();
    ui.foot.classList.toggle('ai', next !== 'read');
    const $ = (selector) => ui.card.querySelector(selector);
    Object.assign(ui, {
      left: $('.left'),
      pivot: $('.pivot'),
      right: $('.right'),
      fill: $('.fill'),
      time: $('.time'),
      wpm: $('.wpm'),
      chunk: $('.chunk'),
      play: $('.play'),
      status: $('.status'),
      output: $('.output'),
    });
    applyTheme();
  }

  function build() {
    host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>${STYLE}</style>
      <div class="card" role="dialog" aria-label="RSVP Reader">
        <div class="head">
          <span class="title"></span>
          <button class="icon" data-action="settings" title="Settings">${ICON_SETTINGS}</button>
          <button class="icon" data-action="close" title="Close (Esc)">${ICON_CLOSE}</button>
        </div>
        <div class="body"></div>
        <div class="foot"></div>
      </div>`;
    const card = root.querySelector('.card');
    ui = { card, title: root.querySelector('.title'), body: root.querySelector('.body'), foot: root.querySelector('.foot') };
    card.addEventListener('mousedown', onCardMouseDown);
    card.addEventListener('click', onCardClick);
    new ResizeObserver(keepInView).observe(card);
    document.documentElement.appendChild(host);
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('mousedown', onOutsideMouseDown, true);
  }

  function close() {
    stopAi();
    clearTimeout(timer);
    timer = null;
    window.removeEventListener('keydown', onKey, true);
    document.removeEventListener('mousedown', onOutsideMouseDown, true);
    host?.remove();
    host = null;
    ui = null;
    mode = null;
  }

  function deepActiveElement() {
    let el = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    return el;
  }

  function captureSelection() {
    const active = deepActiveElement();
    const isField =
      active &&
      (active.tagName === 'TEXTAREA' || (active.tagName === 'INPUT' && /^(text|search|email|url)$/i.test(active.type)));
    if (isField && active.selectionEnd > active.selectionStart) {
      return {
        kind: 'field',
        el: active,
        start: active.selectionStart,
        end: active.selectionEnd,
        rect: active.getBoundingClientRect(),
      };
    }
    const selection = window.getSelection();
    if (!selection?.rangeCount || selection.isCollapsed) return { kind: 'none', rect: null };
    const range = selection.getRangeAt(0).cloneRange();
    const node = range.commonAncestorContainer;
    let editable = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    if (!editable?.isContentEditable) editable = null;
    while (editable?.parentElement?.isContentEditable) editable = editable.parentElement;
    return { kind: editable ? 'rich' : 'none', el: editable, range, rect: range.getBoundingClientRect() };
  }

  function pageText() {
    const root = document.querySelector('article') || document.querySelector('main, [role="main"]') || document.body;
    return root.innerText;
  }

  async function open(action, text) {
    const captured = captureSelection();
    close();
    settings = { ...RSVP_DEFAULTS, ...(await chrome.storage.sync.get(RSVP_DEFAULTS)) };
    target = captured;
    build();
    const content = text && text.trim() ? text : action === 'read' ? pageText() : '';
    if (action === 'read') startReader(content);
    else if (content.trim()) startAi(action, content);
    else {
      setMode(action);
      renderAi('Select some text first.', true);
    }
    place(captured.rect);
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    for (const [key, { newValue }] of Object.entries(changes)) if (key in settings) settings[key] = newValue;
    applyTheme();
    renderWord();
  });

  window.__rsvp = { open };
})();
