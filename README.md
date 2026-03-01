<div align="center">

<img src="./accessbridge-ai/icons/icon128.png" width="80" alt="AccessBridge AI Logo" />

# AccessBridge AI

**A Chrome extension that makes any webpage understandable — simplify text, decode tone, describe images, and demystify jargon, all powered by AI.**

[![Manifest V3](https://img.shields.io/badge/Manifest-V3-blue?style=flat-square)](https://developer.chrome.com/docs/extensions/mv3/)
[![OpenRouter](https://img.shields.io/badge/Powered%20by-OpenRouter-8B5CF6?style=flat-square)](https://openrouter.ai)
[![License: MIT](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)
[![Free to Use](https://img.shields.io/badge/API-Free%20Tier-brightgreen?style=flat-square)]()

</div>

---

## Why I Built This

I've always found it frustrating that the web is full of content that's technically accessible but practically incomprehensible — dense academic writing, cryptic GitHub projects, passive-aggressive emails, and walls of jargon that assume you already know everything.

I built AccessBridge AI to bridge that gap. Not as a novelty, but as a tool I actually use every day. Whether I'm trying to understand a complex research paper, decode whether a colleague's message is frustrated or just terse, or quickly grasp what some open-source project actually does — this extension handles it without breaking my flow.

The core idea: **AI assistance should be contextual, invisible until needed, and zero-friction.** No copy-pasting into ChatGPT. No tab switching. Just right-click, hover, or glance — and understand.

---

## Features

### 🧠 Semantic Simplifier
Select any text on any webpage, right-click, and get an instant AI rewrite at your chosen reading level — Child, Standard, or Executive.

<img src="./images/simplify text.png" width="900" alt="Semantic Simplifier in action on Poetry Foundation" />

---

### 💬 Social Signal Decoder
Select any message — an email, a Slack message, a tweet — and decode its real linguistic tone, intent, and subtext. Grounded only in what the text actually says, with a confidence rating.

<img src="./images/social signal decoder.png" width="900" alt="Social Signal Decoder analyzing an email" />

---

### 📖 GitHub README Decoder
A **Quick Decode** button is injected directly into GitHub README headers. One click gives you a plain-English breakdown: what problem it solves, who it's for, and the three most important features.

<img src="./images/readme decoder.png" width="900" alt="GitHub README Decoder on a Forex extension repo" />

---

### 👁️ Spatial Scene Describer
Right-click any image on the web and get a rich, spatial description — positions, colors, actions, emotions, and context. Built with accessibility in mind, powered by a multimodal vision model.

<img src="./images/scene analyzer tool.png" width="900" alt="Scene Describer analyzing cat images on Google" />

---

### 💡 Jargon Tooltips
Technical terms on any page are automatically underlined. Hover over them to see a plain-English definition — no clicks, no API calls for common terms, instant for everything else.

<img src="./images/jargon tooltip.png" width="900" alt="Jargon tooltip showing definition on a webpage" />

---

## The Popup & Settings

Everything is controlled from a clean, minimal popup. Adjust verbosity, toggle features, and save — all without leaving the page.

<div align="center">
<img src="./images/popup image.png" width="320" alt="AccessBridge AI popup interface" />
</div>

Advanced settings — custom API keys, model overrides, and connection testing — live in a dedicated full-page settings panel.

<div align="center">
<img src="./images/popup settings.png" width="420" alt="AccessBridge AI full settings page" />
</div>

---

## Verbosity Levels

Every AI response adapts to your selected reading level:

| Level | Who it's for | Style |
|-------|-------------|-------|
| 🧒 **Child** | Anyone who wants maximum simplicity | Short sentences, everyday analogies, zero jargon |
| 🧑 **Standard** | Default — clear modern English | Concise, direct, one idea per sentence |
| 💼 **Executive** | Fast readers, decision-makers | Bullet points only, outcome-first, max 5 bullets |

---

## Models Used

| Feature | Model |
|---------|-------|
| Simplifier, Social Signal, GitHub Decoder, Jargon | `openai/gpt-4o-mini` |
| Scene Describer (Vision) | `nvidia/nemotron-nano-12b-v2-vl:free` |

All models run via [OpenRouter](https://openrouter.ai). A built-in API key is included — no setup required for casual use.

---

## Installation

### Option A — Load Unpacked (Developer Mode)

> Recommended for personal use or development. No Chrome Web Store required.

**1. Clone the repository**
```bash
git clone https://github.com/yourusername/accessbridge-ai.git
cd accessbridge-ai
```

**2. Open Chrome Extensions**

Navigate to `chrome://extensions` in your browser.

**3. Enable Developer Mode**

Toggle the **Developer mode** switch in the top-right corner of the extensions page.

**4. Load the extension**

Click **Load unpacked** and select the root folder of the cloned repository (the folder containing `manifest.json`).

**5. Pin it**

Click the puzzle piece icon in Chrome's toolbar → find **AccessBridge AI** → click the pin icon.

**6. Done!**

The extension is live. Open any webpage and right-click selected text or an image to get started.

---

### Option B — Manual ZIP Install

1. Download the latest release ZIP from the [Releases](https://github.com/yourusername/accessbridge-ai/releases) page
2. Unzip to a permanent folder (don't delete it after installing)
3. Follow steps 2–6 from Option A above

---

## Project Structure

```
accessbridge-ai/
├── manifest.json          # Extension manifest (MV3)
├── background.js          # Service worker — all API calls happen here
├── content.js             # Injected on every page — UI panels, jargon scanning
├── popup.html / popup.js  # Toolbar popup — verbosity + feature toggles
├── options.html / options.js  # Full settings page — API key, model overrides
├── styles.css             # Host-level reset (Shadow DOM handles the rest)
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

---

## Using Your Own API Key

The extension ships with a built-in OpenRouter API key for convenience. For heavy use, it's recommended to bring your own. You have two ways to do this:

### Option 1: Via Developer Mode (Permanent)
If you've cloned the repository, you can set your key directly in the source code:
1. Open [`accessbridge-ai/background.js`](file:///d:/access%20bridge%20ai/accessbridge-ai/background.js)
2. Find the constant `API_KEY` at the top of the file
3. Paste your key: `const API_KEY = "your-key-here";`
4. Reload the extension in `chrome://extensions`

### Option 2: Via Extension Settings (UI)
1. Get a free key at [openrouter.ai/keys](https://openrouter.ai/keys)
2. Click **⚙ Settings** in the extension popup
3. Scroll to **API Key**, paste your key, and click **Save Changes**

Your key is stored locally in `chrome.storage.local` and is never sent anywhere except directly to OpenRouter.

---

## Customizing AI Models

You can override the default models with any OpenRouter-compatible model:

1. Open **Settings** → scroll to **Models in Use**
2. Enter a model string in the override fields:
   - **Text model**: e.g. `anthropic/claude-haiku`, `meta-llama/llama-3.1-8b-instruct:free`
   - **Vision model**: e.g. `openai/gpt-4o`, `google/gemini-flash-1.5` *(must support image input)*
3. Leave blank to use the defaults

---

## How It Works

```
User action (right-click / hover / button click)
        │
        ▼
content.js  ──── chrome.runtime.sendMessage ────▶  background.js (Service Worker)
                                                           │
                                                           ▼
                                                   OpenRouter API
                                                   (text or vision)
                                                           │
                                                           ▼
                                                   chrome.tabs.sendMessage
                                                           │
        ◀──────────────────────────────────────────────────
        │
        ▼
Shadow DOM panel renders result
(isolated from page styles)
```

All AI calls are made from the **background service worker** — this means:
- Cross-origin images can be fetched freely (no CORS restrictions)
- The API key is never exposed to page content
- Requests survive popup closes

---

## Permissions Explained

| Permission | Why it's needed |
|-----------|----------------|
| `contextMenus` | Adds "Simplify", "Describe Image", "Decode Signal" to the right-click menu |
| `storage` | Saves verbosity settings, feature toggles, and jargon cache locally |
| `activeTab` | Sends AI results back to the current tab |
| `scripting` | Injects content.js on demand when needed |
| `https://openrouter.ai/*` | Makes API calls to OpenRouter |
| `https://github.com/*` | Injects the Quick Decode button on GitHub pages |

---

## Development

### Making changes

1. Edit any source file
2. Go to `chrome://extensions`
3. Click the **⟳ refresh** icon on the AccessBridge AI card
4. Reload the page you're testing on

### Debugging

- **Content script logs**: Right-click page → Inspect → Console
- **Background worker logs**: `chrome://extensions` → AccessBridge AI → click **"service worker"** link
- **Vision pipeline**: Look for `[AccessBridge Vision]` prefixed logs in the service worker console

---
## License

MIT © 2025 — free to use, fork, and build on.

---

<div align="center">
**Developed by Aayush Badoni**
Built with curiosity, caffeine, and a belief that the web should be readable by everyone.

</div>
