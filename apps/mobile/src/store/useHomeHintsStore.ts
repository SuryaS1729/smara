import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { mmkvStateStorage } from "../lib/storage";

export function makeStoryHintKey(paragraphId: string, createdAt: number): string {
  return `${paragraphId}:${createdAt}`;
}

interface HomeHintsState {
  seenStoryKey: string | null;
  markStorySeen: (storyKey: string) => void;
}

export const useHomeHintsStore = create<HomeHintsState>()(
  persist(
    (set) => ({
      seenStoryKey: null,
      markStorySeen: (storyKey) => set({ seenStoryKey: storyKey }),
    }),
    {
      name: "smara-home-hints",
      storage: createJSONStorage(() => mmkvStateStorage),
    },
  ),
);
