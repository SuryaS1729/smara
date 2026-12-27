import type {
  ExtensionMessage,
  SelectionContextResponse,
  ToastMessagePayload,
} from "./shared.js";

const HOST_ID = "smara-extension-toast-host";
let dismissTimer: number | null = null;
let isHovering = false;

function extractSurroundingSentence(): SelectionContextResponse {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) {
    return { selection: "", sentenceContext: "" };
  }

  const selection = sel.toString().replace(/\s+/g, " ").trim();
  if (!selection) {
    return { selection: "", sentenceContext: "" };
  }

  let container: Node | null = sel.anchorNode;
  while (container && container.nodeType === Node.TEXT_NODE) {
    container = container.parentElement;
  }

  // Walk up to a reasonable block container so we get the full sentence
  let el = container as HTMLElement | null;
  const blockTags = new Set(["P", "LI", "BLOCKQUOTE", "DIV", "TD", "ARTICLE", "SECTION", "H1", "H2", "H3", "H4"]);
  while (el && !blockTags.has(el.tagName) && el.parentElement) {
    el = el.parentElement;
  }

  const fullText = (el?.textContent ?? "").replace(/\s+/g, " ").trim();
  if (!fullText) {
    return { selection, sentenceContext: "" };
  }

  const lowerFull = fullText.toLowerCase();
  const lowerSel = selection.toLowerCase();
  const matchIdx = lowerFull.indexOf(lowerSel);

  if (matchIdx === -1) {
    return { selection, sentenceContext: fullText.slice(0, 280) };
  }

  // Find sentence boundaries around matchIdx
  let start = 0;
  for (let i = matchIdx - 1; i >= 0; i--) {
    const ch = fullText[i];
    if (ch === "." || ch === "!" || ch === "?" || ch === "\n") {
      start = i + 1;
      break;
    }
  }

  let end = fullText.length;
  for (let i = matchIdx + selection.length; i < fullText.length; i++) {
    const ch = fullText[i];
    if (ch === "." || ch === "!" || ch === "?") {
      end = i + 1;
      break;
    }
  }

  let sentence = fullText.slice(start, end).trim();
  if (sentence.length > 280) {
    const halfWindow = 120;
    const clipStart = Math.max(0, matchIdx - halfWindow);
    const clipEnd = Math.min(fullText.length, matchIdx + selection.length + halfWindow);
    sentence = fullText.slice(clipStart, clipEnd).trim();
  }

  return { selection, sentenceContext: sentence.slice(0, 280) };
}

function getOrCreateHost(): { host: HTMLElement; shadow: ShadowRoot } {
  let host = document.getElementById(HOST_ID);
  if (host && host.shadowRoot) {
    return { host, shadow: host.shadowRoot };
  }

  host = document.createElement("div");
  host.id = HOST_ID;
  host.style.position = "fixed";
  host.style.right = "20px";
  host.style.bottom = "20px";
  host.style.zIndex = "2147483647";
  host.style.pointerEvents = "none";

  const shadow = host.attachShadow({ mode: "open" });
  document.documentElement.appendChild(host);
  return { host, shadow };
}

function removeToast(): void {
  if (dismissTimer !== null) {
    window.clearTimeout(dismissTimer);
    dismissTimer = null;
  }
  const existing = document.getElementById(HOST_ID);
  if (existing) {
    existing.remove();
  }
}

function scheduleDismiss(ms: number): void {
  if (dismissTimer !== null) {
    window.clearTimeout(dismissTimer);
  }
  dismissTimer = window.setTimeout(() => {
    if (!isHovering) {
      removeToast();
    }
  }, ms);
}

