import { X } from "lucide-react";
import React from "react";
import {
  type NarrationRate,
  type ReaderFontFamily,
  type ReaderFontSize,
  useAppearanceStore,
} from "../store/useAppearanceStore";
import { ModalSheet } from "./ModalSheet";

const FONT_SIZES: Array<{ value: ReaderFontSize; label: string; sampleSize: number }> = [
  { value: "sm", label: "S", sampleSize: 13 },
  { value: "md", label: "M", sampleSize: 15 },
  { value: "lg", label: "L", sampleSize: 17 },
];

const FONT_FAMILIES: Array<{ value: ReaderFontFamily; label: string }> = [
  { value: "sans", label: "sans" },
  { value: "serif", label: "serif" },
];

const NARRATION_RATES: Array<{ value: NarrationRate; label: string }> = [
  { value: 0.85, label: "0.85×" },
  { value: 1.0, label: "1.0×" },
  { value: 1.15, label: "1.15×" },
];

export function ReaderSettingsModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const readerFontSize = useAppearanceStore((s) => s.readerFontSize);
  const setReaderFontSize = useAppearanceStore((s) => s.setReaderFontSize);
  const readerFontFamily = useAppearanceStore((s) => s.readerFontFamily);
  const setReaderFontFamily = useAppearanceStore((s) => s.setReaderFontFamily);
  const stealthHighlights = useAppearanceStore((s) => s.stealthHighlights);
  const setStealthHighlights = useAppearanceStore((s) => s.setStealthHighlights);
  const narrationRate = useAppearanceStore((s) => s.narrationRate);
  const setNarrationRate = useAppearanceStore((s) => s.setNarrationRate);
  const blackAndWhite = useAppearanceStore((s) => s.blackAndWhite);
  const setBlackAndWhite = useAppearanceStore((s) => s.setBlackAndWhite);

  return (
    <ModalSheet visible={visible} onClose={onClose} ariaLabel="Reading display settings">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h2
          style={{
            margin: 0,
            fontFamily: "var(--font-serif)",
            fontSize: 22,
            fontWeight: 400,
            color: "var(--text)",
            letterSpacing: "-0.02em",
          }}
        >
          reading display
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="smara-icon-btn"
          style={{ background: "var(--surface-muted)", color: "var(--text-muted)" }}
        >
          <X size={16} />
        </button>
      </div>

      {/* Text size */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: 14.5, color: "var(--text)" }}>text size</span>
        <div style={{ display: "flex", gap: 8 }}>
          {FONT_SIZES.map((opt) => {
            const active = readerFontSize === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setReaderFontSize(opt.value)}
                aria-pressed={active}
                style={{
                  width: 42,
                  height: 34,
                  borderRadius: 999,
                  background: active ? "var(--dock-bg)" : "var(--surface-muted)",
                  color: active ? "#ffffff" : "var(--text)",
                  fontSize: opt.sampleSize,
                  fontWeight: 500,
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Typeface */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: 14.5, color: "var(--text)" }}>typeface</span>
        <div style={{ display: "flex", gap: 8 }}>
          {FONT_FAMILIES.map((opt) => {
            const active = readerFontFamily === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setReaderFontFamily(opt.value)}
                aria-pressed={active}
                style={{
                  padding: "0 16px",
                  height: 34,
                  borderRadius: 999,
                  background: active ? "var(--dock-bg)" : "var(--surface-muted)",
                  color: active ? "#ffffff" : "var(--text)",
                  fontFamily: opt.value === "serif" ? "var(--font-serif-body)" : "var(--font-sans)",
                  fontSize: opt.value === "serif" ? 15.5 : 13.5,
                  fontWeight: 500,
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Read-aloud pace */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: 14.5, color: "var(--text)" }}>read-aloud pace</span>
        <div style={{ display: "flex", gap: 8 }}>
          {NARRATION_RATES.map((opt) => {
            const active = narrationRate === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setNarrationRate(opt.value)}
                aria-pressed={active}
                style={{
                  padding: "0 12px",
                  height: 34,
                  borderRadius: 999,
                  background: active ? "var(--dock-bg)" : "var(--surface-muted)",
                  color: active ? "#ffffff" : "var(--text)",
                  fontSize: 13,
                  fontWeight: 500,
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ height: 1, background: "var(--border)", margin: "2px 0" }} />

      {/* Blind-read mode */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ fontSize: 14.5, fontWeight: 500, color: "var(--text)" }}>
            blind-read mode
          </span>
          <span style={{ fontSize: 12.5, color: "var(--text-subtle)" }}>
            hide highlights to test recall without visual cues
          </span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={stealthHighlights}
          data-checked={stealthHighlights}
          onClick={() => setStealthHighlights(!stealthHighlights)}
          className="smara-switch"
        >
          <span className="smara-switch-thumb" />
        </button>
      </div>

      {/* Monochrome */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ fontSize: 14.5, fontWeight: 500, color: "var(--text)" }}>
            black &amp; white ink
          </span>
          <span style={{ fontSize: 12.5, color: "var(--text-subtle)" }}>
            monochrome editorial palette
          </span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={blackAndWhite}
          data-checked={blackAndWhite}
          onClick={() => setBlackAndWhite(!blackAndWhite)}
          className="smara-switch"
        >
          <span className="smara-switch-thumb" />
        </button>
      </div>
    </ModalSheet>
  );
}
