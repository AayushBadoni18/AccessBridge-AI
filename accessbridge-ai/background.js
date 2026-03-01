// ============================================================
// AccessBridge AI — background.js (Service Worker)
// ============================================================

/**
 * QUICK START SETUP:
 * 1. Get an API key from https://openrouter.ai/keys
 * 2. Paste your key in the API_KEY constant below.
 * 3. OR: Use the extension options page (gear icon) to save it.
 */

const OPENROUTER_BASE = "https://openrouter.ai/api/v1/chat/completions";

// ── Hardcoded API key — Replace with your key for code-level configuration ──
const API_KEY = "PASTE_YOUR_OPENROUTER_API_KEY_HERE";

// ── Per-feature model assignments ────────────────────────────
// Use specific models so each feature gets the right capability.
// Vision features MUST use a multimodal model.
// Free-tier models on OpenRouter that are reliable:
const MODELS = {
  text: "openai/gpt-4o-mini",   // fast, free, great for text
  vision: "nvidia/nemotron-nano-12b-v2-vl:free" // free multimodal model
};

// ── Verbosity prompt injections ──────────────────────────────
const VERBOSITY_PROMPTS = {
  0: `Use simple words a 10-year-old would understand. Write short sentences. Use everyday metaphors.
EXAMPLE — Original: "The algorithm recursively traverses a binary tree using depth-first search."
EXAMPLE — Child output: "Imagine a robot exploring a maze. It always goes as deep as it can down one path before trying another. That's what this code does with data."
Now apply this exact style to the content below.`,

  1: `Use clear, modern English. Be concise and direct. One idea per sentence. Remove all unnecessary jargon.
EXAMPLE — Original: "The algorithm recursively traverses a binary tree using depth-first search."
EXAMPLE — Standard output: "The code scans through data in a specific order — always going deeper before moving sideways — to find what it needs."
Now apply this exact style to the content below.`,

  2: `Respond in bullet points only. Lead with the outcome. State business impact in the final bullet. Maximum 5 bullets total. No filler words.
EXAMPLE — Original: "The algorithm recursively traverses a binary tree using depth-first search."
EXAMPLE — Executive output:
• Searches data structures from deepest point first
• Guarantees complete coverage of all data nodes
• Used in pathfinding, parsing, and decision trees
• Business impact: enables fast, reliable search in any tree-structured dataset
Now apply this exact style to the content below.`
};

// ── Load settings from storage ───────────────────────────────
async function getSettings() {
  return new Promise((resolve) => {
    chrome.storage.local.get(
      {
        verbosity: 1,
        textModel: '',
        visionModel: '',
        apiKey: '',
        features: {
          semanticSimplifier: true,
          spatialDescriber: true,
          githubDecoder: true,
          socialSignal: true,
          jargonTooltips: true
        }
      },
      resolve
    );
  });
}

// ── Core OpenRouter text request ─────────────────────────────
async function callText(systemContext, userPrompt, verbosity, modelOverride, apiKeyOverride) {
  const verbosityInstruction = VERBOSITY_PROMPTS[verbosity] ?? VERBOSITY_PROMPTS[1];
  const effectiveKey = apiKeyOverride || API_KEY;

  const body = {
    model: modelOverride || MODELS.text,
    max_tokens: 512,
    messages: [
      { role: "system", content: `${systemContext}\n\nTone & Format Rule: ${verbosityInstruction}` },
      { role: "user", content: userPrompt }
    ]
  };

  const res = await fetchWithTimeout(OPENROUTER_BASE, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${effectiveKey}`,
    },
    body: JSON.stringify(body)
  });

  return parseOpenRouterResponse(await res.json());
}

// ── Core OpenRouter multimodal (vision) request ──────────────
async function callVision(imageBase64, mimeType, prompt, verbosity, modelOverride, apiKeyOverride) {
  const verbosityInstruction = VERBOSITY_PROMPTS[verbosity] ?? VERBOSITY_PROMPTS[1];
  const effectiveKey = apiKeyOverride || API_KEY;
  const effectiveModel = modelOverride || MODELS.vision;

  console.log("[AccessBridge Vision] Using model:", effectiveModel);
  console.log("[AccessBridge Vision] Image size (base64 chars):", imageBase64?.length);

  const body = {
    model: effectiveModel,
    max_tokens: 1024,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: `${prompt}\n\nTone & Format Rule: ${verbosityInstruction}` },
          {
            type: "image_url",
            image_url: {
              url: `data:${mimeType};base64,${imageBase64}`,
              detail: "low"
            }
          }
        ]
      }
    ]
  };

  console.log("[AccessBridge Vision] Sending request to OpenRouter...");

  const res = await fetchWithTimeout(OPENROUTER_BASE, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${effectiveKey}`,
      "HTTP-Referer": "https://accessbridge.ai",
      "X-Title": "AccessBridge AI"
    },
    body: JSON.stringify(body)
  }, 30000);

  const json = await res.json();
  console.log("[AccessBridge Vision] Raw response:", JSON.stringify(json).slice(0, 300));
  return parseOpenRouterResponse(json);
}

