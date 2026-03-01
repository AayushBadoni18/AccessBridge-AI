// ============================================================
// AccessBridge AI — content.js
// DOM Observer, Shadow DOM UI Injection, Feature Logic
// ============================================================

(function () {
  "use strict";

  // Prevent double-injection
  if (window.__accessbridge_loaded) return;
  window.__accessbridge_loaded = true;

  // ── State ──────────────────────────────────────────────────
  let settings = { verbosity: 1, features: {}, apiKey: "" };
  let activePanel = null;
  let jargonTooltipEl = null;
  let jargonMap = {};

  // ── Init ───────────────────────────────────────────────────
  async function init() {
    settings = await sendMessage({ type: "GET_SETTINGS" });
    if (!settings?.features) return;
    injectGlobalStyles();
    setupGithubFeature();
    setupJargonTooltips();

    // FIX #2: Re-run jargon scan on SPA navigations (React/Vue/Next.js apps)
    // Debounce so rapid DOM mutations don't trigger multiple scans
    let spaTimer = null;
    const spaObserver = new MutationObserver(() => {
      clearTimeout(spaTimer);
      spaTimer = setTimeout(() => {
        // Only re-scan if no spans exist yet (don't double-highlight)
        if (!document.querySelector(".ab-jargon") && settings.features?.jargonTooltips) {
          runJargonScan();
        }
      }, 2000);
    });
    spaObserver.observe(document.body, { childList: true, subtree: false });
  }

  init();

  // ══════════════════════════════════════════════════════════
  // SHADOW DOM PANEL FACTORY
  // ══════════════════════════════════════════════════════════
  function createPanel(featureName, title, emoji) {
    // Remove existing panel
    if (activePanel) activePanel.remove();

    const host = document.createElement("div");
    host.id = "ab-panel-host";
    host.style.cssText = `
      position: fixed; top: 24px; right: 24px;
      z-index: 2147483647; width: 720px; max-width: calc(100vw - 48px);
    `;

    const shadow = host.attachShadow({ mode: "closed" });

    // Styles inside Shadow DOM
    const style = document.createElement("style");
    style.textContent = getPanelStyles();
    shadow.appendChild(style);

    // Panel structure
    const panel = document.createElement("div");
    panel.className = "ab-panel";
    panel.innerHTML = `
      <div class="ab-header">
        <span class="ab-emoji">${emoji}</span>
        <span class="ab-title">${title}</span>
        <button class="ab-close" aria-label="Close">✕</button>
      </div>
      <div class="ab-body">
        <div class="ab-content" hidden></div>
        <div class="ab-error" hidden></div>
      </div>
      <div class="ab-footer">
        <span class="ab-badge">AccessBridge AI · ${['Child', 'Standard', 'Executive'][settings.verbosity ?? 1]} mode</span>
      </div>
    `;

    shadow.appendChild(panel);
    document.body.appendChild(host);
    activePanel = host;

    // Close button
    shadow.querySelector(".ab-close").addEventListener("click", () => host.remove());

    // Animate in
    requestAnimationFrame(() => panel.classList.add("ab-panel--visible"));

    return {
      host,
      shadow,
      showResult(text) {
        const content = shadow.querySelector(".ab-content");
        content.hidden = false;
        content.innerHTML = formatMarkdown(text);
        requestAnimationFrame(() => content.classList.add("ab-content--visible"));
      },
      showError(msg) {
        const err = shadow.querySelector(".ab-error");
        err.hidden = false;
        err.textContent = `⚠️ ${msg}`;
      }
    };
  }

  // ── Tooltip Factory ────────────────────────────────────────
  function createTooltip(text) {
    if (jargonTooltipEl) jargonTooltipEl.remove();

    const host = document.createElement("div");
    host.id = "ab-tooltip-host";
    const shadow = host.attachShadow({ mode: "closed" });

    const style = document.createElement("style");
    style.textContent = getTooltipStyles();
    shadow.appendChild(style);

    const tip = document.createElement("div");
    tip.className = "ab-tooltip";
    tip.innerHTML = `<span class="ab-tip-badge">💡 Plain English</span><p>${text}</p>`;
    shadow.appendChild(tip);

    document.body.appendChild(host);
    jargonTooltipEl = host;

    requestAnimationFrame(() => tip.classList.add("ab-tooltip--visible"));
    return host;
  }

  // ══════════════════════════════════════════════════════════
  // MESSAGE LISTENER (from background.js)
  // ══════════════════════════════════════════════════════════
  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === "SHOW_RESULT") {
      const featureConfig = {
        simplifier: { title: "Semantic Simplifier", emoji: "🧠" },
        social: { title: "Social Signal Decoder", emoji: "💬" },
        github: { title: "README Decoder", emoji: "📖" }
      };
      const cfg = featureConfig[message.feature] || { title: "Result", emoji: "✨" };
      const panel = createPanel(message.feature, cfg.title, cfg.emoji);

      if (message.result?.ok) {
        panel.showResult(message.result.text);
      } else {
        panel.showError(message.result?.error || "An unknown error occurred.");
      }
    }

    if (message.type === "FETCH_IMAGE") {
      handleImageDescribe(message.src);
    }
  });

  // ── Expose showError globally ──────────────────────────────
  window.__accessbridge = {
    showError(msg) {
      const panel = createPanel("error", "AccessBridge AI", "⚡");
      panel.showError(msg);
    }
  };

  // ══════════════════════════════════════════════════════════
  // FEATURE: Spatial Scene Describer (Vision)
  // ══════════════════════════════════════════════════════════
  async function handleImageDescribe(src) {
    if (!settings.features?.spatialDescriber) return;
    const panel = createPanel("spatial", "Spatial Scene Describer", "👁️");

    console.log("[AccessBridge Vision] Image src:", src);

    try {
      // Try canvas downsample first (works for same-origin or CORS-enabled images)
      let imageData = null;
      try {
        imageData = await Promise.race([
          downsampleImageToBase64(src, 768),
          new Promise((_, reject) => setTimeout(() => reject(new Error("canvas timeout")), 5000))
        ]);
        console.log("[AccessBridge Vision] Canvas downsample succeeded");
      } catch (canvasErr) {
        console.log("[AccessBridge Vision] Canvas failed, falling back to background fetch:", canvasErr.message);
      }

      let result;
      if (imageData?.base64) {
        // Fast path: we have base64 from canvas
        result = await sendMessage({
          type: "VISION_REQUEST",
          imageBase64: imageData.base64,
          mimeType: imageData.mimeType,
          prompt:
            "Describe this image in rich spatial detail for a visually impaired person. " +
            "Reference positions (top-left, center, right, foreground, background). " +
            "Describe colors, actions, emotions, and context. Be thorough and paint a vivid mental picture."
        });
      } else {
        // Fallback: pass the URL to the background service worker to fetch
        result = await sendMessage({
          type: "VISION_REQUEST",
          imageSrc: src,
          mimeType: "image/jpeg",
          prompt:
            "Describe this image in rich spatial detail for a visually impaired person. " +
            "Reference positions (top-left, center, right, foreground, background). " +
            "Describe colors, actions, emotions, and context. Be thorough and paint a vivid mental picture."
        });
      }

      console.log("[AccessBridge Vision] Result:", result);

      if (result.ok) {
        panel.showResult(result.text);
      } else {
        panel.showError(result.error || "Vision API returned no result.");
      }
    } catch (e) {
      panel.showError(`Image processing failed: ${e.message}`);
    }
  }

  /**
   * Loads an image URL, downsamples it to maxDim × maxDim using a canvas,
   * and returns { base64, mimeType }. This prevents massive 4K payloads
   * from spiking memory and TPM usage against the Gemini API.
   */
  function downsampleImageToBase64(src, maxDim = 768) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";

      img.onload = () => {
        let { naturalWidth: w, naturalHeight: h } = img;

        // Only scale down — never scale up
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }

        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;

        const ctx = canvas.getContext("2d");
        // Use imageSmoothingQuality for a cleaner downsample
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, 0, 0, w, h);

        // Always output JPEG for size efficiency (unless it was a PNG with transparency)
        const mimeType = "image/jpeg";
        const dataUrl = canvas.toDataURL(mimeType, 0.88);
        const base64 = dataUrl.split(",")[1];

        resolve({ base64, mimeType });
      };

      img.onerror = () => {
        // Fallback: fetch as blob and base64-encode without downsampling
        // (handles cross-origin images that block canvas taint)
        fetch(src)
          .then(r => r.blob())
          .then(blob => blobToBase64(blob))
          .then(dataUrl => resolve({
            base64: dataUrl.split(",")[1],
            mimeType: "image/jpeg"
          }))
          .catch(reject);
      };

      img.src = src;
    });
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  // ══════════════════════════════════════════════════════════
  // FEATURE: GitHub README Decoder
  // ══════════════════════════════════════════════════════════
  function setupGithubFeature() {
    if (!settings.features?.githubDecoder) return;
    if (!location.hostname.includes("github.com")) return;

    // Observe for README to load (GitHub is dynamic)
    const observer = new MutationObserver(() => injectGithubButton());
    observer.observe(document.body, { childList: true, subtree: true });
    injectGithubButton(); // try immediately too
  }

  function injectGithubButton() {
    if (document.getElementById("ab-github-btn")) return;

    // Find README header area using modern (2025) and legacy selectors
    const readmeHeader =
      document.querySelector('nav[aria-label="Repository files"] ul') || // Modern React tab list
      document.querySelector('button[aria-label="Outline"]')?.parentElement || // Next to Outline button
      document.querySelector('[data-target="readme-toc.trigger"]') ||
      document.querySelector(".Box-header") ||
      document.querySelector("#readme .Box-header") ||
      document.querySelector('details[data-target="readme-toc.details"] summary');

    if (!readmeHeader) return;

    const btn = document.createElement("button");
    btn.id = "ab-github-btn";
    btn.innerHTML = `<span>📖</span> Quick Decode`;

    // Modern styling for the new UI or legacy fallback
    const isModern = readmeHeader.tagName === 'UL';
    if (isModern) {
      btn.style.cssText = `
        margin-left: 12px;
        padding: 4px 10px;
        background: rgba(255,255,255,0.05);
        color: var(--fgColor-default, #adbac7);
        border: 1px solid var(--borderColor-default, rgba(205,217,229,0.1));
        border-radius: 6px;
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        transition: all 0.2s ease;
      `;
      // Add as a list item if it's the tab nav
      const li = document.createElement('li');
      li.style.display = 'flex';
      li.style.alignItems = 'center';
      li.appendChild(btn);
      readmeHeader.appendChild(li);
    } else {
      btn.style.cssText = `
        margin-left: 8px;
        padding: 4px 12px;
        background: linear-gradient(135deg, rgba(99,102,241,0.9), rgba(168,85,247,0.9));
        color: white;
        border: none;
        border-radius: 6px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        letter-spacing: 0.02em;
        backdrop-filter: blur(8px);
        box-shadow: 0 2px 8px rgba(99,102,241,0.4);
        transition: all 0.2s ease;
      `;
      readmeHeader.appendChild(btn);
    }

    btn.addEventListener("mouseenter", () => {
      btn.style.transform = "translateY(-1px)";
      btn.style.boxShadow = "0 4px 12px rgba(99,102,241,0.5)";
    });
    btn.addEventListener("mouseleave", () => {
      btn.style.transform = "";
      btn.style.boxShadow = "0 2px 8px rgba(99,102,241,0.4)";
    });
    btn.addEventListener("click", decodeGithubReadme);
    readmeHeader.appendChild(btn);
  }

  async function decodeGithubReadme() {
    const panel = createPanel("github", "README Decoder", "📖");

    try {
      // Extract raw README text from DOM
      const readmeBody = document.querySelector("#readme article") ||
        document.querySelector(".markdown-body");
      if (!readmeBody) {
        panel.showError("Could not find README content on this page.");
        return;
      }

      const readmeText = readmeBody.innerText;
      const result = await sendMessage({
        type: "GITHUB_DECODE",
        readmeText
      });

      if (result.ok) panel.showResult(result.text);
      else panel.showError(result.error);
    } catch (e) {
      panel.showError(`Failed to decode README: ${e.message}`);
    }
  }

  // ══════════════════════════════════════════════════════════
  // FEATURE: Jargon Tooltips
  // ══════════════════════════════════════════════════════════

  // Built-in dictionary for the most common terms — zero API calls needed.
  const BUILTIN_JARGON = {
    "API": "A set of rules that lets two software programs talk to each other.",
    "cache": "A temporary storage area that holds frequently-used data for faster access.",
    "encryption": "The process of scrambling data so only authorized people can read it.",
    "bandwidth": "The maximum amount of data that can be transferred over a network at once.",
    "latency": "The delay between sending a request and receiving a response.",
    "REST": "A standard way for web services to communicate using simple HTTP requests.",
    "OAuth": "A secure login system that lets you use one account (like Google) to sign into other apps.",
    "recursion": "When a function calls itself to solve a smaller version of the same problem.",
    "indexing": "Creating a shortcut map in a database to find data faster.",
    "webhook": "An automatic notification sent from one app to another when something happens.",
    "mutex": "A lock that ensures only one process can access a shared resource at a time.",
    "idempotent": "An operation that produces the same result whether you run it once or many times.",
    "immutable": "Data that cannot be changed after it is created.",
    "serialization": "Converting data structures into a format that can be stored or transmitted.",
    "throughput": "The amount of work a system can complete in a given period of time.",
    "containerization": "Packaging software with everything it needs to run, so it works anywhere.",
    "microservices": "Breaking an application into small, independent services that each do one thing.",
    "deprecation": "Marking a feature as outdated, signaling it will be removed in a future version.",
    "elasticity": "A system's ability to automatically scale up or down based on demand.",
    "polymorphism": "When different data types or objects can be treated as the same type.",
    "paradigm": "A fundamental style or approach to programming or problem-solving.",
    "ETL": "Extract, Transform, Load — the process of moving data between systems.",
    "Kubernetes": "A system that automatically manages and scales containerized applications.",
    "blockchain": "A distributed, tamper-resistant ledger that records transactions across many computers.",
    "amortization": "Spreading the cost of an asset or loan over time through regular payments.",
    "arbitrage": "Profiting from price differences for the same asset in different markets.",
    "fiduciary": "A person legally required to act in someone else's best financial interest.",
    "leverage": "Using borrowed money or resources to amplify potential returns.",
    "liquidity": "How quickly and easily an asset can be converted into cash.",
    "depreciation": "The gradual reduction in the value of an asset over time.",
    "sharding": "Splitting a database into smaller pieces so it can handle more data faster.",
    "eventual consistency": "A guarantee that all copies of data will eventually match, even if briefly out of sync.",
    "CAP theorem": "States that a distributed system can only guarantee two of: consistency, availability, partition tolerance.",
    "monorepo": "A single repository that stores all code for multiple projects or services.",
    "canary deployment": "Rolling out a change to a small subset of users first to catch issues early.",
    "blue-green deployment": "Running two identical environments and switching traffic between them for zero-downtime releases.",
    "technical debt": "The future cost of shortcuts or quick fixes made during development."
  };

  // FIX: All terms now live in BUILTIN_JARGON (no split list), normalized to lowercase keys at scan time.
  const JARGON_TERMS = Object.keys(BUILTIN_JARGON);

  async function setupJargonTooltips() {
    // FIX #1: Guard + debug log so silent failures are visible in the console
    console.log("[AccessBridge] Jargon tooltips enabled:", settings.features?.jargonTooltips);
    if (!settings.features?.jargonTooltips) return;

    // FIX #2: Delay scan on dynamic pages so the DOM has time to populate
    await new Promise(resolve => setTimeout(resolve, 1500));

    runJargonScan();
  }

  function runJargonScan() {
    const bodyText = document.body.innerText;

    // FIX #3: Use word-boundary-safe regex for multi-word terms
    const foundTerms = JARGON_TERMS.filter(term => {
      const pattern = term.includes(" ")
        ? escapeRegex(term)
        : `\\b${escapeRegex(term)}\\b`;
      return new RegExp(pattern, "i").test(bodyText);
    }).slice(0, 20);

    console.log("[AccessBridge] Jargon terms found:", foundTerms);
    if (foundTerms.length === 0) return;

    // FIX #4: Normalize ALL keys to lowercase immediately so lookups never mismatch
    foundTerms.forEach(term => {
      jargonMap[term.toLowerCase()] = BUILTIN_JARGON[term];
    });

    console.log("[AccessBridge] jargonMap built:", Object.keys(jargonMap));
    highlightJargonTerms();
  }

  function highlightJargonTerms() {
    const terms = Object.keys(jargonMap);
    if (terms.length === 0) return;

    // FIX #3 continued: multi-word terms use no \b since \b fails across spaces
    // Sort longest first so "CAP theorem" matches before "CAP"
    const sortedTerms = [...terms].sort((a, b) => b.length - a.length);
    const parts = sortedTerms.map(t =>
      t.includes(" ") ? escapeRegex(t) : `\\b${escapeRegex(t)}\\b`
    );
    const regex = new RegExp(`(${parts.join("|")})`, "gi");

    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode(node) {
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          const tag = parent.tagName;
          if (["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT"].includes(tag))
            return NodeFilter.FILTER_REJECT;
          if (parent.classList.contains("ab-jargon"))
            return NodeFilter.FILTER_REJECT;
          if (parent.closest("#ab-panel-host, #ab-tooltip-host, #ab-github-btn"))
            return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    const nodesToProcess = [];
    let node;
    while ((node = walker.nextNode())) nodesToProcess.push(node);

    let highlighted = 0;
    nodesToProcess.forEach(textNode => {
      if (!regex.test(textNode.textContent)) return;
      regex.lastIndex = 0;

      const frag = document.createDocumentFragment();
      let lastIndex = 0;
      let match;

      while ((match = regex.exec(textNode.textContent)) !== null) {
        if (match.index > lastIndex) {
          frag.appendChild(document.createTextNode(textNode.textContent.slice(lastIndex, match.index)));
        }
        const span = document.createElement("span");
        span.className = "ab-jargon";
        // FIX #4: store normalized lowercase key
        span.setAttribute("data-term", match[0].toLowerCase());
        span.style.cssText = `
          background: linear-gradient(135deg, rgba(99,102,241,0.15), rgba(168,85,247,0.15));
          border-bottom: 1.5px dotted rgba(99,102,241,0.7);
          border-radius: 2px;
          cursor: help;
          padding: 0 1px;
          transition: background 0.2s;
          font-family: inherit;
          font-size: inherit;
        `;
        span.addEventListener("mouseenter", handleJargonHover);
        // FIX #5: Add a small delay before hiding to prevent mouseleave race condition
        span.addEventListener("mouseleave", () => {
          setTimeout(hideJargonTooltip, 120);
        });
        frag.appendChild(span);
        lastIndex = regex.lastIndex;
        highlighted++;
      }

      if (lastIndex < textNode.textContent.length) {
        frag.appendChild(document.createTextNode(textNode.textContent.slice(lastIndex)));
      }

      textNode.parentNode.replaceChild(frag, textNode);
    });

    console.log("[AccessBridge] Jargon spans injected:", highlighted);
  }

  function handleJargonHover(e) {
    // FIX #4: key is already lowercase, look up directly
    const term = e.target.getAttribute("data-term");
    const definition = jargonMap[term] || "No definition available.";

    // Remove any existing tooltip first
    hideJargonTooltip();

    const tip = createTooltip(definition);
    const rect = e.target.getBoundingClientRect();

    // FIX #6: Use position:fixed with viewport-clamped coords (avoids body transform issues)
    const tipLeft = Math.min(
      Math.max(rect.left, 8),
      window.innerWidth - 330
    );
    const tipTop = rect.bottom + 8;

    tip.style.cssText = `
      position: fixed;
      top: ${tipTop}px;
      left: ${tipLeft}px;
      z-index: 2147483647;
    `;
  }

  function hideJargonTooltip() {
    if (jargonTooltipEl) {
      jargonTooltipEl.remove();
      jargonTooltipEl = null;
    }
  }

  // ══════════════════════════════════════════════════════════
  // UTILITIES
  // ══════════════════════════════════════════════════════════
  function sendMessage(payload) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage(payload, (response) => {
        if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
        else resolve(response);
      });
    });
  }

  function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function formatMarkdown(text) {
    // Basic markdown → HTML
    return text
      .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.*?)\*/g, "<em>$1</em>")
      .replace(/^### (.*)/gm, "<h4>$1</h4>")
      .replace(/^## (.*)/gm, "<h3>$1</h3>")
      .replace(/^# (.*)/gm, "<h2>$1</h2>")
      .replace(/^[\-•] (.*)/gm, "<li>$1</li>")
      .replace(/(<li>.*<\/li>)/gs, "<ul>$1</ul>")
      .replace(/\n\n/g, "</p><p>")
      .replace(/^(?!<[hul])(.+)/gm, "<p>$1</p>");
  }

  function injectGlobalStyles() {
    if (document.getElementById("ab-global-styles")) return;
    const style = document.createElement("style");
    style.id = "ab-global-styles";
    // Minimal global styles only — rest is in Shadow DOM
    style.textContent = ``;
    document.head.appendChild(style);
  }

  // ── Panel CSS (inside Shadow DOM) ─────────────────────────
  // ── Panel CSS (inside Shadow DOM) ─────────────────────────
  // Key fix: background needs a real semi-transparent dark fill.
  // "background: transparent" + backdrop-filter = invisible in Chrome extensions
  // because there's nothing for the compositor to blur against.
  // Match reference: dark rounded card with subtle blur, like the image shown.
  function getPanelStyles() {
    return `
      @import url('https://fonts.googleapis.com/css2?family=Lexend:wght@100..900&display=swap');

      *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
      :host { font-family: 'Lexend', system-ui, sans-serif; }

      .ab-panel {
        background: rgba(28, 28, 32, 0.41);
        backdrop-filter: blur(40px) saturate(180%);
        -webkit-backdrop-filter: blur(40px) saturate(180%);
        border: 1px solid rgba(255,255,255,0.1);
        border-top-color: rgba(255,255,255,0.18);
        border-radius: 22px;
        box-shadow:
          0 0 0 0.5px rgba(0,0,0,0.4),
          0 20px 60px rgba(0,0,0,0.35),
          0 4px 16px rgba(0,0,0,0.2);
        overflow: hidden;
        opacity: 0;
        transform: translateY(-8px) scale(0.97);
        transition: opacity 0.22s cubic-bezier(0.4,0,0.2,1),
                    transform 0.22s cubic-bezier(0.4,0,0.2,1);
        max-height: 70vh;
        display: flex;
        flex-direction: column;
      }

      .ab-panel--visible {
        opacity: 1;
        transform: translateY(0) scale(1);
      }

      .ab-header {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 18px 22px 16px;
        background: rgba(255,255,255,0.04);
        border-bottom: 1px solid rgba(255,255,255,0.07);
      }

      .ab-emoji { font-size: 20px; flex-shrink: 0; }

      .ab-title {
        flex: 1;
        font-size: 14px;
        font-weight: 300;
        color: rgba(255,255,255,0.75);
        letter-spacing: 0.06em;
        text-transform: uppercase;
      }

      .ab-close {
        width: 32px; height: 32px;
        background: rgba(255,255,255,0.08);
        border: 1px solid rgba(255,255,255,0.12);
        border-radius: 50%;
        color: rgba(255,255,255,0.55);
        font-size: 13px;
        cursor: pointer;
        display: flex; align-items: center; justify-content: center;
        transition: background 0.15s, color 0.15s;
        flex-shrink: 0;
        line-height: 1;
      }
      .ab-close:hover {
        background: rgba(255,255,255,0.14);
        color: rgba(255,255,255,0.9);
      }

      .ab-body {
        flex: 1;
        overflow-y: auto;
        padding: 22px 26px;
        scrollbar-width: thin;
        scrollbar-color: rgba(255,255,255,0.1) transparent;
      }

      @keyframes ab-spin { to { transform: rotate(360deg); } }

      .ab-content {
        color: rgba(255,255,255,0.85);
        font-size: 16px;
        line-height: 1.8;
        font-weight: 200;
        opacity: 0;
        transform: translateY(5px);
        transition: opacity 0.22s ease, transform 0.22s ease;
      }
      .ab-content--visible { opacity: 1; transform: none; }

      .ab-content h2, .ab-content h3, .ab-content h4 {
        color: rgba(255,255,255,0.92);
        margin: 16px 0 6px;
        font-size: 13px;
        font-weight: 400;
        letter-spacing: 0.06em;
        text-transform: uppercase;
      }
      .ab-content p { margin: 0 0 10px; }
      .ab-content ul { padding-left: 0; margin: 6px 0; list-style: none; }
      .ab-content li {
        margin: 7px 0;
        padding-left: 18px;
        position: relative;
        color: rgba(255,255,255,0.8);
      }
      .ab-content li::before {
        content: '–';
        position: absolute; left: 0;
        color: rgba(255,255,255,0.25);
      }
      .ab-content strong { color: rgba(255,255,255,0.95); font-weight: 400; }
      .ab-content em { color: rgba(180,175,255,0.85); font-style: normal; }

      .ab-error {
        color: rgba(255,130,120,0.9);
        font-size: 15px;
        line-height: 1.6;
        border-left: 2px solid rgba(255,100,90,0.4);
        padding: 8px 0 8px 14px;
        font-weight: 200;
      }

      .ab-footer {
        padding: 10px 22px 13px;
        border-top: 1px solid rgba(255,255,255,0.05);
        background: rgba(0,0,0,0.10);
      }

      .ab-badge {
        font-size: 10px;
        color: rgba(255,255,255,0.2);
        letter-spacing: 0.07em;
        text-transform: uppercase;
        font-weight: 200;
      }
    `;
  }

  // ── Tooltip CSS (inside Shadow DOM) ───────────────────────
  function getTooltipStyles() {
    return `
      @import url('https://fonts.googleapis.com/css2?family=Lexend:wght@100..900&display=swap');

      .ab-tooltip {
        font-family: 'Lexend', system-ui, sans-serif;
        background: rgba(28, 28, 32, 0.44);
        backdrop-filter: blur(32px) saturate(160%);
        -webkit-backdrop-filter: blur(32px) saturate(160%);
        border: 1px solid rgba(255,255,255,0.1);
        border-top-color: rgba(255,255,255,0.18);
        border-radius: 13px;
        padding: 12px 16px;
        max-width: 320px;
        box-shadow:
          0 0 0 0.5px rgba(0,0,0,0.25),
          0 10px 28px rgba(0,0,0,0.25);
        opacity: 0;
        transform: translateY(4px);
        transition: opacity 0.18s ease, transform 0.18s ease;
      }

      .ab-tooltip--visible { opacity: 1; transform: none; }

      .ab-tip-badge {
        display: block;
        font-size: 9px;
        font-weight: 300;
        color: rgba(255,255,255,0.3);
        letter-spacing: 0.08em;
        text-transform: uppercase;
        margin-bottom: 6px;
      }

      .ab-tooltip p {
        margin: 0;
        font-size: 13px;
        line-height: 1.6;
        color: rgba(255,255,255,0.8);
        font-weight: 200;
      }
    `;
  }
})();
