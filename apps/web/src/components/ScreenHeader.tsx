import { ArrowLeft } from "lucide-react";
import React from "react";

export function ScreenHeader({
  onBack,
  backLabel = "Back",
  center,
  right,
}: {
  onBack: () => void;
  backLabel?: string;
  center?: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <header
      className="smara-container"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        paddingTop: 18,
        paddingBottom: 10,
        gap: 12,
      }}
    >
      <button
        type="button"
        onClick={onBack}
        aria-label={backLabel}
        className="smara-icon-btn"
        style={{ color: "var(--text-muted)", marginLeft: -8 }}
      >
        <ArrowLeft size={20} strokeWidth={1.75} />
      </button>

      {center ? <div style={{ flex: 1, textAlign: "center" }}>{center}</div> : null}

      <div>{right ?? <div style={{ width: 36 }} />}</div>
    </header>
  );
}
