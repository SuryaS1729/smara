import {
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  Flame,
  Loader2,
  Share2,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
} from "lucide-react";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ParagraphBody } from "../components/ParagraphBody";
import { ReaderSettingsModal } from "../components/ReaderSettingsModal";
import { SaveWordModal, type TappedWordCandidate } from "../components/SaveWordModal";
import { WordPeekModal } from "../components/WordPeekModal";
import { useParagraphReadingQuery, useTodayMutations } from "../hooks/useTodayReading";
import { useWordsQuery } from "../hooks/useWords";
import { API_BASE_URL, type TodayTargetWord } from "../lib/api";
import { speakSentences, splitIntoSentences, stopSpeech } from "../lib/speech";
import { useAppearanceStore } from "../store/useAppearanceStore";
import { makeStoryHintKey, useHomeHintsStore } from "../store/useHomeHintsStore";
import { useUiFeedbackStore } from "../store/useToastStore";

const SHORT_MONTHS = [
  "jan", "feb", "mar", "apr", "may", "jun",
  "jul", "aug", "sep", "oct", "nov", "dec",
];

function formatEditorialDate(localDate: string): string {
  const parts = localDate.split("-");
  if (parts.length !== 3) return localDate;
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (monthIdx < 0 || monthIdx > 11 || Number.isNaN(day)) return localDate;
  return `${SHORT_MONTHS[monthIdx]} ${day}`;
}

function formatReadDuration(body: string): string {
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  if (words < 150) {
    const secs = Math.max(25, Math.round(((words / 200) * 60) / 5) * 5);
    return `~${secs}s read`;
  }
  const mins = Math.max(1, Math.round(words / 200));
  return `${mins} min read`;
}

