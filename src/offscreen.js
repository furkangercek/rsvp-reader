chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'builtin') return;
  const controller = new AbortController();
  let session = null;

  port.onDisconnect.addListener(() => {
    controller.abort();
    session?.destroy();
  });

  port.onMessage.addListener(async ({ messages }) => {
    try {
      if (!('LanguageModel' in self)) throw new Error('This browser has no built-in model.');
      const availability = await LanguageModel.availability(RSVP_BUILTIN_OPTIONS);
      if (availability === 'unavailable') throw new Error("This device can't run the built-in model.");
      if (availability === 'downloadable') {
        throw new Error('The built-in model is not downloaded yet. Open Settings and click Download model.');
      }
      port.postMessage({
        type: 'status',
        text: availability === 'downloading' ? 'The model is still downloading...' : 'Starting the on-device model...',
      });

      const [system, user] = messages;
      session = await LanguageModel.create({
        ...RSVP_BUILTIN_OPTIONS,
        initialPrompts: [{ role: 'system', content: system.content }],
        signal: controller.signal,
      });
      for await (const chunk of session.promptStreaming(user.content, { signal: controller.signal })) {
        port.postMessage({ type: 'delta', text: chunk });
      }
      port.postMessage({ type: 'done' });
    } catch (error) {
      if (!controller.signal.aborted) port.postMessage({ type: 'error', message: error.message || String(error) });
    }
  });
});
