import type { WordWithMemory } from "@smara/core";
import { Sparkles, Trash2, Volume2, X } from "lucide-react";
import React, { useEffect, useState } from "react";
import { speakWord, stopSpeech } from "../lib/speech";
import { ModalSheet } from "./ModalSheet";

export function HomeWordModal({
  visible,
  word,
  onClose,
  onDelete,
  onPractice,
}: {
  visible: boolean;
  word: WordWithMemory | null;
  onClose: () => void;
  onDelete: (word: WordWithMemory) => void;
  onPractice?: (word: WordWithMemory) => void;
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

  return (
    <ModalSheet visible={visible && word !== null} onClose={onClose} ariaLabel="Word details">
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
                onClick={() => onDelete(word)}
                aria-label={`Delete ${word.lemma}`}
                className="smara-icon-btn"
                style={{ background: "var(--surface-muted)", color: "var(--text-muted)" }}
              >
                <Trash2 size={15} />
              </button>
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

          {word.exampleSentence ? (
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: "var(--text-muted)" }}>
              “{word.exampleSentence}”
            </p>
          ) : null}

          {word.sourceContext ? (
            <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5, color: "var(--text-subtle)" }}>
              saved from: “{word.sourceContext}”
            </p>
          ) : null}

          {onPractice ? (
            <div style={{ display: "flex", gap: 10, paddingTop: 4 }}>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPractice(word);
                }}
                className="smara-btn-secondary"
                style={{ flex: 1 }}
              >
                <Sparkles size={14} />
                practice
              </button>
              <button type="button" onClick={onClose} className="smara-btn-primary" style={{ flex: 1 }}>
                done
              </button>
            </div>
          ) : null}
        </>
      ) : null}
    </ModalSheet>
  );
}
