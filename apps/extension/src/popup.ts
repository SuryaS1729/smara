import {
  cleanSelectedText,
  DEFAULT_API_URL,
  DEFAULT_WEB_APP_URL,
  getExtensionSettings,
  saveExtensionSettings,
  type ExtensionSettings,
} from "./shared.js";

interface MeResponse {
  user: {
    id: string;
    email: string;
    name: string;
  };
}

interface WordSummary {
  id: string;
  lemma: string;
  partOfSpeech: string;
  definition: string;
}

const settingsToggle = document.getElementById("settings-toggle") as HTMLButtonElement;
const settingsPanel = document.getElementById("settings-panel") as HTMLElement;
const apiUrlInput = document.getElementById("api-url-input") as HTMLInputElement;
const webUrlInput = document.getElementById("web-url-input") as HTMLInputElement;
const saveSettingsBtn = document.getElementById("save-settings-btn") as HTMLButtonElement;
const resetSettingsBtn = document.getElementById("reset-settings-btn") as HTMLButtonElement;

const openAppBtn = document.getElementById("open-app-btn") as HTMLButtonElement;
const signInBtn = document.getElementById("sign-in-btn") as HTMLButtonElement;
const openVaultBtn = document.getElementById("open-vault-btn") as HTMLButtonElement;

const loadingView = document.getElementById("loading-view") as HTMLElement;
const signedOutView = document.getElementById("signed-out-view") as HTMLElement;
const signedInView = document.getElementById("signed-in-view") as HTMLElement;
const userLabel = document.getElementById("user-label") as HTMLElement;

const quickAddForm = document.getElementById("quick-add-form") as HTMLFormElement;
const wordInput = document.getElementById("word-input") as HTMLInputElement;
const contextInput = document.getElementById("context-input") as HTMLInputElement;
const quickAddSubmit = document.getElementById("quick-add-submit") as HTMLButtonElement;
const formStatus = document.getElementById("form-status") as HTMLElement;

const recentSection = document.getElementById("recent-section") as HTMLElement;
const recentList = document.getElementById("recent-list") as HTMLUListElement;

let currentSettings: ExtensionSettings = {
  apiUrl: DEFAULT_API_URL,
  webAppUrl: DEFAULT_WEB_APP_URL,
};

function showFormStatus(message: string, tone: "ok" | "err"): void {
  formStatus.textContent = message;
  formStatus.className = `status-msg ${tone}`;
}

function clearFormStatus(): void {
  formStatus.textContent = "";
  formStatus.className = "status-msg hidden";
}

function renderRecentWords(words: WordSummary[]): void {
  recentList.innerHTML = "";
  if (words.length === 0) {
    recentSection.classList.add("hidden");
    return;
  }

  recentSection.classList.remove("hidden");
  for (const w of words.slice(0, 5)) {
    const li = document.createElement("li");
    li.className = "recent-item";

    const top = document.createElement("div");
    const lemmaSpan = document.createElement("span");
    lemmaSpan.className = "recent-word";
    lemmaSpan.textContent = w.lemma;

    const posSpan = document.createElement("span");
    posSpan.className = "recent-pos";
    posSpan.textContent = w.partOfSpeech;

    top.append(lemmaSpan, posSpan);

    const def = document.createElement("div");
    def.className = "recent-def";
    def.textContent = w.definition;

    li.append(top, def);
    recentList.append(li);
  }
}

async function loadRecentWords(): Promise<void> {
  try {
    const res = await fetch(`${currentSettings.apiUrl}/api/words`, {
      credentials: "include",
    });
    if (!res.ok) return;
    const data = (await res.json()) as { words?: WordSummary[] };
    renderRecentWords(data.words ?? []);
  } catch {
    // Ignore transient errors
  }
}

async function bootstrap(): Promise<void> {
  loadingView.classList.remove("hidden");
  signedOutView.classList.add("hidden");
  signedInView.classList.add("hidden");

  currentSettings = await getExtensionSettings();
  apiUrlInput.value = currentSettings.apiUrl;
  webUrlInput.value = currentSettings.webAppUrl;

  try {
    const res = await fetch(`${currentSettings.apiUrl}/api/me`, {
      credentials: "include",
    });

    if (!res.ok) {
      loadingView.classList.add("hidden");
      signedOutView.classList.remove("hidden");
      return;
    }

    const data = (await res.json()) as MeResponse;
    userLabel.textContent = data.user.email || data.user.name;

    loadingView.classList.add("hidden");
    signedInView.classList.remove("hidden");
    void loadRecentWords();
  } catch {
    loadingView.classList.add("hidden");
    signedOutView.classList.remove("hidden");
  }
}

settingsToggle.addEventListener("click", () => {
  settingsPanel.classList.toggle("hidden");
});

saveSettingsBtn.addEventListener("click", async () => {
  currentSettings = await saveExtensionSettings({
    apiUrl: apiUrlInput.value,
    webAppUrl: webUrlInput.value,
  });
  settingsPanel.classList.add("hidden");
  void bootstrap();
});

resetSettingsBtn.addEventListener("click", async () => {
  currentSettings = await saveExtensionSettings({
    apiUrl: DEFAULT_API_URL,
    webAppUrl: DEFAULT_WEB_APP_URL,
  });
  apiUrlInput.value = currentSettings.apiUrl;
  webUrlInput.value = currentSettings.webAppUrl;
  settingsPanel.classList.add("hidden");
  void bootstrap();
});

openAppBtn.addEventListener("click", () => {
  void chrome.tabs.create({ url: currentSettings.webAppUrl });
});

signInBtn.addEventListener("click", () => {
  void chrome.tabs.create({ url: currentSettings.webAppUrl });
});

openVaultBtn.addEventListener("click", () => {
  void chrome.tabs.create({ url: `${currentSettings.webAppUrl}/vault` });
});

quickAddForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearFormStatus();

  const lemma = cleanSelectedText(wordInput.value);
  const sourceContext = contextInput.value.trim();

  if (!lemma) {
    showFormStatus("Enter a word or short phrase.", "err");
    return;
  }

  quickAddSubmit.disabled = true;
  quickAddSubmit.textContent = "saving...";

  try {
    const res = await fetch(`${currentSettings.apiUrl}/api/words`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lemma,
        ...(sourceContext ? { sourceContext } : {}),
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      word?: WordSummary;
    };

    if (res.status === 401) {
      void bootstrap();
      return;
    }

    if (!res.ok) {
      showFormStatus(data.error || `Could not save (${res.status})`, "err");
      return;
    }

    wordInput.value = "";
    contextInput.value = "";
    showFormStatus(`Saved “${data.word?.lemma ?? lemma}” to your vault`, "ok");
    void loadRecentWords();
  } catch {
    showFormStatus("Cannot reach Smara API.", "err");
  } finally {
    quickAddSubmit.disabled = false;
    quickAddSubmit.textContent = "save to vault";
  }
});

void bootstrap();
