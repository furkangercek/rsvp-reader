var RSVP_DEFAULTS = {
  wpm: 350,
  chunk: 1,
  fontSize: 40,
  theme: 'dark',
  provider: 'none',
  baseUrl: 'http://localhost:1234/v1',
  model: '',
  temperature: 0.4,
};

var RSVP_LIMITS = { wpm: [100, 1200, 25], fontSize: [24, 72, 4], chunk: [1, 3, 1] };

var RSVP_MAX_INPUT_CHARS = 30000;

var RSVP_BUILTIN_OPTIONS = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
};

var RSVP_ACTIONS = {
  read: { title: 'Speed read' },
  summarize: {
    title: 'Summary',
    system:
      'You summarize text. Reply with 3 to 6 short bullet points, each starting with "- ". ' +
      'Keep the key facts and conclusions. No title, no preamble, no closing remarks.',
  },
  eli5: {
    title: "Explain like I'm 5",
    system:
      'Explain the text so a curious 10-year-old understands it. Use simple words and short sentences, ' +
      'and one everyday analogy if it helps. Keep it under 150 words. No preamble.',
  },
  rewrite: {
    title: 'Rewrite',
    system:
      "Rewrite the user's text with clearer, more natural wording. Keep the original meaning, tone, " +
      'language, point of view and roughly the same length. Fix grammar and spelling. ' +
      'Output only the rewritten text, without quotes, labels or explanations.',
  },
};

function rsvpMessages(action, text, model) {
  const noThink = /qwen/i.test(model || '') ? ' /no_think' : '';
  return [
    { role: 'system', content: RSVP_ACTIONS[action].system + noThink },
    { role: 'user', content: text.slice(0, RSVP_MAX_INPUT_CHARS) },
  ];
}

function rsvpUnreachableMessage(baseUrl) {
  return (
    `Cannot reach ${baseUrl}. Start the server first. ` +
    'LM Studio: run "lms server start" or switch the server on in the Developer tab (opening the app is not enough). ' +
    'Ollama: open the app or run "ollama serve".'
  );
}

function rsvpOriginPattern(baseUrl) {
  const url = new URL(baseUrl);
  return `${url.protocol}//${url.hostname}/*`;
}
