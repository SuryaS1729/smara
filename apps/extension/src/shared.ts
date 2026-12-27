export const DEFAULT_API_URL = "http://localhost:8787";
export const DEFAULT_WEB_APP_URL = "http://localhost:5173";

export interface ExtensionSettings {
  apiUrl: string;
  webAppUrl: string;
}

export async function getExtensionSettings(): Promise<ExtensionSettings> {
  const stored: Record<string, unknown> = await chrome.storage.sync
    .get(["apiUrl", "webAppUrl"])
    .catch((): Record<string, unknown> => ({}));
  const rawApi =
    typeof stored.apiUrl === "string" && stored.apiUrl.trim()
      ? stored.apiUrl.trim()
      : DEFAULT_API_URL;
  const rawWeb =
    typeof stored.webAppUrl === "string" && stored.webAppUrl.trim()
      ? stored.webAppUrl.trim()
      : DEFAULT_WEB_APP_URL;

  return {
    apiUrl: rawApi.replace(/\/+$/, ""),
    webAppUrl: rawWeb.replace(/\/+$/, ""),
  };
}

export async function saveExtensionSettings(settings: Partial<ExtensionSettings>): Promise<ExtensionSettings> {
  const current = await getExtensionSettings();
  const next: ExtensionSettings = {
    apiUrl: (settings.apiUrl?.trim() || current.apiUrl).replace(/\/+$/, ""),
    webAppUrl: (settings.webAppUrl?.trim() || current.webAppUrl).replace(/\/+$/, ""),
  };
  await chrome.storage.sync.set(next);
  return next;
}

export function cleanSelectedText(raw: string): string {
  return raw
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^["'“”‘’([{\s]+|["'“”‘’.,!?;:)\]}\s]+$/g, "")
    .trim();
}

export type ToastStatus = "saving" | "saved" | "duplicate" | "auth" | "error";

export interface ToastMessagePayload {
  type: "smara:toast";
  status: ToastStatus;
  word?: string;
  title: string;
  subtitle?: string;
  actionLabel?: string;
  actionUrl?: string;
}

export interface SelectionContextRequest {
  type: "smara:get-selection-context";
}

export interface SelectionContextResponse {
  selection: string;
  sentenceContext: string;
}

export interface OpenUrlRequest {
  type: "smara:open-url";
  url: string;
}

export type ExtensionMessage =
  | ToastMessagePayload
  | SelectionContextRequest
  | OpenUrlRequest;
