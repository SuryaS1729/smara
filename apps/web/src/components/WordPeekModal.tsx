import { Volume2, X } from "lucide-react";
import React, { useEffect, useState } from "react";
import type { TodayTargetWord } from "../lib/api";
import { speakWord, stopSpeech } from "../lib/speech";
import { ModalSheet } from "./ModalSheet";

export function WordPeekModal({
  visible,
  word,
  onClose,
}: {
  visible: boolean;
  word: TodayTargetWord | null;
  onClose: () => void;
}) {
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    setSpeaking(false);
    stopSpeech();
  }, [word?.id, visible]);

  const handlePronounce = () => {
    if (!word) return;
    speakWord(word.lemma, {
      onStart: () => setSpeaking(true),
      onDone: () => setSpeaking(false),
    });
  };

  const showSurfaceForm =
    word !== null &&
    word.surfaceForm.trim().length > 0 &&
    word.surfaceForm.trim().toLowerCase() !== word.lemma.trim().toLowerCase();

  return (
    <ModalSheet visible={visible && word !== null} onClose={onClose} ariaLabel="Word definition">
      {word ? (
        <>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
            <div style={{ flex: 1 }}>
              <h2
                style={{
                  margin: 0,
                  fontFamily: "var(--font-serif)",
                  fontSize: 28,
                  fontWeight: 400,
                  letterSpacing: "-0.02em",
                  color: "var(--text)",
                }}
              >
                {word.lemma}
              </h2>
              <p style={{ margin: "3px 0 0", fontSize: 13, color: "var(--text-muted)" }}>
                {word.partOfSpeech}
                {word.phonetic ? ` · ${word.phonetic}` : ""} · {word.register}
              </p>

              {showSurfaceForm ? (
                <span
                  style={{
                    display: "inline-block",
                    marginTop: 8,
                    background: "var(--surface-muted)",
                    padding: "4px 10px",
                    borderRadius: 999,
                    fontSize: 11.5,
                    fontWeight: 500,
                    color: "var(--text-muted)",
                  }}
                >
                  in this piece as “{word.surfaceForm}”
                </span>
              ) : null}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button
                type="button"
                onClick={handlePronounce}
                aria-label={`Pronounce ${word.lemma}`}
                className="smara-icon-btn"
                style={{
                  background: speaking ? "var(--dock-bg)" : "var(--surface-muted)",
                  color: speaking ? "#ffffff" : "var(--text-muted)",
                }}
              >
                <Volume2 size={15} />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close definition"
                className="smara-icon-btn"
                style={{ background: "var(--surface-muted)", color: "var(--text-muted)" }}
              >
                <X size={16} />
              </button>
            </div>
          </div>

          <p style={{ margin: 0, fontSize: 15.5, lineHeight: 1.58, color: "var(--text)" }}>
            {word.definition}
          </p>

          {word.nuanceNote ? (
            <div
              style={{
                background: "var(--surface-muted)",
                borderRadius: 14,
                padding: 14,
                display: "flex",
                flexDirection: "column",
                gap: 4,
              }}
            >
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: "var(--text-muted)",
                }}
              >
                nuance
              </span>
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: "var(--text)" }}>
                {word.nuanceNote}
              </p>
            </div>
          ) : null}

          <button type="button" onClick={onClose} className="smara-btn-primary" style={{ width: "100%" }}>
            back to reading
          </button>
        </>
      ) : null}
    </ModalSheet>
  );
}
