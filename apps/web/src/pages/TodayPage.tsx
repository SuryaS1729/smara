import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, Loader2, Plus, RefreshCw, RotateCcw } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { IssueTile } from "../components/IssueTile";
import { useTodayMutations, useTodayReadingQuery } from "../hooks/useTodayReading";
import { useWordsQuery } from "../hooks/useWords";
import { API_BASE_URL, smaraApi } from "../lib/api";
import { useUiFeedbackStore } from "../store/useToastStore";

const STARTER_WORDS = [
  "ephemeral",
  "halcyon",
  "petrichor",
  "mellifluous",
  "sonder",
  "perspicacious",
];

const LOADING_MESSAGES = [
  "picking fading words...",
  "weaving today's piece...",
  "sketching the illustration...",
];

const SHORT_WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const SHORT_MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function formatDateline(localDate?: string): string {
  if (localDate) {
    const parts = localDate.split("-");
    if (parts.length === 3) {
      const y = Number(parts[0]);
      const m = Number(parts[1]) - 1;
      const d = Number(parts[2]);
      if (!Number.isNaN(y) && !Number.isNaN(m) && !Number.isNaN(d) && m >= 0 && m <= 11) {
        const dt = new Date(y, m, d);
        return `${SHORT_WEEKDAYS[dt.getDay()]} · ${SHORT_MONTHS[m]} ${d}`;
      }
    }
  }
  const now = new Date();
  return `${SHORT_WEEKDAYS[now.getDay()]} · ${SHORT_MONTHS[now.getMonth()]} ${now.getDate()}`;
}

function formatShortDate(localDate: string): string {
  const parts = localDate.split("-");
  if (parts.length !== 3) return localDate;
  const m = Number(parts[1]) - 1;
  const d = Number(parts[2]);
  if (m < 0 || m > 11 || Number.isNaN(d)) return localDate;
  return `${SHORT_MONTHS[m]} ${d}`;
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

function formatDeliveryHour(hour: number): string {
  if (hour === 0) return "12a";
  if (hour < 12) return `${hour}a`;
  if (hour === 12) return "12p";
  return `${hour - 12}p`;
}

function StorySkeletonCard() {
  const [msgIndex, setMsgIndex] = useState(0);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setMsgIndex((prev) => (prev + 1) % LOADING_MESSAGES.length);
    }, 2200);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <div
      className="smara-card"
      style={{ padding: 24, display: "flex", flexDirection: "column", gap: 16 }}
    >
      <div
        className="smara-pulse"
        style={{
          width: "100%",
          aspectRatio: "16 / 10",
          borderRadius: 14,
          background: "var(--surface-muted)",
        }}
      />
      <div className="smara-pulse" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ width: "36%", height: 11, borderRadius: 6, background: "var(--surface-muted)" }} />
        <div style={{ width: "78%", height: 24, borderRadius: 8, background: "var(--surface-muted)" }} />
      </div>
      <div className="smara-pulse" style={{ display: "flex", flexDirection: "column", gap: 9 }}>
        <div style={{ width: "100%", height: 13, borderRadius: 6, background: "var(--surface-muted)" }} />
        <div style={{ width: "96%", height: 13, borderRadius: 6, background: "var(--surface-muted)" }} />
        <div style={{ width: "92%", height: 13, borderRadius: 6, background: "var(--surface-muted)" }} />
        <div style={{ width: "68%", height: 13, borderRadius: 6, background: "var(--surface-muted)" }} />
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, paddingTop: 6 }}>
        <Loader2 size={15} className="smara-spin" color="var(--text-subtle)" />
        <span style={{ fontSize: 13, color: "var(--text-subtle)" }}>
          {LOADING_MESSAGES[msgIndex]}
        </span>
      </div>
    </div>
  );
}