function renderToast(payload: ToastMessagePayload): void {
  const { shadow } = getOrCreateHost();
  isHovering = false;

  const badgeSymbol =
    payload.status === "saved"
      ? "✓"
      : payload.status === "saving"
        ? "…"
        : payload.status === "duplicate"
          ? "•"
          : "!";

  const badgeBg =
    payload.status === "error"
      ? "#fcecec"
      : payload.status === "saved"
        ? "#222222"
        : "#f2f2f2";

  const badgeColor =
    payload.status === "error"
      ? "#b83b3b"
      : payload.status === "saved"
        ? "#ffffff"
        : "#333333";

  shadow.innerHTML = "";

  const style = document.createElement("style");
  style.textContent = `
    @keyframes smaraSlideIn {
      from { opacity: 0; transform: translateY(10px) scale(0.98); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    .card {
      pointer-events: auto;
      width: 320px;
      max-width: calc(100vw - 32px);
      background: #ffffff;
      color: #111111;
      border-radius: 18px;
      border: 1px solid rgba(0, 0, 0, 0.08);
      box-shadow: 0 14px 38px rgba(0, 0, 0, 0.14), 0 2px 8px rgba(0, 0, 0, 0.06);
      padding: 14px 16px;
      font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
      display: flex;
      align-items: flex-start;
      gap: 12px;
      animation: smaraSlideIn 180ms cubic-bezier(0.22, 1, 0.36, 1) both;
      box-sizing: border-box;
    }
    .badge {
      width: 26px;
      height: 26px;
      border-radius: 999px;
      background: ${badgeBg};
      color: ${badgeColor};
      font-size: 13px;
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      margin-top: 1px;
    }
    .body {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .brand {
      font-size: 10.5px;
      font-weight: 600;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #888888;
    }
    .close {
      background: none;
      border: none;
      color: #999999;
      cursor: pointer;
      padding: 2px 4px;
      font-size: 14px;
      line-height: 1;
      border-radius: 6px;
    }
    .close:hover {
      background: #f4f4f4;
      color: #222222;
    }
    .title {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 16px;
      line-height: 1.3;
      color: #111111;
      word-break: break-word;
    }
    .subtitle {
      font-size: 12.5px;
      line-height: 1.45;
      color: #5f5f5f;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .action {
      align-self: flex-start;
      margin-top: 6px;
      background: #333333;
      color: #ffffff;
      border: none;
      border-radius: 999px;
      padding: 6px 12px;
      font-size: 11.5px;
      font-weight: 500;
      cursor: pointer;
    }
    .action:hover {
      opacity: 0.88;
    }
  `;

  const card = document.createElement("div");
  card.className = "card";
  card.setAttribute("role", "status");
  card.addEventListener("mouseenter", () => {
    isHovering = true;
  });
  card.addEventListener("mouseleave", () => {
    isHovering = false;
    if (payload.status !== "saving") {
      scheduleDismiss(2200);
    }
  });

  const badge = document.createElement("div");
  badge.className = "badge";
  badge.textContent = badgeSymbol;

  const body = document.createElement("div");
  body.className = "body";

  const top = document.createElement("div");
  top.className = "top";

  const brand = document.createElement("span");
  brand.className = "brand";
  brand.textContent = "smara";

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "close";
  closeBtn.setAttribute("aria-label", "Dismiss");
  closeBtn.textContent = "×";
  closeBtn.addEventListener("click", removeToast);

  top.append(brand, closeBtn);

  const title = document.createElement("div");
  title.className = "title";
  title.textContent = payload.title;

  body.append(top, title);

  if (payload.subtitle) {
    const subtitle = document.createElement("div");
    subtitle.className = "subtitle";
    subtitle.textContent = payload.subtitle;
    body.append(subtitle);
  }

  if (payload.actionLabel && payload.actionUrl) {
    const actionBtn = document.createElement("button");
    actionBtn.type = "button";
    actionBtn.className = "action";
    actionBtn.textContent = payload.actionLabel;
    const url = payload.actionUrl;
    actionBtn.addEventListener("click", () => {
      void chrome.runtime.sendMessage({ type: "smara:open-url", url });
      removeToast();
    });
    body.append(actionBtn);
  }

  card.append(badge, body);
  shadow.append(style, card);

  if (payload.status !== "saving") {
    scheduleDismiss(payload.status === "auth" ? 6500 : 4500);
  }
}

chrome.runtime.onMessage.addListener(
  (message: ExtensionMessage, _sender, sendResponse) => {
    if (message?.type === "smara:get-selection-context") {
      sendResponse(extractSurroundingSentence());
      return true;
    }

    if (message?.type === "smara:toast") {
      renderToast(message);
      sendResponse({ ok: true });
      return true;
    }

    return false;
  },
);