// ── Fetch with 30s timeout for vision (images take longer) ──
async function fetchWithTimeout(url, options, timeoutMs = 30000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody?.error?.message || `HTTP ${res.status}`);
    }
    return res;
  } finally {
    clearTimeout(timer);
  }
}

// ── Parse OpenRouter response safely ─────────────────────────
function parseOpenRouterResponse(data) {
  if (data?.error) {
    return { ok: false, error: data.error.message || "OpenRouter returned an error." };
  }
  const text = data?.choices?.[0]?.message?.content;
  if (!text) return { ok: false, error: "No response received. Please try again." };
  return { ok: true, text: text.trim() };
}

// ── Test connection ──────────────────────────────────────────
async function testConnection() {
  try {
    return await callText("You are a test assistant.", "Reply with exactly: Connection successful.", 1);
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

// ══════════════════════════════════════════════════════════════
// Context Menu Setup
// ══════════════════════════════════════════════════════════════
chrome.runtime.onInstalled.addListener(() => {
  // Warn if API key is not configured in code
  if (API_KEY === "PASTE_YOUR_OPENROUTER_API_KEY_HERE" || !API_KEY) {
    console.warn("[AccessBridge AI] WARNING: API_KEY is not configured in background.js. " +
      "Please paste your OpenRouter key in background.js or set it in the extension settings page.");
  }

  chrome.contextMenus.create({
    id: "semanticSimplifier",
    title: "🧠 Simplify This Text",
    contexts: ["selection"]
  });
  chrome.contextMenus.create({
    id: "spatialDescriber",
    title: "👁️ Describe This Image",
    contexts: ["image"]
  });
  chrome.contextMenus.create({
    id: "socialSignal",
    title: "💬 Decode Social Signal",
    contexts: ["selection"]
  });
});

// ── Context menu click handler ───────────────────────────────
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const settings = await getSettings();
  const { verbosity, features } = settings;
  const apiKey = settings.apiKey;

  if (info.menuItemId === "semanticSimplifier" && features.semanticSimplifier) {
    try {
      const result = await callText(
        "You are an expert at making complex text accessible and easy to understand. Rewrite the provided text.",
        info.selectionText,
        verbosity,
        settings.textModel,
        apiKey
      );
      chrome.tabs.sendMessage(tab.id, { type: "SHOW_RESULT", feature: "simplifier", result });
    } catch (e) {
      chrome.tabs.sendMessage(tab.id, { type: "SHOW_RESULT", feature: "simplifier", result: { ok: false, error: e.message } });
    }
  }

  if (info.menuItemId === "spatialDescriber" && features.spatialDescriber) {
    chrome.tabs.sendMessage(tab.id, { type: "FETCH_IMAGE", src: info.srcUrl });
  }

  if (info.menuItemId === "socialSignal" && features.socialSignal) {
    try {
      const result = await callText(
        `You are a professional communication analyst. Your job is to analyze the LINGUISTIC MARKERS in a message — not to speculate about the sender's personality, history, or intentions beyond what the text itself contains.

Rules you must follow:
1. Base your analysis ONLY on observable language features: word choice, sentence structure, punctuation, hedging language, formality level, and tone markers.
2. If the tone is ambiguous or neutral, you MUST state "This message appears neutral" — do NOT invent subtext.
3. Never speculate on the sender's emotional state, personal life, or motivations beyond what the text directly implies.
4. Label your confidence: "High confidence" / "Moderate confidence" / "Low confidence — message is ambiguous."

Output format:
- **Surface tone:** (what it literally says)
- **Linguistic signals:** (specific words/phrases that carry tone)
- **Most likely intent:** (grounded in the signals above)
- **Confidence:** (High / Moderate / Low — ambiguous)`,
        info.selectionText,
        verbosity,
        settings.textModel,
        apiKey
      );
      chrome.tabs.sendMessage(tab.id, { type: "SHOW_RESULT", feature: "social", result });
    } catch (e) {
      chrome.tabs.sendMessage(tab.id, { type: "SHOW_RESULT", feature: "social", result: { ok: false, error: e.message } });
    }
  }
});

