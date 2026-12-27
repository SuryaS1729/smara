import { create } from "zustand";

export interface ToastItem {
  id: string;
  message: string;
  tone?: "default" | "success" | "danger";
}

export interface ConfirmState {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
}

interface UiFeedbackState {
  toasts: ToastItem[];
  showToast: (message: string, tone?: ToastItem["tone"]) => void;
  dismissToast: (id: string) => void;
  confirmDialog: ConfirmState | null;
  openConfirm: (config: ConfirmState) => void;
  closeConfirm: () => void;
}

export const useUiFeedbackStore = create<UiFeedbackState>((set) => ({
  toasts: [],
  showToast: (message, tone = "default") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((state) => ({
      toasts: [...state.toasts.slice(-2), { id, message, tone }],
    }));
    window.setTimeout(() => {
      set((state) => ({
        toasts: state.toasts.filter((t) => t.id !== id),
      }));
    }, 3400);
  },
  dismissToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),
  confirmDialog: null,
  openConfirm: (confirmDialog) => set({ confirmDialog }),
  closeConfirm: () => set({ confirmDialog: null }),
}));
