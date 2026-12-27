import type { WordWithMemory } from "@smara/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, BookOpen, Flame, Loader2, Plus } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { HomeWordModal } from "../components/HomeWordModal";
import { InfiniteTickerRow, type TickerItem } from "../components/InfiniteTickerRow";
import { useTodayReadingQuery } from "../hooks/useTodayReading";
import { useDeleteWord, useWordsQuery } from "../hooks/useWords";
import { API_BASE_URL, smaraApi } from "../lib/api";
import { authClient } from "../lib/auth-client";
import { makeStoryHintKey, useHomeHintsStore } from "../store/useHomeHintsStore";
import { useUiFeedbackStore } from "../store/useToastStore";

const STARTER_SUGGESTIONS = [
  "pulchritudinous",
  "panacea",
  "lissome",
  "perspicacious",
  "epiphany",
  "aubade",
  "opulent",
  "gossamer",
  "sonder",
  "halcyon",
  "mellifluous",
  "petrichor",
];

type PillItem =
  | { kind: "saved"; word: WordWithMemory }
  | { kind: "suggestion"; lemma: string };

export function HomePage({ onOpenAddWord }: { onOpenAddWord: () => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();
  const seenStoryKey = useHomeHintsStore((s) => s.seenStoryKey);
  const markStorySeen = useHomeHintsStore((s) => s.markStorySeen);
  const showToast = useUiFeedbackStore((s) => s.showToast);
  const openConfirm = useUiFeedbackStore((s) => s.openConfirm);

  const [selectedWord, setSelectedWord] = useState<WordWithMemory | null>(null);
  const [addingWord, setAddingWord] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState(false);
  const [thumbFailed, setThumbFailed] = useState(false);

  const avatarUri = !avatarError ? (session?.user?.image ?? null) : null;
  const avatarInitial = (
    session?.user?.name?.trim()?.[0] ??
    session?.user?.email?.trim()?.[0] ??
    "S"
  ).toUpperCase();

  const wordsQuery = useWordsQuery("all");
  const { todayQuery, readyData } = useTodayReadingQuery();
  const statsQuery = useQuery({
    queryKey: ["stats"],
    queryFn: smaraApi.getStats,
  });

  useEffect(() => {
    setThumbFailed(false);
  }, [readyData?.paragraph.id, readyData?.paragraph.imageUrl]);

  const savedWords = wordsQuery.data?.words ?? [];
  const savedNormalizedSet = useMemo(
    () => new Set(savedWords.map((w) => w.normalizedLemma)),
    [savedWords],
  );

  const quickAddMutation = useMutation({
    mutationFn: (lemma: string) => smaraApi.addWord(lemma),
    onMutate: (lemma) => setAddingWord(lemma),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["words"] });
      queryClient.invalidateQueries({ queryKey: ["today"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
      queryClient.invalidateQueries({ queryKey: ["exercises"] });
      showToast(`Added "${res.word.lemma}" to your vault`, "success");
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : "Could not add word.", "danger");
    },
    onSettled: () => setAddingWord(null),
  });

  const { confirmDelete } = useDeleteWord({
    onSuccess: () => setSelectedWord(null),
  });

  const { row1Items, row2Items, itemMap } = useMemo(() => {
    const activePool: PillItem[] = [];
    const consolidatedPool: PillItem[] = [];

    const recentWords = [...savedWords].sort((a, b) => b.createdAt - a.createdAt);
    for (let i = 0; i < Math.min(recentWords.length, 24); i++) {
      const w = recentWords[i]!;
      const pill: PillItem = { kind: "saved", word: w };
      if (i % 2 === 0) activePool.push(pill);
      else consolidatedPool.push(pill);
    }

    const unusedSuggestions = STARTER_SUGGESTIONS.filter(
      (lemma) => !savedNormalizedSet.has(lemma),
    );
    let suggestionIdx = 0;
    while (
      consolidatedPool.length < 6 &&
      suggestionIdx < unusedSuggestions.length &&
      savedWords.length < 12
    ) {
      consolidatedPool.push({
        kind: "suggestion",
        lemma: unusedSuggestions[suggestionIdx++]!,
      });
    }
    while (
      activePool.length < 6 &&
      suggestionIdx < unusedSuggestions.length &&
      savedWords.length < 12
    ) {
      activePool.push({
        kind: "suggestion",
        lemma: unusedSuggestions[suggestionIdx++]!,
      });
    }

    const map = new Map<string, PillItem>();
    const toTickerItem = (pill: PillItem): TickerItem => {
      const key = pill.kind === "saved" ? pill.word.id : `s-${pill.lemma}`;
      const label =
        pill.kind === "saved"
          ? pill.word.lemma.toLowerCase()
          : addingWord === pill.lemma
            ? `adding ${pill.lemma}...`
            : pill.lemma;
      map.set(key, pill);
      return {
        key,
        label,
        muted: pill.kind === "suggestion",
      };
    };

    return {
      row1Items: activePool.map(toTickerItem),
      row2Items: consolidatedPool.map(toTickerItem),
      itemMap: map,
    };
  }, [savedWords, savedNormalizedSet, addingWord]);

  const activeWord = useMemo(() => {
    if (!selectedWord) return null;
    return savedWords.find((w) => w.id === selectedWord.id) ?? selectedWord;
  }, [selectedWord, savedWords]);

  const handleTickerPress = (tickerItem: TickerItem) => {
    const item = itemMap.get(tickerItem.key);
    if (!item) return;

    if (item.kind === "saved") {
      setSelectedWord(item.word);
      return;
    }
    if (addingWord) return;
    openConfirm({
      title: `add "${item.lemma}"?`,
      message: "Save this word to your vault so it appears in your daily reading.",
      confirmLabel: "add word",
      onConfirm: () => quickAddMutation.mutate(item.lemma),
    });
  };

  const stats = statsQuery.data;
  const currentStoryKey = readyData
    ? makeStoryHintKey(readyData.paragraph.id, readyData.paragraph.createdAt)
    : null;
  const showReadingHint = Boolean(
    readyData && !readyData.paragraph.readCompletedAt && currentStoryKey !== seenStoryKey,
  );
  const showNeedsWordsHint = todayQuery.data?.status === "needs_words";
  const showRitualStrip = showReadingHint || showNeedsWordsHint;

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        paddingBottom: 108,
      }}
    >
      {/* Top Bar: Quiet Streak on left, Tilted Avatar on right */}
      <header
        className="smara-container smara-container--wide"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          paddingTop: 22,
          paddingBottom: 10,
        }}
      >
        {stats ? (
          <button
            type="button"
            onClick={() => navigate("/progress")}
            aria-label="View reading streak and progress"
            style={{
              height: 36,
              padding: "0 14px",
              borderRadius: 999,
              background: "var(--surface)",
              border: "1px solid rgba(0, 0, 0, 0.055)",
              boxShadow: "var(--shadow-pill)",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontSize: 12.5,
              fontWeight: 500,
              color: "var(--text)",
              transition: "transform 140ms ease",
            }}
          >
            <Flame size={14} strokeWidth={1.9} color="var(--text-muted)" />
            <span>{stats.streakCount}d</span>
          </button>
        ) : (
          <div style={{ height: 36 }} />
        )}

        <button
          type="button"
          onClick={() => navigate("/progress")}
          aria-label="Progress and settings"
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            background: "var(--surface-muted)",
            border: "1px solid rgba(0, 0, 0, 0.06)",
            boxShadow: "var(--shadow-pill)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
            transform: "rotate(-15deg)",
            transition: "transform 180ms ease",
          }}
        >
          {avatarUri ? (
            <img
              src={avatarUri}
              alt="Profile"
              onError={() => setAvatarError(true)}
              className="smara-art"
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          ) : (
            <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-muted)" }}>
              {avatarInitial}
            </span>
          )}
        </button>
      </header>

      {/* Centerpiece */}
      <main
        className="smara-fade-up"
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: 32,
          paddingTop: 24,
          paddingBottom: 24,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          <h1
            className="smara-container"
            style={{
              margin: "0 0 36px",
              fontFamily: "var(--font-serif)",
              fontSize: "clamp(32px, 5vw, 44px)",
              lineHeight: 1.2,
              fontWeight: 400,
              letterSpacing: "-0.025em",
              color: "var(--text)",
              textAlign: "center",
            }}
          >
            what did you learn today?
          </h1>

          {wordsQuery.isLoading ? (
            <div style={{ height: 120, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Loader2 size={20} className="smara-spin" color="var(--text-subtle)" />
            </div>
          ) : (
            <div
              style={{
                width: "100%",
                maxWidth: 960,
                display: "flex",
                flexDirection: "column",
                gap: 6,
              }}
            >
              {row1Items.length > 0 ? (
                <InfiniteTickerRow
                  items={row1Items}
                  durationSec={44}
                  onPressItem={handleTickerPress}
                />
              ) : null}
              {row2Items.length > 0 ? (
                <InfiniteTickerRow
                  items={row2Items}
                  durationSec={38}
                  reverse
                  onPressItem={handleTickerPress}
                />
              ) : null}
            </div>
          )}

          <div
            style={{
              marginTop: 26,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
              minHeight: 24,
            }}
          >
            {savedWords.length > 0 ? (
              <button
                type="button"
                onClick={() => navigate("/vault")}
                style={{
                  fontSize: 12.5,
                  color: "var(--text-subtle)",
                  textDecoration: "underline",
                  textUnderlineOffset: 3,
                }}
              >
                view all {savedWords.length} {savedWords.length === 1 ? "word" : "words"}
              </button>
            ) : (
              <span style={{ fontSize: 13.5, color: "var(--text-subtle)" }}>
                tap + below (or ⌘K) or any word above to start
              </span>
            )}
          </div>
        </div>

        {/* Today's Ritual Strip */}
        {showRitualStrip ? (
          <div className="smara-container" style={{ maxWidth: 540 }}>
            {showReadingHint && readyData && currentStoryKey ? (
              <button
                type="button"
                onClick={() => {
                  markStorySeen(currentStoryKey);
                  navigate("/reading");
                }}
                className="smara-card smara-card-interactive"
                style={{
                  width: "100%",
                  borderRadius: 18,
                  padding: 13,
                  display: "flex",
                  alignItems: "center",
                  gap: 14,
                  textAlign: "left",
                }}
              >
                {readyData.paragraph.imageUrl && !thumbFailed ? (
                  <img
                    src={`${API_BASE_URL}${readyData.paragraph.imageUrl}`}
                    alt={readyData.paragraph.title}
                    onError={() => setThumbFailed(true)}
                    className="smara-art"
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: 12,
                      objectFit: "cover",
                      background: "var(--surface-muted)",
                      flexShrink: 0,
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: 12,
                      background: "var(--surface-muted)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <BookOpen size={19} strokeWidth={1.75} color="var(--text-muted)" />
                  </div>
                )}

                <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: 3,
                        background: "var(--accent)",
                      }}
                    />
                    <span style={{ fontSize: 11, fontWeight: 500, letterSpacing: "0.04em", color: "var(--text-subtle)" }}>
                      today&apos;s reading
                    </span>
                  </div>
                  <span
                    style={{
                      fontFamily: "var(--font-serif)",
                      fontSize: 18,
                      lineHeight: 1.25,
                      color: "var(--text)",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {readyData.paragraph.title}
                  </span>
                </div>

                <div
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 16,
                    background: "var(--surface-muted)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <ArrowUpRight size={15} strokeWidth={1.9} color="var(--text)" />
                </div>
              </button>
            ) : showNeedsWordsHint && todayQuery.data?.status === "needs_words" ? (
              <button
                type="button"
                onClick={onOpenAddWord}
                className="smara-card smara-card-interactive"
                style={{
                  width: "100%",
                  borderRadius: 18,
                  padding: "14px 16px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  textAlign: "left",
                }}
              >
                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <span style={{ fontFamily: "var(--font-serif)", fontSize: 17, color: "var(--text)" }}>
                    unlock today&apos;s reading
                  </span>
                  <span style={{ fontSize: 12.5, color: "var(--text-subtle)" }}>
                    save {Math.max(1, todayQuery.data.minimumRequired - todayQuery.data.wordCount)} more{" "}
                    {todayQuery.data.minimumRequired - todayQuery.data.wordCount === 1 ? "word" : "words"} (
                    {todayQuery.data.wordCount}/{todayQuery.data.minimumRequired})
                  </span>
                </div>
                <div
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 16,
                    background: "var(--dock-bg)",
                    color: "#ffffff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <Plus size={15} strokeWidth={2.2} />
                </div>
              </button>
            ) : null}
          </div>
        ) : null}
      </main>

      <HomeWordModal
        visible={activeWord !== null}
        word={activeWord}
        onClose={() => setSelectedWord(null)}
        onDelete={confirmDelete}
        onPractice={(w) => navigate(`/practice?wordId=${encodeURIComponent(w.id)}`)}
      />
    </div>
  );
}
