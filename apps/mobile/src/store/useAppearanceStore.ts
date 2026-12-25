import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { mmkvStateStorage } from "../lib/storage";

interface AppearanceState {
  blackAndWhite: boolean;
  setBlackAndWhite: (enabled: boolean) => void;
  toggleBlackAndWhite: () => void;
}

export const useAppearanceStore = create<AppearanceState>()(
  persist(
    (set) => ({
      blackAndWhite: true,
      setBlackAndWhite: (enabled) => set({ blackAndWhite: enabled }),
      toggleBlackAndWhite: () =>
        set((state) => ({ blackAndWhite: !state.blackAndWhite })),
    }),
    {
      name: "smara-appearance",
      storage: createJSONStorage(() => mmkvStateStorage),
    },
  ),
);
