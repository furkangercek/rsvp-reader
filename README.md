# RSVP Reader

Speed read any selected text one word at a time, right where you are, in Chrome, Brave, Edge, Firefox and other browsers.

![RSVP Reader demo: Explain like I'm 5, speed reading the answer, and Rewrite](docs/demo.gif)

Optional AI actions run on a model on your own computer:

- **Summarize**: the selected text as a few short bullet points.
- **Explain like I'm 5**: the selected text in plain, simple language.
- **Rewrite**: better wording for something you are writing, with one click to replace it in the text box.

Every action opens the same small card next to your selection. Nothing is sent to the internet: with a local model, your text never leaves your computer.

---

## 1. Install the extension

### Chrome, Brave, Edge, Opera, Vivaldi (any Chromium browser)

1. Download `rsvp-reader-vX.Y.Z.zip` from the [Releases](../../releases) page and unzip it somewhere permanent, for example `Documents\rsvp-reader`. The browser loads the extension from this folder, so do not delete it.
2. Open the extensions page:
   - Chrome: `chrome://extensions`
   - Brave: `brave://extensions`
   - Edge: `edge://extensions`
3. Turn on **Developer mode** (a toggle at the top right, or bottom left in Edge).
4. Click **Load unpacked** and choose the unzipped folder (the one that contains `manifest.json`).
5. Optional: click the puzzle icon in the toolbar and pin **RSVP Reader**.

To update later, replace the folder's contents with the new version and click the reload icon on the extension's card.

### Firefox (version 140 or newer)

Firefox only keeps extensions permanently when Mozilla has signed them.

- **If the release has a `.xpi` file**: download it from the [Releases](../../releases) page, open it in Firefox (drag it into a Firefox window works too) and click **Add**. Done.
- **Trying it without signing** (it is removed when Firefox restarts):
  1. Unzip the release zip.
  2. Open `about:debugging#/runtime/this-firefox`.
  3. Click **Load Temporary Add-on...** and choose `manifest.json` in the unzipped folder.

---

## 2. Use it

1. Select some text on any page.
2. Right-click and choose **RSVP Reader > Speed read**, or press <kbd>Alt</kbd>+<kbd>V</kbd>.
3. Reader keys:

| Key | Action |
| --- | --- |
| <kbd>Space</kbd> | Play / pause |
| <kbd>Left</kbd> / <kbd>Right</kbd> | Previous / next sentence |
| <kbd>Up</kbd> / <kbd>Down</kbd> | Faster / slower (25 wpm steps) |
| <kbd>Esc</kbd> | Close |

You can drag the card by its title bar. Pressing <kbd>Alt</kbd>+<kbd>V</kbd> with nothing selected reads the main article on the page. Clicking the toolbar icon opens the settings.

**Local Markdown files:** in Chromium browsers, open the extension's **Details** and turn on **Allow access to file URLs**, then open `.md` files in the browser. Markdown formatting is removed before reading.

**Where it cannot run:** browser pages such as `chrome://` and `about:` pages, extension stores, and the browser's built-in PDF viewer.

---

## 3. Optional: turn on the AI actions

Skip this section if you only want speed reading. The AI menu items stay hidden until you pick a provider.

Open the settings page: click the RSVP Reader icon in the toolbar, or the sliders icon on the card. Then pick one option below.

### Option A: LM Studio (recommended, works in every browser)

1. Install [LM Studio](https://lmstudio.ai).
2. Download a model. Open the **Search** tab and pick one that fits your graphics card:

   | Your GPU memory (VRAM) | Model to search for | Download size |
   | --- | --- | --- |
   | No GPU, or under 8 GB | `gemma-3-4b-it` | about 3 GB |
   | 8 to 12 GB | `gemma-3-12b-it` | about 8 GB |
   | 16 GB or more | `gemma-3-12b-it`, or a larger model you like | 8 GB or more |

   Not sure? Start with `gemma-3-4b-it`. Gemma models write natural English, which helps with Rewrite.
3. Start the server: open the **Developer** tab and switch **Status** to **Running**. It runs on port 1234.
4. In the server settings, turn on:
   - **Just-in-time model loading**, so the model loads on your first request, and
   - **Auto unload unused JIT loaded models** (for example after 10 minutes), so the model frees your GPU memory when you stop using it.
5. Optional: in LM Studio's app settings, turn on **Run LLM server on login**. The server then starts in the background with Windows, and the LM Studio window does not need to be open.
6. In RSVP Reader's settings, choose **Local server**, click the **LM Studio** preset, and click **Allow** when the browser asks for access to `localhost`.
7. Choose your model in the **Model** list. The status line should say **Connected**.

The first request after the model was unloaded takes a few seconds while it loads. The card says "Waiting for the model..." during that time.

### Option B: Ollama

1. Install [Ollama](https://ollama.com).
2. Download a model in a terminal (see the table above to choose a size):

   ```
   ollama pull gemma3:4b
   ```

   or `ollama pull gemma3:12b`.
3. Allow browser extensions to call Ollama. Ollama blocks them unless you set `OLLAMA_ORIGINS`:
   - **Windows**: open *Edit environment variables for your account*, add a variable named `OLLAMA_ORIGINS` with the value `chrome-extension://*,moz-extension://*`, then quit Ollama from the tray and start it again.
   - **macOS**: run `launchctl setenv OLLAMA_ORIGINS "chrome-extension://*,moz-extension://*"` and restart the Ollama app.
   - **Linux (systemd)**: run `sudo systemctl edit ollama`, add `Environment="OLLAMA_ORIGINS=chrome-extension://*,moz-extension://*"` under `[Service]`, then `sudo systemctl restart ollama`.
4. In RSVP Reader's settings, choose **Local server**, click the **Ollama** preset, and click **Allow** when the browser asks.
5. Choose your model in the **Model** list.

### Option C: Chrome's built-in model (Chrome only)

Chrome has a small on-device model (Gemini Nano). It needs no other software, but it writes less well than the models above and needs a capable computer: about 22 GB of free disk space, and either a GPU with more than 4 GB of memory or 16 GB of RAM.

1. In RSVP Reader's settings, choose **Browser built-in**. If it is greyed out, your browser does not offer it.
2. Click **Download model** and wait until the status says **Ready**.

### Use the AI actions

1. Select text, right-click, and choose **Summarize**, **Explain like I'm 5** or **Rewrite**.
2. The answer appears in the card as the model writes it.
   - Summary and explanation: **Speed read this**, **Copy**, **Regenerate**.
   - Rewrite: **Replace** (shown when you selected text inside a text box; undo with <kbd>Ctrl</kbd>+<kbd>Z</kbd>), **Copy**, **Try again**.

Keyboard shortcuts: <kbd>Alt</kbd>+<kbd>R</kbd> rewrites the selection. Summarize and Explain have no default key. Set or change keys at `chrome://extensions/shortcuts` (Brave: `brave://extensions/shortcuts`; Firefox: Add-ons page, gear menu, **Manage Extension Shortcuts**).

---

## Troubleshooting

| Problem | Fix |
| --- | --- |
| "Cannot reach http://localhost:1234/v1" | Start the server. LM Studio: run `lms server start` or switch the server on in the Developer tab; opening the app is not enough. Ollama: open the app or run `ollama serve`. |
| "No access to ... yet" | Open settings and click **Connect**, then allow access. |
| "Server error 403" with Ollama | Set `OLLAMA_ORIGINS` as described in Option B and restart Ollama. |
| Long texts fail with a context length error | In LM Studio, raise the model's **Context Length** (for example to 8192) in its load settings. |
| <kbd>Alt</kbd>+<kbd>V</kbd> does nothing | Another extension took the shortcut. Set a new one on the shortcuts page. |
| Nothing happens on a page | The page is a browser page or PDF viewer, where extensions cannot run. |
| Answers start with long hidden "thinking" | Use a non-reasoning model such as Gemma 3, or turn thinking off for the model in LM Studio. |

## Privacy

RSVP Reader has no analytics and no servers of its own. Settings are stored by your browser. With LM Studio, Ollama or the built-in model, the text you select goes only to that program on your own computer.

## License

[MIT](LICENSE)