export function ReadingPage() {
  const navigate = useNavigate();
  const { paragraphId } = useParams<{ paragraphId?: string }>();
  const showToast = useUiFeedbackStore((s) => s.showToast);

  const readerFontSize = useAppearanceStore((s) => s.readerFontSize);
  const readerFontFamily = useAppearanceStore((s) => s.readerFontFamily);
  const stealthHighlights = useAppearanceStore((s) => s.stealthHighlights);
  const toggleStealthHighlights = useAppearanceStore((s) => s.toggleStealthHighlights);
  const narrationRate = useAppearanceStore((s) => s.narrationRate);
  const markStorySeen = useHomeHintsStore((s) => s.markStorySeen);

  const [peekedWordId, setPeekedWordId] = useState<string | null>(null);
  const [saveCandidate, setSaveCandidate] = useState<TappedWordCandidate | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [activeSentenceIndex, setActiveSentenceIndex] = useState<number | null>(null);
  const [completedStreak, setCompletedStreak] = useState<number | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [showStickyTitle, setShowStickyTitle] = useState(false);

  const cancelSpeechRef = useRef<(() => void) | null>(null);

  const { isLoading, isArchive, readyData } = useParagraphReadingQuery(paragraphId);
  const { peekMutation, completeMutation } = useTodayMutations();
  const wordsQuery = useWordsQuery("all");

  const savedWordsByNormalized = useMemo(() => {
    const map = new Map<string, NonNullable<typeof wordsQuery.data>["words"][number]>();
    for (const w of wordsQuery.data?.words ?? []) {
      map.set(w.normalizedLemma.toLowerCase(), w);
    }
    return map;
  }, [wordsQuery.data?.words]);

  const stopNarration = useCallback(() => {
    cancelSpeechRef.current?.();
    cancelSpeechRef.current = null;
    stopSpeech();
    setActiveSentenceIndex(null);
  }, []);

  useEffect(() => {
    setImageFailed(false);
    setCompletedStreak(null);
    stopNarration();
  }, [readyData?.paragraph.id, readyData?.paragraph.imageUrl, stopNarration]);

  useEffect(() => {
    if (!readyData?.paragraph || isArchive) return;
    markStorySeen(makeStoryHintKey(readyData.paragraph.id, readyData.paragraph.createdAt));
  }, [readyData?.paragraph, isArchive, markStorySeen]);

  useEffect(() => {
    return () => stopNarration();
  }, [stopNarration]);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 12);
      setShowStickyTitle(window.scrollY > 190);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const sentences = useMemo(
    () => (readyData ? splitIntoSentences(readyData.paragraph.body) : []),
    [readyData],
  );

  const targetWords = useMemo<TodayTargetWord[]>(
    () => readyData?.targetWords ?? [],
    [readyData],
  );

  const peekedWord = useMemo(() => {
    if (!peekedWordId) return null;
    return targetWords.find((w) => w.id === peekedWordId) ?? null;
  }, [peekedWordId, targetWords]);

  const existingVaultWord = useMemo(() => {
    if (!saveCandidate) return null;
    return savedWordsByNormalized.get(saveCandidate.word.toLowerCase()) ?? null;
  }, [saveCandidate, savedWordsByNormalized]);

  const isCompleted = Boolean(readyData?.paragraph.readCompletedAt);
  const isNarrating = activeSentenceIndex !== null;

  const handleToggleNarration = () => {
    if (!readyData) return;
    if (isNarrating) {
      stopNarration();
      return;
    }
    if (sentences.length === 0) return;
    cancelSpeechRef.current = speakSentences(sentences, {
      rate: narrationRate,
      onSentenceChange: (idx) => setActiveSentenceIndex(idx),
      onDone: () => {
        cancelSpeechRef.current = null;
        setActiveSentenceIndex(null);
      },
    });
  };

  const handleWordPress = (word: TodayTargetWord) => {
    stopNarration();
    setPeekedWordId(word.id);

    if (readyData && !readyData.paragraph.readCompletedAt) {
      peekMutation.mutate({
        paragraphId: readyData.paragraph.id,
        wordId: word.id,
        incrementPeek: true,
      });
    }
  };

  const handleOtherWordPress = (word: string, sentenceContext: string) => {
    stopNarration();
    setSaveCandidate({ word, sentenceContext });
  };

  const handleCompleteReading = () => {
    if (!readyData || completeMutation.isPending) return;
    completeMutation.mutate(
      { paragraphId: readyData.paragraph.id },
      {
        onSuccess: (res) => {
          if (typeof res.streakCount === "number") {
            setCompletedStreak(res.streakCount);
          }
          showToast("Reading logged", "success");
        },
      },
    );
  };

  const handleFeedback = (nextLiked: -1 | 0 | 1) => {
    if (!readyData) return;
    completeMutation.mutate({
      paragraphId: readyData.paragraph.id,
      userLiked: nextLiked,
    });
  };

  const handleShare = async () => {
    if (!readyData) return;
    const { title, body } = readyData.paragraph;
    const text = `${title}\n\n${body}\n\n— read on smara`;

    if (navigator.share) {
      try {
        await navigator.share({ title, text });
        return;
      } catch {
        // User cancelled native share
        return;
      }
    }

    try {
      await navigator.clipboard.writeText(text);
      showToast("Copied story to clipboard", "success");
    } catch {
      showToast("Could not copy story", "danger");
    }
  };

  return (
    <div style={{ minHeight: "100vh", paddingBottom: 72 }}>
      {/* Sticky Minimal Editorial Top Bar */}
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 30,
          background: "rgba(255, 255, 255, 0.92)",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
          borderBottom: scrolled ? "1px solid var(--border)" : "1px solid transparent",
          transition: "border-color 180ms ease",
        }}
      >
        <div
          className="smara-container"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            height: 58,
            gap: 10,
          }}
        >
          <button
            type="button"
            onClick={() => {
              stopNarration();
              navigate(-1);
            }}
            aria-label="Back"
            className="smara-icon-btn"
            style={{ color: "var(--text-muted)", marginLeft: -8 }}
          >
            <ArrowLeft size={20} strokeWidth={1.75} />
          </button>

          <span
            style={{
              flex: 1,
              fontFamily: "var(--font-serif)",
              fontSize: 17.5,
              color: "var(--text)",
              textAlign: "center",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              opacity: showStickyTitle ? 1 : 0,
              transform: showStickyTitle ? "translateY(0)" : "translateY(4px)",
              transition: "opacity 180ms ease, transform 180ms ease",
              pointerEvents: "none",
            }}
          >
            {readyData?.paragraph.title ?? ""}
          </span>

          {readyData ? (
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <button
                type="button"
                onClick={handleToggleNarration}
                aria-label={isNarrating ? "Stop reading aloud" : "Listen to paragraph"}
                title={isNarrating ? "Stop listening" : "Listen aloud"}
                className="smara-icon-btn"
                style={{
                  background: isNarrating ? "var(--dock-bg)" : "transparent",
                  color: isNarrating ? "#ffffff" : "var(--text-muted)",
                }}
              >
                {isNarrating ? (
                  <Square size={12} fill="#ffffff" />
                ) : (
                  <Volume2 size={17} strokeWidth={1.75} />
                )}
              </button>

              <button
                type="button"
                onClick={toggleStealthHighlights}
                aria-pressed={stealthHighlights}
                aria-label={
                  stealthHighlights
                    ? "Show target word highlights"
                    : "Hide target word highlights"
                }
                title={stealthHighlights ? "Show highlights" : "Blind-read mode"}
                className="smara-icon-btn"
                style={{
                  background: stealthHighlights ? "var(--surface-muted)" : "transparent",
                  color: stealthHighlights ? "var(--text)" : "var(--text-muted)",
                }}
              >
                {stealthHighlights ? (
                  <EyeOff size={17} strokeWidth={1.75} />
                ) : (
                  <Eye size={17} strokeWidth={1.75} />
                )}
              </button>

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                aria-label="Reading display settings"
                title="Reading display settings"
                className="smara-icon-btn"
                style={{
                  fontFamily: "var(--font-serif)",
                  fontSize: 15.5,
                  color: "var(--text-muted)",
                }}
              >
                Aa
              </button>

              <button
                type="button"
                onClick={handleShare}
                aria-label="Share paragraph"
                title="Share"
                className="smara-icon-btn"
                style={{ color: "var(--text-muted)" }}
              >
                <Share2 size={16} strokeWidth={1.75} />
              </button>
            </div>
          ) : (
            <div style={{ width: 36 }} />
          )}
        </div>
      </header>

      {isLoading ? (
        <div
          style={{
            minHeight: "60vh",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Loader2 size={22} className="smara-spin" color="var(--text-muted)" />
        </div>
      ) : !readyData ? (
        <div
          style={{
            minHeight: "60vh",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "var(--text-muted)",
            fontSize: 15,
          }}
        >
          no reading available right now.
        </div>
      ) : (
        <article
          className="smara-container smara-fade-up"
          style={{
            paddingTop: 14,
            display: "flex",
            flexDirection: "column",
            gap: 24,
          }}
        >
          {/* Editorial Illustration */}
          {readyData.paragraph.imageUrl && !imageFailed ? (
            <img
              src={`${API_BASE_URL}${readyData.paragraph.imageUrl}`}
              alt={`Illustration for ${readyData.paragraph.title}`}
              onError={() => setImageFailed(true)}
              className="smara-art"
              style={{
                width: "100%",
                aspectRatio: "16 / 10",
                borderRadius: 18,
                objectFit: "cover",
                display: "block",
                background: "var(--surface-muted)",
              }}
            />
          ) : null}

          {/* Masthead Kicker, Title & Body */}
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 500,
                    color: "var(--text-subtle)",
                    letterSpacing: "0.05em",
                    textTransform: "lowercase",
                  }}
                >
                  {readyData.paragraph.genre.replace(/_/g, " ")} ·{" "}
                  {formatEditorialDate(readyData.paragraph.localDate)} ·{" "}
                  {formatReadDuration(readyData.paragraph.body)}
                </span>

                {isArchive ? (
                  <span
                    style={{
                      background: "var(--surface-muted)",
                      padding: "3px 9px",
                      borderRadius: 999,
                      fontSize: 11,
                      fontWeight: 500,
                      color: "var(--text-subtle)",
                    }}
                  >
                    archive
                  </span>
                ) : null}
              </div>

              <h1
                style={{
                  margin: 0,
                  fontFamily: "var(--font-serif)",
                  fontSize: "clamp(28px, 4vw, 34px)",
                  lineHeight: 1.22,
                  fontWeight: 400,
                  letterSpacing: "-0.02em",
                  color: "var(--text)",
                }}
              >
                {readyData.paragraph.title}
              </h1>
            </div>

            {isNarrating ? (
              <button
                type="button"
                onClick={handleToggleNarration}
                style={{
                  alignSelf: "flex-start",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 7,
                  background: "var(--surface-muted)",
                  padding: "6px 13px",
                  borderRadius: 999,
                  fontSize: 12,
                  fontWeight: 500,
                  color: "var(--text)",
                }}
              >
                <Square size={10} fill="currentColor" />
                listening · {(activeSentenceIndex ?? 0) + 1}/{sentences.length} · {narrationRate}×
              </button>
            ) : null}

            <ParagraphBody
              body={readyData.paragraph.body}
              targetWords={targetWords}
              onPressWord={handleWordPress}
              onPressOtherWord={handleOtherWordPress}
              stealthHighlights={stealthHighlights}
              fontSize={readerFontSize}
              fontFamily={readerFontFamily}
              activeSentenceIndex={activeSentenceIndex}
            />

            <p style={{ margin: 0, fontSize: 12, color: "var(--text-subtle)" }}>
              click any dotted word to peek its meaning, or click any other word to save it to your vault.
            </p>
          </div>

          {/* Completion / Feedback Card */}
          <div style={{ paddingTop: 6 }}>
            {isCompleted ? (
              <div
                className="smara-card"
                style={{ padding: 20, display: "flex", flexDirection: "column", gap: 14 }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                    <span
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: 12,
                        background: "var(--success-soft)",
                        color: "var(--success)",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Check size={14} />
                    </span>
                    <span style={{ fontSize: 14.5, fontWeight: 600, color: "var(--text)" }}>
                      finished
                    </span>
                  </div>

                  {completedStreak ? (
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        background: "var(--surface-muted)",
                        padding: "4px 10px",
                        borderRadius: 999,
                        fontSize: 11.5,
                        fontWeight: 500,
                        color: "var(--text)",
                      }}
                    >
                      <Flame size={12} color="var(--text-muted)" />
                      {completedStreak}d
                    </span>
                  ) : null}
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    paddingTop: 12,
                    borderTop: "1px solid var(--border)",
                  }}
                >
                  <span style={{ fontSize: 13, color: "var(--text-subtle)" }}>
                    how was this piece?
                  </span>

                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <button
                      type="button"
                      onClick={() => handleFeedback(readyData.paragraph.userLiked === 1 ? 0 : 1)}
                      aria-label="Like this paragraph"
                      aria-pressed={readyData.paragraph.userLiked === 1}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 17,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        background:
                          readyData.paragraph.userLiked === 1
                            ? "var(--dock-bg)"
                            : "var(--surface-muted)",
                        color:
                          readyData.paragraph.userLiked === 1 ? "#ffffff" : "var(--text-muted)",
                      }}
                    >
                      <ThumbsUp size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFeedback(readyData.paragraph.userLiked === -1 ? 0 : -1)}
                      aria-label="Dislike this paragraph"
                      aria-pressed={readyData.paragraph.userLiked === -1}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 17,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        background:
                          readyData.paragraph.userLiked === -1
                            ? "var(--dock-bg)"
                            : "var(--surface-muted)",
                        color:
                          readyData.paragraph.userLiked === -1 ? "#ffffff" : "var(--text-muted)",
                      }}
                    >
                      <ThumbsDown size={14} />
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleCompleteReading}
                disabled={completeMutation.isPending}
                className="smara-btn-primary"
                style={{ width: "100%", padding: "15px 22px" }}
              >
                {completeMutation.isPending ? (
                  <Loader2 size={17} className="smara-spin" />
                ) : (
                  "done reading"
                )}
              </button>
            )}
          </div>
        </article>
      )}

      <WordPeekModal
        visible={peekedWord !== null}
        word={peekedWord}
        onClose={() => setPeekedWordId(null)}
      />

      <SaveWordModal
        visible={saveCandidate !== null}
        candidate={saveCandidate}
        existingWord={existingVaultWord}
        onClose={() => setSaveCandidate(null)}
      />

      <ReaderSettingsModal visible={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
