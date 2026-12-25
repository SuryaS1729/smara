import { Platform } from "react-native";
import { createMMKV, type MMKV } from "react-native-mmkv";
import type { StateStorage } from "zustand/middleware";

let mmkvInstance: MMKV | null = null;
const memoryFallback = new Map<string, string>();

function getMmkv(): MMKV | null {
  if (Platform.OS === "web") return null;
  if (mmkvInstance) return mmkvInstance;
  try {
    mmkvInstance = createMMKV({ id: "smara-app" });
    return mmkvInstance;
  } catch {
    return null;
  }
}

export const mmkvStateStorage: StateStorage = {
  getItem: (name) => {
    const mmkv = getMmkv();
    if (mmkv) {
      return mmkv.getString(name) ?? null;
    }
    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      return localStorage.getItem(name);
    }
    return memoryFallback.get(name) ?? null;
  },
  setItem: (name, value) => {
    const mmkv = getMmkv();
    if (mmkv) {
      mmkv.set(name, value);
      return;
    }
    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      localStorage.setItem(name, value);
      return;
    }
    memoryFallback.set(name, value);
  },
  removeItem: (name) => {
    const mmkv = getMmkv();
    if (mmkv) {
      mmkv.remove(name);
      return;
    }
    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      localStorage.removeItem(name);
      return;
    }
    memoryFallback.delete(name);
  },
};