// ── Message handler from content script / popup ──────────────
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message, sender).then(sendResponse).catch((e) =>
    sendResponse({ ok: false, error: e.message })
  );
  return true;
});

async function handleMessage(message, sender) {
  const settings = await getSettings();

  switch (message.type) {
    case "TEST_CONNECTION":
      return testConnection();

    case "SAVE_SETTINGS":
      // Only save verbosity and features — never API key or model from UI
      const safe = {};
      if (message.payload.verbosity !== undefined) safe.verbosity = message.payload.verbosity;
      if (message.payload.features !== undefined) safe.features = message.payload.features;
      await chrome.storage.local.set(safe);
      return { ok: true };

    case "GET_SETTINGS":
      return settings;

    case "VISION_REQUEST": {
      let { imageBase64, mimeType, prompt, imageSrc } = message;

      // If content script couldn't fetch the image (cross-origin), do it here
      // in the service worker which has broader network access
      if (!imageBase64 && imageSrc) {
        console.log("[AccessBridge Vision] Fetching image in background worker:", imageSrc);
        try {
          const resp = await fetch(imageSrc);
          if (!resp.ok) throw new Error(`Image fetch failed: HTTP ${resp.status}`);
          const blob = await resp.blob();
          mimeType = blob.type || "image/jpeg";
          const arrayBuffer = await blob.arrayBuffer();
          const uint8 = new Uint8Array(arrayBuffer);
          // Convert to base64 in chunks to avoid call stack overflow on large images
          let binary = "";
          const chunkSize = 8192;
          for (let i = 0; i < uint8.length; i += chunkSize) {
            binary += String.fromCharCode(...uint8.subarray(i, i + chunkSize));
          }
          imageBase64 = btoa(binary);
          console.log("[AccessBridge Vision] Background fetch success, size:", imageBase64.length);
        } catch (e) {
          return { ok: false, error: `Could not load image: ${e.message}` };
        }
      }

      if (!imageBase64) return { ok: false, error: "No image data received." };
      return callVision(imageBase64, mimeType || "image/jpeg", prompt, settings.verbosity, settings.visionModel, settings.apiKey);
    }

    case "TEXT_REQUEST": {
      const { systemContext, userPrompt } = message;
      return callText(systemContext, userPrompt, settings.verbosity, settings.textModel, settings.apiKey);
    }

    case "JARGON_REQUEST": {
      const { terms } = message;
      const prompt = `For each of the following technical terms, write exactly ONE plain-English definition sentence (max 15 words). Return ONLY a JSON object where keys are the exact terms and values are the definitions. No markdown, no backticks, just raw JSON. Terms: ${JSON.stringify(terms)}`;
      const result = await callText(
        "You are a dictionary that explains technical jargon in plain English. Always return raw JSON only.",
        prompt,
        1,
        settings.textModel,
        settings.apiKey
      );
      if (!result.ok) return result;
      try {
        const cleaned = result.text.replace(/```json|```/g, "").trim();
        const definitions = JSON.parse(cleaned);
        return { ok: true, definitions };
      } catch {
        return { ok: false, error: "Failed to parse jargon definitions." };
      }
    }

    case "GITHUB_DECODE": {
      const { readmeText } = message;
      return callText(
        "You are a technical product analyst explaining open-source projects to non-technical stakeholders.",
        `Analyze this GitHub README and answer:\n1. What problem does this solve?\n2. Who is it for?\n3. What are the 3 most important features?\n\nREADME:\n${readmeText.substring(0, 8000)}`,
        settings.verbosity,
        settings.textModel,
        settings.apiKey
      );
    }

    default:
      return { ok: false, error: `Unknown message type: ${message.type}` };
  }
}
