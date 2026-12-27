import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { mmkvStateStorage } from "../lib/storage";

export type ReaderFontSize = "sm" | "md" | "lg";
export type ReaderFontFamily = "sans" | "serif";
export type NarrationRate = 0.85 | 1.0 | 1.15;

interface AppearanceState {
  blackAndWhite: boolean;
  setBlackAndWhite: (enabled: boolean) => void;
  toggleBlackAndWhite: () => void;
  readerFontSize: ReaderFontSize;
  setReaderFontSize: (size: ReaderFontSize) => void;
  readerFontFamily: ReaderFontFamily;
  setReaderFontFamily: (family: ReaderFontFamily) => void;
  stealthHighlights: boolean;
  setStealthHighlights: (enabled: boolean) => void;
  toggleStealthHighlights: () => void;
  narrationRate: NarrationRate;
  setNarrationRate: (rate: NarrationRate) => void;
}

export const useAppearanceStore = create<AppearanceState>()(
  persist(
    (set) => ({
      blackAndWhite: true,
      setBlackAndWhite: (enabled) => set({ blackAndWhite: enabled }),
      toggleBlackAndWhite: () =>
        set((state) => ({ blackAndWhite: !state.blackAndWhite })),
      readerFontSize: "md",
      setReaderFontSize: (readerFontSize) => set({ readerFontSize }),
      readerFontFamily: "sans",
      setReaderFontFamily: (readerFontFamily) => set({ readerFontFamily }),
      stealthHighlights: false,
      setStealthHighlights: (stealthHighlights) => set({ stealthHighlights }),
      toggleStealthHighlights: () =>
        set((state) => ({ stealthHighlights: !state.stealthHighlights })),
      narrationRate: 1.0,
      setNarrationRate: (narrationRate) => set({ narrationRate }),
    }),
    {
      name: "smara-appearance",
      storage: createJSONStorage(() => mmkvStateStorage),
    },
  ),
);
