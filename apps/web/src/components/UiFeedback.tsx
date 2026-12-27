import { X } from "lucide-react";
import React from "react";
import { useUiFeedbackStore } from "../store/useToastStore";
import { ModalSheet } from "./ModalSheet";

export function UiFeedback() {
  const toasts = useUiFeedbackStore((s) => s.toasts);
  const dismissToast = useUiFeedbackStore((s) => s.dismissToast);
  const confirmDialog = useUiFeedbackStore((s) => s.confirmDialog);
  const closeConfirm = useUiFeedbackStore((s) => s.closeConfirm);

  return (
    <>
      {/* Editorial Toast Stack */}
      {toasts.length > 0 ? (
        <div
          aria-live="polite"
          style={{
            position: "fixed",
            top: 20,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 80,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 8,
            pointerEvents: "none",
            width: "calc(100% - 32px)",
            maxWidth: 420,
          }}
        >
          {toasts.map((toast) => {
            const bg =
              toast.tone === "danger"
                ? "var(--danger-soft)"
                : toast.tone === "success"
                  ? "var(--dock-bg)"
                  : "var(--surface)";
            const color =
              toast.tone === "danger"
                ? "var(--danger)"
                : toast.tone === "success"
                  ? "#ffffff"
                  : "var(--text)";

            return (
              <div
                key={toast.id}
                className="smara-fade-up"
                style={{
                  pointerEvents: "auto",
                  background: bg,
                  color,
                  borderRadius: 999,
                  padding: "10px 16px",
                  fontSize: 13.5,
                  fontWeight: 500,
                  boxShadow: "var(--shadow-modal)",
                  border: "1px solid rgba(0, 0, 0, 0.06)",
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                }}
              >
                <span>{toast.message}</span>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    opacity: 0.65,
                    color,
                  }}
                >
                  <X size={13} />
                </button>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Editorial Confirm Dialog */}
      <ModalSheet
        visible={confirmDialog !== null}
        onClose={closeConfirm}
        ariaLabel={confirmDialog?.title ?? "Confirm action"}
      >
        {confirmDialog ? (
          <>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <h2
                style={{
                  margin: 0,
                  fontFamily: "var(--font-serif)",
                  fontSize: 24,
                  fontWeight: 400,
                  letterSpacing: "-0.02em",
                  color: "var(--text)",
                }}
              >
                {confirmDialog.title}
              </h2>
              <p
                style={{
                  margin: 0,
                  fontSize: 14.5,
                  lineHeight: 1.55,
                  color: "var(--text-muted)",
                }}
              >
                {confirmDialog.message}
              </p>
            </div>

            <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
              <button
                type="button"
                onClick={closeConfirm}
                className="smara-btn-secondary"
                style={{ flex: 1 }}
              >
                {confirmDialog.cancelLabel ?? "cancel"}
              </button>
              <button
                type="button"
                onClick={() => {
                  const fn = confirmDialog.onConfirm;
                  closeConfirm();
                  fn();
                }}
                className="smara-btn-primary"
                style={{
                  flex: 1,
                  background: confirmDialog.destructive ? "var(--danger)" : "var(--dock-bg)",
                }}
              >
                {confirmDialog.confirmLabel ?? "confirm"}
              </button>
            </div>
          </>
        ) : null}
      </ModalSheet>
    </>
  );
}
