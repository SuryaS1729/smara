import type { WordWithMemory } from "@smara/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, Plus, Volume2, X } from "lucide-react";
import React, { useEffect, useState } from "react";
import { smaraApi } from "../lib/api";
import { speakWord, stopSpeech } from "../lib/speech";
import { ModalSheet } from "./ModalSheet";

export interface TappedWordCandidate {
  word: string;
  sentenceContext: string;
}

export function SaveWordModal({
  visible,
  candidate,
  existingWord,
  onClose,
}: {
  visible: boolean;
  candidate: TappedWordCandidate | null;
  existingWord: WordWithMemory | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [speaking, setSpeaking] = useState(false);
  const [savedWord, setSavedWord] = useState<WordWithMemory | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setSavedWord(null);
    setErrorMsg(null);
    setSpeaking(false);
    stopSpeech();
  }, [candidate?.word, visible]);

  const addMutation = useMutation({
    mutationFn: ({ lemma, sourceContext }: { lemma: string; sourceContext: string }) =>
      smaraApi.addWord(lemma, sourceContext.slice(0, 280)),
    onSuccess: (res) => {
      setSavedWord(res.word);
      setErrorMsg(null);
      queryClient.invalidateQueries({ queryKey: ["words"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
      queryClient.invalidateQueries({ queryKey: ["exercises"] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : "Could not save this word.");
    },
  });

  const resolvedWord = savedWord ?? existingWord;

  const handlePronounce = () => {
    const target = resolvedWord?.lemma ?? candidate?.word;
    if (!target) return;
    speakWord(target, {
      onStart: () => setSpeaking(true),
      onDone: () => setSpeaking(false),
    });
  };

  return (
    <ModalSheet visible={visible && candidate !== null} onClose={onClose} ariaLabel="Save word to vault">
      {candidate ? (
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
                {resolvedWord?.lemma ?? candidate.word}
              </h2>
              {resolvedWord ? (
                <p style={{ margin: "3px 0 0", fontSize: 13, color: "var(--text-muted)" }}>
                  {resolvedWord.partOfSpeech}
                  {resolvedWord.phonetic ? ` · ${resolvedWord.phonetic}` : ""} ·{" "}
                  {resolvedWord.register}
                </p>
              ) : (
                <p style={{ margin: "3px 0 0", fontSize: 13, color: "var(--text-subtle)" }}>
                  from today&apos;s reading
                </p>
              )}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button
                type="button"
                onClick={handlePronounce}
                aria-label={`Pronounce ${candidate.word}`}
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
                aria-label="Close"
                className="smara-icon-btn"
                style={{ background: "var(--surface-muted)", color: "var(--text-muted)" }}
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {resolvedWord ? (
            <>
              <div
                style={{
                  alignSelf: "flex-start",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  background: "var(--success-soft)",
                  color: "var(--success)",
                  padding: "5px 11px",
                  borderRadius: 999,
                  fontSize: 12,
                  fontWeight: 500,
                }}
              >
                <Check size={13} />
                {savedWord ? "saved to your vault" : "already in your vault"}
              </div>

              <p style={{ margin: 0, fontSize: 15.5, lineHeight: 1.58, color: "var(--text)" }}>
                {resolvedWord.definition}
              </p>

              {resolvedWord.nuanceNote ? (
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
                    {resolvedWord.nuanceNote}
                  </p>
                </div>
              ) : null}

              <button type="button" onClick={onClose} className="smara-btn-primary" style={{ width: "100%" }}>
                done
              </button>
            </>
          ) : (
            <>
              <div
                style={{
                  background: "var(--surface-muted)",
                  borderRadius: 14,
                  padding: 14,
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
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
                  context
                </span>
                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: "var(--text)" }}>
                  “{candidate.sentenceContext}”
                </p>
              </div>

              {errorMsg ? (
                <p style={{ margin: 0, fontSize: 13, color: "var(--danger)" }}>{errorMsg}</p>
              ) : null}

              <div style={{ display: "flex", gap: 10 }}>
                <button type="button" onClick={onClose} className="smara-btn-secondary" style={{ flex: 1 }}>
                  cancel
                </button>
                <button
                  type="button"
                  disabled={addMutation.isPending}
                  onClick={() =>
                    addMutation.mutate({
                      lemma: candidate.word,
                      sourceContext: candidate.sentenceContext,
                    })
                  }
                  className="smara-btn-primary"
                  style={{ flex: 1.4 }}
                >
                  {addMutation.isPending ? (
                    <Loader2 size={16} className="smara-spin" />
                  ) : (
                    <>
                      <Plus size={15} />
                      save to vault
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </>
      ) : null}
    </ModalSheet>
  );
}
