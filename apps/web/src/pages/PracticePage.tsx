import type { ExerciseType } from "@smara/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, BarChart2, Check, Loader2, Shuffle, X } from "lucide-react";
import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ScreenHeader } from "../components/ScreenHeader";
import {
  smaraApi,
  type PracticePromptItem,
  type SubmitExerciseResponse,
} from "../lib/api";

const MODE_LABELS: Record<ExerciseType, string> = {
  cloze: "fill the blank",
  spot_misuse: "natural use",
  write_sentence: "write a line",
};

const WRITE_SCORE_LABELS: Record<1 | 2 | 3 | 4, string> = {
  1: "not quite",
  2: "close — small tweak",
  3: "solid",
  4: "natural & sharp",
};

function renderClozePrompt(prompt: string, filledWord: string | null) {
  const parts = prompt.split(/_{3,}/);
  if (parts.length <= 1) {
    return (
      <p
        style={{
          margin: 0,
          fontFamily: "var(--font-serif)",
          fontSize: 22,
          lineHeight: 1.5,
          color: "var(--text)",
        }}
      >
        {prompt}
      </p>
    );
  }

  return (
    <p
      style={{
        margin: 0,
        fontFamily: "var(--font-serif)",
        fontSize: 22,
        lineHeight: 1.5,
        color: "var(--text)",
      }}
    >
      {parts.map((part, idx) => (
        <React.Fragment key={idx}>
          {part}
          {idx < parts.length - 1 ? (
            <span
              style={{
                color: filledWord ? "var(--text)" : "var(--text-subtle)",
                textDecoration: "underline",
                textDecorationStyle: filledWord ? "solid" : "dotted",
                textUnderlineOffset: 5,
              }}
            >
              {filledWord ?? "________"}
            </span>
          ) : null}
        </React.Fragment>
      ))}
    </p>
  );
}

