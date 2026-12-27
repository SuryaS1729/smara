import {
  cleanSelectedText,
  getExtensionSettings,
  type OpenUrlRequest,
  type SelectionContextResponse,
  type ToastMessagePayload,
} from "./shared.js";

const MENU_ID = "save-to-smara";

function ensureContextMenu(): void {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: "Save to Smara",
      contexts: ["selection"],
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  ensureContextMenu();
});

chrome.runtime.onStartup.addListener(() => {
  ensureContextMenu();
});

async function sendToastToTab(tabId: number | undefined, payload: ToastMessagePayload): Promise<void> {
  if (tabId === undefined) return;
  try {
    await chrome.tabs.sendMessage(tabId, payload);
  } catch {
    // Content script may not be available on restricted pages (chrome://, PDFs, Web Store).
    // Fall back to extension icon badge feedback.
  }
}

function flashBadge(text: string, color: string): void {
  void chrome.action.setBadgeBackgroundColor({ color });
  void chrome.action.setBadgeText({ text });
  setTimeout(() => {
    void chrome.action.setBadgeText({ text: "" });
  }, 2600);
}

async function getSelectionContextFromTab(
  tabId: number | undefined,
): Promise<SelectionContextResponse | null> {
  if (tabId === undefined) return null;
  try {
    const response = (await chrome.tabs.sendMessage(tabId, {
      type: "smara:get-selection-context",
    })) as SelectionContextResponse | undefined;
    if (response && typeof response.selection === "string") {
      return response;
    }
  } catch {
    // Try a one-shot script read if the tab was open before the extension was installed
    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId },
        func: () => {
          const sel = window.getSelection();
          const text = sel ? sel.toString().trim() : "";
          const block = sel?.anchorNode?.parentElement?.textContent ?? "";
          return {
            selection: text,
            sentenceContext: block.replace(/\s+/g, " ").trim().slice(0, 280),
          };
        },
      });
      const res = results[0]?.result;
      if (res && typeof res.selection === "string") {
        return res;
      }
    } catch {
      // Restricted page
    }
  }
  return null;
}

async function handleSaveWord(
  rawSelection: string,
  tab?: chrome.tabs.Tab,
): Promise<void> {
  const tabId = tab?.id;
  const settings = await getExtensionSettings();

  const tabContext = await getSelectionContextFromTab(tabId);
  const candidateRaw = rawSelection || tabContext?.selection || "";
  const lemma = cleanSelectedText(candidateRaw);

  if (!lemma) {
    await sendToastToTab(tabId, {
      type: "smara:toast",
      status: "error",
      title: "Nothing selected",
      subtitle: "Highlight a word or short phrase, then right-click and choose Save to Smara.",
    });
    return;
  }

  if (lemma.length > 80) {
    await sendToastToTab(tabId, {
      type: "smara:toast",
      status: "error",
      title: "Selection is too long",
      subtitle: "Highlight a single word or short phrase (up to 80 characters).",
    });
    return;
  }

  let sourceContext = tabContext?.sentenceContext?.trim() || "";
  if (!sourceContext && tab?.title) {
    sourceContext = tab.title.trim().slice(0, 280);
  }
  if (sourceContext.length > 280) {
    sourceContext = sourceContext.slice(0, 280);
  }

  await sendToastToTab(tabId, {
    type: "smara:toast",
    status: "saving",
    word: lemma,
    title: `Saving “${lemma}”...`,
    subtitle: "Adding to your Smara vault",
  });

  try {
    const res = await fetch(`${settings.apiUrl}/api/words`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        lemma,
        ...(sourceContext ? { sourceContext } : {}),
      }),
    });

    if (res.status === 401) {
      flashBadge("!", "#555555");
      await sendToastToTab(tabId, {
        type: "smara:toast",
        status: "auth",
        word: lemma,
        title: "Sign in to Smara first",
        subtitle: "Open the Smara web app and sign in, then try saving again.",
        actionLabel: "Sign in",
        actionUrl: settings.webAppUrl,
      });
      return;
    }

    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      word?: {
        lemma: string;
        definition?: string;
        partOfSpeech?: string;
      };
    };

    if (res.status === 409) {
      flashBadge("•", "#444444");
      await sendToastToTab(tabId, {
        type: "smara:toast",
        status: "duplicate",
        word: lemma,
        title: `“${lemma}” is already saved`,
        subtitle: "It's already waiting in your Smara vault.",
        actionLabel: "Open vault",
        actionUrl: `${settings.webAppUrl}/vault`,
      });
      return;
    }

    if (!res.ok) {
      flashBadge("×", "#b83b3b");
      await sendToastToTab(tabId, {
        type: "smara:toast",
        status: "error",
        word: lemma,
        title: "Could not save to Smara",
        subtitle: data.error || `Server returned ${res.status}`,
      });
      return;
    }

    const savedLemma = data.word?.lemma ?? lemma;
    const rawDef = data.word?.definition;
    const subtitle =
      rawDef && rawDef !== "Enriching definition..."
        ? rawDef
        : "Saved to your vault · enriching definition in background";

    flashBadge("✓", "#222222");
    await sendToastToTab(tabId, {
      type: "smara:toast",
      status: "saved",
      word: savedLemma,
      title: `Saved “${savedLemma}”`,
      subtitle,
      actionLabel: "Open vault",
      actionUrl: `${settings.webAppUrl}/vault`,
    });
  } catch {
    flashBadge("×", "#b83b3b");
    await sendToastToTab(tabId, {
      type: "smara:toast",
      status: "error",
      word: lemma,
      title: "Cannot reach Smara API",
      subtitle: `Check that Smara API is running at ${settings.apiUrl}`,
    });
  }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID) return;
  void handleSaveWord(info.selectionText ?? "", tab);
});

chrome.commands.onCommand.addListener((command) => {
  if (command !== "save-selection") return;
  void chrome.tabs.query({ active: true, currentWindow: true }).then(([activeTab]) => {
    if (activeTab) {
      void handleSaveWord("", activeTab);
    }
  });
});

chrome.runtime.onMessage.addListener((message: OpenUrlRequest, _sender, sendResponse) => {
  if (message?.type === "smara:open-url" && typeof message.url === "string") {
    void chrome.tabs.create({ url: message.url });
    sendResponse({ ok: true });
  }
});