export function TodayPage({ onOpenAddWord }: { onOpenAddWord: () => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const showToast = useUiFeedbackStore((s) => s.showToast);
  const openConfirm = useUiFeedbackStore((s) => s.openConfirm);

  const [imageFailed, setImageFailed] = useState(false);
  const [addingStarter, setAddingStarter] = useState<string | null>(null);

  const { todayQuery, readyData } = useTodayReadingQuery();
  const { regenerateMutation } = useTodayMutations();

  const statsQuery = useQuery({
    queryKey: ["stats"],
    queryFn: smaraApi.getStats,
  });
  const prefsQuery = useQuery({
    queryKey: ["preferences"],
    queryFn: smaraApi.getPreferences,
  });
  const wordsQuery = useWordsQuery("all");

  const quickAddMutation = useMutation({
    mutationFn: (lemma: string) => smaraApi.addWord(lemma),
    onMutate: (lemma) => setAddingStarter(lemma),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["words"] });
      queryClient.invalidateQueries({ queryKey: ["today"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
      queryClient.invalidateQueries({ queryKey: ["exercises"] });
      showToast(`Added "${res.word.lemma}"`, "success");
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : "Could not add word.", "danger");
    },
    onSettled: () => setAddingStarter(null),
  });

  useEffect(() => {
    setImageFailed(false);
  }, [readyData?.paragraph.id, readyData?.paragraph.imageUrl]);

  const savedNormalizedSet = useMemo(() => {
    const set = new Set<string>();
    for (const w of wordsQuery.data?.words ?? []) {
      set.add(w.normalizedLemma.toLowerCase());
    }
    return set;
  }, [wordsQuery.data?.words]);

  const availableStarters = useMemo(
    () => STARTER_WORDS.filter((w) => !savedNormalizedSet.has(w)),
    [savedNormalizedSet],
  );

  const earlierIssues = useMemo(() => {
    const recent = statsQuery.data?.recentParagraphs ?? [];
    const todayId = readyData?.paragraph.id;
    return recent.filter((p) => p.id !== todayId);
  }, [statsQuery.data?.recentParagraphs, readyData?.paragraph.id]);

  const previewEarlierIssues = useMemo(() => earlierIssues.slice(0, 2), [earlierIssues]);

  const isCompleted = Boolean(readyData?.paragraph.readCompletedAt);
  const isRegenerating = regenerateMutation.isPending;

  const handleConfirmRegenerate = () => {
    if (!readyData || isRegenerating || todayQuery.isFetching) return;
    openConfirm({
      title: "weave a fresh paragraph?",
      message: isCompleted
        ? "You've already logged today's piece. Generating a new one will replace it."
        : "This will replace today's paragraph and illustration with a brand-new piece.",
      confirmLabel: "regenerate",
      onConfirm: () => regenerateMutation.mutate(readyData.paragraph.id),
    });
  };

  const dateline = formatDateline(readyData?.paragraph.localDate);
  const deliveryHour = prefsQuery.data?.preferences.deliveryHour;

  return (
    <div style={{ minHeight: "100vh", paddingBottom: 112 }}>
      {/* Editorial Masthead */}
      <header
        className="smara-container"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          paddingTop: 22,
          paddingBottom: 14,
        }}
      >
        <div style={{ width: 38 }} />

        <div style={{ textAlign: "center", display: "flex", flexDirection: "column", gap: 3 }}>
          <span
            style={{
              fontSize: 11,
              fontWeight: 500,
              color: "var(--text-subtle)",
              letterSpacing: "0.06em",
              textTransform: "lowercase",
            }}
          >
            {dateline}
          </span>
          <h1
            style={{
              margin: 0,
              fontFamily: "var(--font-serif)",
              fontSize: 31,
              lineHeight: 1.2,
              fontWeight: 400,
              letterSpacing: "-0.02em",
              color: "var(--text)",
            }}
          >
            today&apos;s reading
          </h1>
        </div>

        {readyData ? (
          <button
            type="button"
            onClick={handleConfirmRegenerate}
            disabled={isRegenerating || todayQuery.isFetching}
            aria-label="Regenerate paragraph"
            title="Weave a fresh paragraph"
            className="smara-icon-btn"
            style={{ color: "var(--text-subtle)" }}
          >
            {isRegenerating || todayQuery.isFetching ? (
              <Loader2 size={17} className="smara-spin" />
            ) : (
              <RefreshCw size={17} strokeWidth={1.75} />
            )}
          </button>
        ) : (
          <div style={{ width: 38 }} />
        )}
      </header>

      <main
        className="smara-container smara-fade-up"
        style={{ display: "flex", flexDirection: "column", gap: 22, paddingTop: 6 }}
      >
        {todayQuery.isLoading ? (
          <StorySkeletonCard />
        ) : todayQuery.error ? (
          <div
            style={{
              background: "var(--danger-soft)",
              borderRadius: 20,
              padding: 22,
              display: "flex",
              flexDirection: "column",
              gap: 10,
              color: "var(--danger)",
            }}
          >
            <strong style={{ fontSize: 15 }}>could not load today&apos;s reading</strong>
            <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5 }}>
              {todayQuery.error instanceof Error ? todayQuery.error.message : "Unknown error"}
            </p>
            <button
              type="button"
              onClick={() => void todayQuery.refetch()}
              style={{
                alignSelf: "flex-start",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                background: "var(--surface)",
                color: "var(--danger)",
                padding: "9px 16px",
                borderRadius: 999,
                fontSize: 13,
                fontWeight: 500,
              }}
            >
              <RotateCcw size={13} />
              try again
            </button>
          </div>
        ) : todayQuery.data?.status === "needs_words" ? (
          <div
            className="smara-card"
            style={{ padding: 26, display: "flex", flexDirection: "column", gap: 16 }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h2
                  style={{
                    margin: 0,
                    fontFamily: "var(--font-serif)",
                    fontSize: 25,
                    fontWeight: 400,
                  }}
                >
                  add a few words first
                </h2>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-muted)" }}>
                  {todayQuery.data.wordCount}/{todayQuery.data.minimumRequired}
                </span>
              </div>

              <div
                style={{
                  height: 6,
                  borderRadius: 3,
                  background: "var(--surface-muted)",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    height: "100%",
                    width: `${Math.min(
                      100,
                      Math.round(
                        (todayQuery.data.wordCount / Math.max(1, todayQuery.data.minimumRequired)) *
                          100,
                      ),
                    )}%`,
                    background: "var(--dock-bg)",
                    borderRadius: 3,
                    transition: "width 250ms ease",
                  }}
                />
              </div>
            </div>

            <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.58, color: "var(--text-muted)" }}>
              save {Math.max(1, todayQuery.data.minimumRequired - todayQuery.data.wordCount)} more{" "}
              {todayQuery.data.minimumRequired - todayQuery.data.wordCount === 1 ? "word" : "words"}{" "}
              and smara will weave them into a short paragraph for you each day.
            </p>

            {availableStarters.length > 0 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <span style={{ fontSize: 12, fontWeight: 500, color: "var(--text-subtle)" }}>
                  or click a starter word to add it now
                </span>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {availableStarters.slice(0, 6).map((lemma) => {
                    const isAddingThis = addingStarter === lemma;
                    return (
                      <button
                        key={lemma}
                        type="button"
                        disabled={Boolean(addingStarter)}
                        onClick={() => quickAddMutation.mutate(lemma)}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 5,
                          background: "var(--surface-muted)",
                          padding: "8px 13px",
                          borderRadius: 999,
                          fontSize: 13,
                          fontWeight: 500,
                          color: "var(--text)",
                          opacity: Boolean(addingStarter) && !isAddingThis ? 0.55 : 1,
                        }}
                      >
                        {isAddingThis ? (
                          <Loader2 size={12} className="smara-spin" />
                        ) : (
                          <Plus size={12} strokeWidth={2.2} color="var(--text-muted)" />
                        )}
                        {lemma}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <button
              type="button"
              onClick={onOpenAddWord}
              className="smara-btn-primary"
              style={{ alignSelf: "flex-start" }}
            >
              add your own word
            </button>
          </div>
        ) : readyData ? (
          <div style={{ position: "relative" }}>
            <button
              type="button"
              onClick={() => navigate("/reading")}
              disabled={isRegenerating}
              className="smara-card smara-card-interactive"
              style={{
                width: "100%",
                padding: 24,
                display: "flex",
                flexDirection: "column",
                gap: 16,
                textAlign: "left",
              }}
            >
              {readyData.paragraph.imageUrl && !imageFailed ? (
                <img
                  src={`${API_BASE_URL}${readyData.paragraph.imageUrl}`}
                  alt={`Illustration for ${readyData.paragraph.title}`}
                  onError={() => setImageFailed(true)}
                  className="smara-art"
                  style={{
                    width: "100%",
                    aspectRatio: "16 / 10",
                    borderRadius: 14,
                    objectFit: "cover",
                    display: "block",
                    background: "var(--surface-muted)",
                  }}
                />
              ) : null}

              <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%" }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <span
                    style={{
                      fontSize: 11.5,
                      fontWeight: 500,
                      color: "var(--text-subtle)",
                      letterSpacing: "0.04em",
                      textTransform: "lowercase",
                    }}
                  >
                    {readyData.paragraph.genre.replace(/_/g, " ")} ·{" "}
                    {formatReadDuration(readyData.paragraph.body)}
                  </span>

                  {isCompleted ? (
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        background: "var(--success-soft)",
                        color: "var(--success)",
                        padding: "3px 9px",
                        borderRadius: 999,
                        fontSize: 10.5,
                        fontWeight: 600,
                      }}
                    >
                      <Check size={11} />
                      read
                    </span>
                  ) : (
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                        background: "var(--surface-muted)",
                        color: "var(--text-muted)",
                        padding: "3px 9px",
                        borderRadius: 999,
                        fontSize: 10.5,
                        fontWeight: 500,
                      }}
                    >
                      <span
                        style={{
                          width: 5,
                          height: 5,
                          borderRadius: 3,
                          background: "var(--text)",
                        }}
                      />
                      unread
                    </span>
                  )}
                </div>

                <h2
                  style={{
                    margin: 0,
                    fontFamily: "var(--font-serif)",
                    fontSize: 26,
                    lineHeight: 1.25,
                    fontWeight: 400,
                    letterSpacing: "-0.02em",
                    color: "var(--text)",
                  }}
                >
                  {readyData.paragraph.title}
                </h2>
              </div>

              {/* Gradient-faded editorial excerpt */}
              <div style={{ position: "relative", maxHeight: 126, overflow: "hidden", width: "100%" }}>
                <p
                  style={{
                    margin: 0,
                    fontSize: 15.5,
                    lineHeight: 1.62,
                    color: "var(--text-muted)",
                  }}
                >
                  {readyData.paragraph.body}
                </p>
                <div
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    bottom: 0,
                    height: 48,
                    background: "linear-gradient(to bottom, rgba(255,255,255,0), rgba(255,255,255,0.95) 78%, #ffffff)",
                  }}
                />
              </div>

              {/* Footer CTA */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  width: "100%",
                  paddingTop: 2,
                }}
              >
                <span style={{ fontSize: 11.5, fontWeight: 500, color: "var(--text-subtle)", letterSpacing: "0.03em" }}>
                  {formatShortDate(readyData.paragraph.localDate)}
                </span>

                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                    background: isCompleted ? "var(--surface-muted)" : "var(--dock-bg)",
                    color: isCompleted ? "var(--text)" : "#ffffff",
                    padding: "8px 15px",
                    borderRadius: 999,
                    fontSize: 12.5,
                    fontWeight: 500,
                  }}
                >
                  {isCompleted ? "re-read" : "read"}
                  <ArrowRight size={13} strokeWidth={2} />
                </span>
              </div>
            </button>

            {isRegenerating ? (
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  borderRadius: 22,
                  background: "rgba(255, 255, 255, 0.88)",
                  backdropFilter: "blur(3px)",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 10,
                }}
              >
                <Loader2 size={20} className="smara-spin" color="var(--text)" />
                <span style={{ fontSize: 13.5, fontWeight: 500, color: "var(--text)" }}>
                  weaving a fresh piece...
                </span>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Earlier Issues Preview */}
        {previewEarlierIssues.length > 0 && readyData ? (
          <section style={{ display: "flex", flexDirection: "column", gap: 12, paddingTop: 4 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: "var(--text-subtle)" }}>
                earlier issues
              </span>
              <button
                type="button"
                onClick={() => navigate("/issues")}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  fontSize: 12,
                  fontWeight: 500,
                  color: "var(--text-muted)",
                }}
              >
                view all
                <ArrowRight size={13} />
              </button>
            </div>

            <div className="smara-issues-grid">
              {previewEarlierIssues.map((issue) => (
                <IssueTile
                  key={issue.id}
                  issue={issue}
                  onPress={() => navigate(`/reading/${issue.id}`)}
                />
              ))}
            </div>
          </section>
        ) : null}

        {/* Next Issue Schedule Footer */}
        {isCompleted && typeof deliveryHour === "number" ? (
          <p
            style={{
              margin: 0,
              fontSize: 11.5,
              color: "var(--text-subtle)",
              textAlign: "center",
            }}
          >
            next issue tomorrow at {formatDeliveryHour(deliveryHour)}
          </p>
        ) : null}
      </main>
    </div>
  );
}