export function PracticePage({ onOpenAddWord }: { onOpenAddWord: () => void }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const focusWordId = searchParams.get("wordId") ?? undefined;
  const queryClient = useQueryClient();

  const [roundKey, setRoundKey] = useState(0);
  const [recentWordIds, setRecentWordIds] = useState<string[]>([]);
  const [sentence, setSentence] = useState("");
  const [showHint, setShowHint] = useState(false);
  const [selectedChoiceIndex, setSelectedChoiceIndex] = useState<number | null>(null);
  const [writeResult, setWriteResult] = useState<SubmitExerciseResponse | null>(null);

  const promptQuery = useQuery({
    queryKey: ["practice-prompt", focusWordId ?? "random", roundKey],
    queryFn: () =>
      smaraApi.getPracticePrompt({
        wordId: focusWordId,
        exclude: focusWordId ? undefined : recentWordIds,
      }),
    staleTime: Infinity,
  });

  const submitMutation = useMutation({
    mutationFn: smaraApi.submitExercise,
    onSuccess: (res, vars) => {
      if (vars.exerciseType === "write_sentence") {
        setWriteResult(res);
        setSentence("");
      }
      queryClient.invalidateQueries({ queryKey: ["words"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
    },
  });

  useEffect(() => {
    if (!focusWordId) return;
    setSelectedChoiceIndex(null);
    setWriteResult(null);
    setSentence("");
    setShowHint(false);
    submitMutation.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusWordId]);

  const currentPrompt: PracticePromptItem | null = promptQuery.data?.prompt ?? null;

  const advanceToAnother = () => {
    if (currentPrompt) {
      setRecentWordIds((prev) => [...prev.slice(-4), currentPrompt.word.id]);
    }
    setSelectedChoiceIndex(null);
    setWriteResult(null);
    setSentence("");
    setShowHint(false);
    submitMutation.reset();
    if (focusWordId) {
      setSearchParams({}, { replace: true });
    }
    setRoundKey((k) => k + 1);
  };

  const handleSelectChoice = (index: number) => {
    if (!currentPrompt || selectedChoiceIndex !== null) return;
    const choices = currentPrompt.choices ?? [];
    const chosenText = choices[index];
    if (!chosenText) return;

    const isCorrect = index === currentPrompt.correctIndex;
    setSelectedChoiceIndex(index);

    submitMutation.mutate({
      wordId: currentPrompt.word.id,
      paragraphId: currentPrompt.paragraphId,
      exerciseType: currentPrompt.exerciseType,
      prompt: currentPrompt.prompt,
      userResponse: chosenText,
      isCorrect,
      usedHint: showHint,
      explanation: currentPrompt.explanation,
    });
  };

  const handleSubmitSentence = () => {
    if (!currentPrompt || !sentence.trim() || submitMutation.isPending) return;
    submitMutation.mutate({
      wordId: currentPrompt.word.id,
      paragraphId: currentPrompt.paragraphId,
      exerciseType: "write_sentence",
      prompt: currentPrompt.prompt,
      userResponse: sentence.trim(),
      usedHint: showHint,
    });
  };

  const isQuickMode =
    currentPrompt?.exerciseType === "cloze" || currentPrompt?.exerciseType === "spot_misuse";
  const choiceAnswered = isQuickMode && selectedChoiceIndex !== null;
  const choiceWasCorrect =
    choiceAnswered && selectedChoiceIndex === (currentPrompt?.correctIndex ?? -1);

  return (
    <div style={{ minHeight: "100vh", paddingBottom: 112 }}>
      <ScreenHeader
        onBack={() => navigate("/")}
        backLabel="Back to home"
        right={
          <button
            type="button"
            onClick={() => navigate("/progress")}
            aria-label="Progress and settings"
            className="smara-icon-btn"
            style={{ color: "var(--text-subtle)" }}
          >
            <BarChart2 size={20} strokeWidth={1.75} />
          </button>
        }
      />

      <main className="smara-container smara-fade-up" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h1
            style={{
              margin: 0,
              fontFamily: "var(--font-serif)",
              fontSize: 32,
              lineHeight: 1.2,
              fontWeight: 400,
              letterSpacing: "-0.02em",
              color: "var(--text)",
            }}
          >
            practice
          </h1>

          {currentPrompt && !promptQuery.isFetching ? (
            <button
              type="button"
              onClick={advanceToAnother}
              aria-label="Try another word"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                background: "var(--surface-muted)",
                padding: "7px 14px",
                borderRadius: 999,
                fontSize: 12.5,
                fontWeight: 500,
                color: "var(--text-muted)",
              }}
            >
              <Shuffle size={13} />
              shuffle
            </button>
          ) : null}
        </div>

        {promptQuery.isLoading || (promptQuery.isFetching && !currentPrompt) ? (
          <div
            className="smara-card"
            style={{
              padding: 36,
              minHeight: 230,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 12,
            }}
          >
            <Loader2 size={20} className="smara-spin" color="var(--text-muted)" />
            <span style={{ fontSize: 13.5, color: "var(--text-subtle)" }}>
              picking a prompt...
            </span>
          </div>
        ) : promptQuery.error ? (
          <div
            style={{
              background: "var(--danger-soft)",
              borderRadius: 18,
              padding: 20,
              display: "flex",
              flexDirection: "column",
              gap: 10,
              color: "var(--danger)",
            }}
          >
            <strong style={{ fontSize: 14 }}>could not load a prompt</strong>
            <p style={{ margin: 0, fontSize: 13 }}>
              {promptQuery.error instanceof Error ? promptQuery.error.message : "Unknown error"}
            </p>
            <button
              type="button"
              onClick={advanceToAnother}
              style={{
                alignSelf: "flex-start",
                background: "var(--surface)",
                color: "var(--danger)",
                padding: "8px 16px",
                borderRadius: 999,
                fontSize: 13,
                fontWeight: 500,
              }}
            >
              try again
            </button>
          </div>
        ) : !currentPrompt ? (
          <div
            className="smara-card"
            style={{ padding: 26, display: "flex", flexDirection: "column", gap: 14 }}
          >
            <h2 style={{ margin: 0, fontFamily: "var(--font-serif)", fontSize: 25, fontWeight: 400 }}>
              add a few words first
            </h2>
            <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.58, color: "var(--text-muted)" }}>
              once you save words to your vault, drop in here anytime for a quick play prompt.
            </p>
            <button
              type="button"
              onClick={onOpenAddWord}
              className="smara-btn-primary"
              style={{ alignSelf: "flex-start" }}
            >
              add a word
            </button>
          </div>
        ) : writeResult ? (
          <div
            className="smara-card smara-fade-up"
            style={{ padding: 26, display: "flex", flexDirection: "column", gap: 16 }}
          >
            <span
              style={{
                alignSelf: "flex-start",
                background:
                  writeResult.exercise.score >= 3 ? "var(--success-soft)" : "var(--surface-muted)",
                color: writeResult.exercise.score >= 3 ? "var(--success)" : "var(--text-muted)",
                padding: "6px 12px",
                borderRadius: 999,
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              {WRITE_SCORE_LABELS[writeResult.exercise.score]}
            </span>

            <h2
              style={{
                margin: 0,
                fontFamily: "var(--font-serif)",
                fontSize: 29,
                fontWeight: 400,
                color: "var(--text)",
              }}
            >
              {writeResult.exercise.lemma}
            </h2>

            <p style={{ margin: 0, fontSize: 15.5, lineHeight: 1.58, color: "var(--text)" }}>
              {writeResult.exercise.aiFeedback}
            </p>

            {writeResult.exercise.naturalRewrite ? (
              <div
                style={{
                  background: "var(--surface-muted)",
                  borderRadius: 14,
                  padding: 15,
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
                  a smoother take
                </span>
                <p style={{ margin: 0, fontSize: 15, lineHeight: 1.52, color: "var(--text)" }}>
                  {writeResult.exercise.naturalRewrite}
                </p>
              </div>
            ) : null}

            <button
              type="button"
              onClick={advanceToAnother}
              className="smara-btn-primary"
              style={{ width: "100%" }}
            >
              another
              <ArrowRight size={16} />
            </button>
          </div>
        ) : (
          <div
            className="smara-card smara-fade-up"
            style={{ padding: 26, display: "flex", flexDirection: "column", gap: 16 }}
          >
            <span
              style={{
                fontSize: 11.5,
                fontWeight: 500,
                letterSpacing: "0.05em",
                color: "var(--text-subtle)",
              }}
            >
              {MODE_LABELS[currentPrompt.exerciseType]}
            </span>

            {/* Cloze */}
            {currentPrompt.exerciseType === "cloze" ? (
              <>
                {renderClozePrompt(
                  currentPrompt.prompt,
                  choiceAnswered &&
                    currentPrompt.choices &&
                    currentPrompt.correctIndex !== undefined
                    ? (currentPrompt.choices[currentPrompt.correctIndex] ?? null)
                    : null,
                )}

                <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 4 }}>
                  {(currentPrompt.choices ?? []).map((choice, idx) => {
                    const isSelected = selectedChoiceIndex === idx;
                    const isCorrectOption = idx === currentPrompt.correctIndex;
                    let bg = "var(--surface-muted)";
                    let textColor = "var(--text)";

                    if (choiceAnswered) {
                      if (isCorrectOption) {
                        bg = "var(--success-soft)";
                        textColor = "var(--success)";
                      } else if (isSelected && !isCorrectOption) {
                        bg = "var(--danger-soft)";
                        textColor = "var(--danger)";
                      }
                    }

                    return (
                      <button
                        key={`${choice}-${idx}`}
                        type="button"
                        onClick={() => handleSelectChoice(idx)}
                        disabled={choiceAnswered}
                        style={{
                          background: bg,
                          color: textColor,
                          borderRadius: 14,
                          padding: "14px 16px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          textAlign: "left",
                          fontSize: 15,
                          fontWeight: 500,
                          opacity: choiceAnswered && !isCorrectOption && !isSelected ? 0.45 : 1,
                          transition: "background-color 150ms ease, opacity 150ms ease",
                        }}
                      >
                        <span>{choice}</span>
                        {choiceAnswered && isCorrectOption ? (
                          <Check size={16} color="var(--success)" />
                        ) : choiceAnswered && isSelected && !isCorrectOption ? (
                          <X size={16} color="var(--danger)" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </>
            ) : null}

            {/* Spot misuse */}
            {currentPrompt.exerciseType === "spot_misuse" ? (
              <>
                <div>
                  <h2
                    style={{
                      margin: 0,
                      fontFamily: "var(--font-serif)",
                      fontSize: 31,
                      fontWeight: 400,
                      letterSpacing: "-0.02em",
                      color: "var(--text)",
                    }}
                  >
                    {currentPrompt.word.lemma}
                  </h2>
                  <p style={{ margin: "4px 0 0", fontSize: 13.5, color: "var(--text-muted)" }}>
                    which sentence uses it naturally?
                  </p>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {(currentPrompt.choices ?? []).map((choice, idx) => {
                    const isSelected = selectedChoiceIndex === idx;
                    const isCorrectOption = idx === currentPrompt.correctIndex;
                    let bg = "var(--surface-muted)";

                    if (choiceAnswered) {
                      if (isCorrectOption) bg = "var(--success-soft)";
                      else if (isSelected && !isCorrectOption) bg = "var(--danger-soft)";
                    }

                    return (
                      <button
                        key={`s-${idx}`}
                        type="button"
                        onClick={() => handleSelectChoice(idx)}
                        disabled={choiceAnswered}
                        style={{
                          background: bg,
                          borderRadius: 15,
                          padding: "14px 16px",
                          display: "flex",
                          alignItems: "flex-start",
                          gap: 10,
                          textAlign: "left",
                          fontSize: 14.5,
                          lineHeight: 1.55,
                          color: "var(--text)",
                          opacity: choiceAnswered && !isCorrectOption && !isSelected ? 0.45 : 1,
                          transition: "background-color 150ms ease, opacity 150ms ease",
                        }}
                      >
                        <span style={{ flex: 1 }}>{choice}</span>
                        {choiceAnswered && isCorrectOption ? (
                          <Check size={16} color="var(--success)" style={{ marginTop: 3, flexShrink: 0 }} />
                        ) : choiceAnswered && isSelected && !isCorrectOption ? (
                          <X size={16} color="var(--danger)" style={{ marginTop: 3, flexShrink: 0 }} />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </>
            ) : null}

            {/* Quick-mode feedback + next */}
            {choiceAnswered ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 14, paddingTop: 4 }}>
                <div
                  style={{
                    background: "var(--surface-muted)",
                    borderRadius: 14,
                    padding: 15,
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                  }}
                >
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: choiceWasCorrect ? "var(--success)" : "var(--text-muted)",
                    }}
                  >
                    {choiceWasCorrect ? "spot on" : currentPrompt.word.lemma}
                  </span>
                  <p style={{ margin: 0, fontSize: 14, lineHeight: 1.52, color: "var(--text)" }}>
                    {currentPrompt.explanation ?? currentPrompt.word.definition}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={advanceToAnother}
                  className="smara-btn-primary"
                  style={{ width: "100%" }}
                >
                  another
                  <ArrowRight size={16} />
                </button>
              </div>
            ) : null}

            {/* Write sentence */}
            {currentPrompt.exerciseType === "write_sentence" ? (
              <>
                <div>
                  <h2
                    style={{
                      margin: 0,
                      fontFamily: "var(--font-serif)",
                      fontSize: 33,
                      fontWeight: 400,
                      letterSpacing: "-0.02em",
                      color: "var(--text)",
                    }}
                  >
                    {currentPrompt.word.lemma}
                  </h2>
                  <p style={{ margin: "3px 0 0", fontSize: 13, color: "var(--text-muted)" }}>
                    {currentPrompt.word.partOfSpeech} · {currentPrompt.word.register}
                  </p>
                </div>

                {showHint ? (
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
                    <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: "var(--text)" }}>
                      {currentPrompt.word.definition}
                    </p>
                    {currentPrompt.word.nuanceNote ? (
                      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.48, color: "var(--text-muted)" }}>
                        {currentPrompt.word.nuanceNote}
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowHint(true)}
                    style={{
                      alignSelf: "flex-start",
                      fontSize: 13,
                      fontWeight: 500,
                      color: "var(--text-subtle)",
                      textDecoration: "underline",
                      textUnderlineOffset: 3,
                    }}
                  >
                    peek meaning
                  </button>
                )}

                <textarea
                  value={sentence}
                  onChange={(e) => setSentence(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                      e.preventDefault();
                      handleSubmitSentence();
                    }
                  }}
                  placeholder={`write a short line using "${currentPrompt.word.lemma}"...`}
                  rows={4}
                  className="smara-input"
                  style={{
                    minHeight: 112,
                    resize: "vertical",
                    fontSize: 15.5,
                    lineHeight: 1.55,
                  }}
                />

                {submitMutation.error ? (
                  <p style={{ margin: 0, fontSize: 13, color: "var(--danger)" }}>
                    {submitMutation.error instanceof Error
                      ? submitMutation.error.message
                      : "Could not check sentence"}
                  </p>
                ) : null}

                <button
                  type="button"
                  onClick={handleSubmitSentence}
                  disabled={submitMutation.isPending || !sentence.trim()}
                  className="smara-btn-primary"
                  style={{ width: "100%", padding: "15px 22px" }}
                >
                  {submitMutation.isPending ? (
                    <Loader2 size={17} className="smara-spin" />
                  ) : (
                    "check"
                  )}
                </button>
              </>
            ) : null}
          </div>
        )}
      </main>
    </div>
  );
}
