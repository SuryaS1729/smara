import type { WordWithMemory } from "@smara/core";
import { useNavigation } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import {
  ArrowUpRight,
  BookOpen,
  Clipboard as ClipboardIcon,
  Flame,
  Plus,
  X,
} from "lucide-react-native";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { HomeWordSheet } from "../components/HomeWordSheet";
import { InfiniteTickerRow, type TickerItem } from "../components/InfiniteTickerRow";
import type { WordPillTone } from "../components/WordPill";
import { useClipboardSuggestion } from "../hooks/useClipboardSuggestion";
import { useTodayReadingQuery } from "../hooks/useTodayReading";
import { useDeleteWord, useWordsQuery } from "../hooks/useWords";
import { API_BASE_URL, smaraApi } from "../lib/api";
import { authClient } from "../lib/auth-client";
import { useAddWordModal } from "../navigation/AddWordContext";
import type { MainTabScreenProps } from "../navigation/types";
import { useAppearanceStore } from "../store/useAppearanceStore";
import { makeStoryHintKey, useHomeHintsStore } from "../store/useHomeHintsStore";
import { CARD_SHADOW, PILL_SHADOW, useSmaraTheme } from "../theme";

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
  | { kind: "saved"; word: WordWithMemory; tone: WordPillTone }
  | { kind: "suggestion"; lemma: string; tone: WordPillTone };

function getWordPillTone(): WordPillTone {
  return "default";
}

function EdgeFade({ side, bg }: { side: "left" | "right"; bg: string }) {
  const gradId = `edge-fade-${side}`;
  return (
    <View
      pointerEvents="none"
      style={[
        styles.edgeFade,
        side === "left" ? styles.edgeFadeLeft : styles.edgeFadeRight,
      ]}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop
              offset="0%"
              stopColor={bg}
              stopOpacity={side === "left" ? "1" : "0"}
            />
            <Stop
              offset="100%"
              stopColor={bg}
              stopOpacity={side === "left" ? "0" : "1"}
            />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${gradId})`} />
      </Svg>
    </View>
  );
}

export function HomeScreen() {
  const theme = useSmaraTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<MainTabScreenProps<"Home">["navigation"]>();
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();
  const { openAddWord } = useAddWordModal();
  const blackAndWhite = useAppearanceStore((s) => s.blackAndWhite);
  const seenStoryKey = useHomeHintsStore((s) => s.seenStoryKey);
  const markStorySeen = useHomeHintsStore((s) => s.markStorySeen);

  const [selectedWord, setSelectedWord] = useState<WordWithMemory | null>(null);
  const [wordSheetOpen, setWordSheetOpen] = useState(false);
  const [addingWord, setAddingWord] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState(false);
  const [thumbFailed, setThumbFailed] = useState(false);
  const [manualRefreshing, setManualRefreshing] = useState(false);

  const avatarUri = !avatarError ? session?.user?.image ?? null : null;
  const avatarInitial = (
    session?.user?.name?.trim()?.[0] ??
    session?.user?.email?.trim()?.[0] ??
    "S"
  ).toUpperCase();

  const wordsQuery = useWordsQuery("all");
  const { todayQuery, readyData, imageHeaders } = useTodayReadingQuery();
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

  const {
    candidate: clipboardWord,
    dismiss: dismissClipboard,
    clearAfterAdd: clearClipboardAfterAdd,
    refreshClipboard,
  } = useClipboardSuggestion(savedNormalizedSet);

  const quickAddMutation = useMutation({
    mutationFn: (lemma: string) => smaraApi.addWord(lemma),
    onMutate: (lemma) => setAddingWord(lemma),
    onSuccess: (_res, lemma) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      clearClipboardAfterAdd(lemma);
      queryClient.invalidateQueries({ queryKey: ["words"] });
      queryClient.invalidateQueries({ queryKey: ["today"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
      queryClient.invalidateQueries({ queryKey: ["exercises"] });
    },
    onError: (err) => {
      Alert.alert(
        "Could not add word",
        err instanceof Error ? err.message : "Please try again.",
      );
    },
    onSettled: () => setAddingWord(null),
  });

  const { confirmDelete } = useDeleteWord({
    onSuccess: () => setWordSheetOpen(false),
  });

  const { row1Items, row2Items, itemMap } = useMemo(() => {
    const activePool: PillItem[] = [];
    const consolidatedPool: PillItem[] = [];

    const recentWords = [...savedWords].sort((a, b) => b.createdAt - a.createdAt);
    for (let i = 0; i < Math.min(recentWords.length, 24); i++) {
      const w = recentWords[i]!;
      const pill: PillItem = { kind: "saved", word: w, tone: getWordPillTone() };
      if (i % 2 === 0) activePool.push(pill);
      else consolidatedPool.push(pill);
    }

    // Pad with starter suggestions if user has fewer than 12 saved words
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
        lemma: unusedSuggestions[suggestionIdx++],
        tone: "suggestion",
      });
    }
    while (
      activePool.length < 6 &&
      suggestionIdx < unusedSuggestions.length &&
      savedWords.length < 12
    ) {
      activePool.push({
        kind: "suggestion",
        lemma: unusedSuggestions[suggestionIdx++],
        tone: "suggestion",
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
        tone: pill.tone,
      };
    };

    const r1 = activePool.map(toTickerItem);
    const r2 = consolidatedPool.map(toTickerItem);

    return { row1Items: r1, row2Items: r2, itemMap: map };
  }, [savedWords, savedNormalizedSet, addingWord]);

  const activeWord = useMemo(() => {
    if (!selectedWord) return null;
    return savedWords.find((w) => w.id === selectedWord.id) ?? selectedWord;
  }, [selectedWord, savedWords]);

  const handleTickerPress = (tickerItem: TickerItem) => {
    const item = itemMap.get(tickerItem.key);
    if (!item) return;

    Haptics.selectionAsync().catch(() => {});
    if (item.kind === "saved") {
      setSelectedWord(item.word);
      setWordSheetOpen(true);
      return;
    }
    if (addingWord) return;
    Alert.alert(
      `add "${item.lemma}"?`,
      "Save this word to your vault so it appears in your daily reading.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Add", onPress: () => quickAddMutation.mutate(item.lemma) },
      ],
    );
  };

  const handleRefresh = () => {
    setManualRefreshing(true);
    void Promise.allSettled([
      wordsQuery.refetch(),
      todayQuery.refetch(),
      statsQuery.refetch(),
      refreshClipboard(),
    ]).finally(() => setManualRefreshing(false));
  };

  const stats = statsQuery.data;

  const isAddingClipboard = Boolean(clipboardWord && addingWord === clipboardWord);

  const currentStoryKey = readyData
    ? makeStoryHintKey(readyData.paragraph.id, readyData.paragraph.createdAt)
    : null;
  const showReadingHint = Boolean(
    readyData &&
      !readyData.paragraph.readCompletedAt &&
      currentStoryKey !== seenStoryKey,
  );
  const showNeedsWordsHint = todayQuery.data?.status === "needs_words";
  const showRitualStrip = showReadingHint || showNeedsWordsHint;

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.bg,
        paddingTop: insets.top,
        paddingLeft: insets.left,
        paddingRight: insets.right,
      }}
    >
      {/* Top Bar: Quiet Streak on left, Avatar on right */}
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          paddingHorizontal: 22,
          paddingTop: 10,
          paddingBottom: 6,
        }}
      >
        {stats ? (
          <Pressable
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              navigation.navigate("Progress");
            }}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="View reading streak and progress"
            style={({ pressed }) => [
              {
                height: 34,
                paddingHorizontal: 13,
                borderRadius: 17,
                backgroundColor: theme.surface,
                borderWidth: 1,
                borderColor: "rgba(0, 0, 0, 0.05)",
                flexDirection: "row",
                alignItems: "center",
                gap: 5,
                opacity: pressed ? 0.72 : 1,
                transform: [{ scale: pressed ? 0.97 : 1 }],
              },
              PILL_SHADOW,
            ]}
          >
            <Flame size={13} strokeWidth={1.9} color={theme.textMuted} />
            <Text
              style={{
                fontFamily: theme.sansMedium,
                fontSize: 12,
                color: theme.text,
              }}
            >
              {stats.streakCount}d
            </Text>
          </Pressable>
        ) : (
          <View style={{ height: 34 }} />
        )}

        <Pressable
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            navigation.navigate("Progress");
          }}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Progress and settings"
          style={({ pressed }) => [
            {
              width: 34,
              height: 34,
              borderRadius: 10,
              backgroundColor: theme.surfaceMuted,
              borderWidth: 1,
              borderColor: "rgba(0, 0, 0, 0.06)",
              alignItems: "center",
              justifyContent: "center",
              overflow: "hidden",
              opacity: pressed ? 0.72 : 1,
              transform: [{ rotate: "-15deg" }, { scale: pressed ? 0.95 : 1 }],
            },
            PILL_SHADOW,
          ]}
        >
          {avatarUri ? (
            <Image
              source={{ uri: avatarUri }}
              onError={() => setAvatarError(true)}
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                ...(blackAndWhite ? { filter: [{ grayscale: 1 }] } : {}),
              }}
            />
          ) : (
            <Text
              style={{
                fontFamily: theme.sansSemiBold,
                fontSize: 13,
                color: theme.textMuted,
              }}
            >
              {avatarInitial}
            </Text>
          )}
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "space-between",
          paddingTop: 22,
          paddingBottom: Math.max(insets.bottom, 16) + 92,
          gap: 28,
        }}
        refreshControl={
          <RefreshControl
            refreshing={manualRefreshing}
            onRefresh={handleRefresh}
            tintColor={theme.textMuted}
          />
        }
      >
        {/* Centerpiece: Headline, optional Clipboard Nudge, and FSRS-aware Infinity Ticker */}
        <View style={{ flex: 1, justifyContent: "center" }}>
          <View style={{ paddingHorizontal: 28, alignItems: "center", marginBottom: 34 }}>
            <Text
              style={{
                fontFamily: theme.serifFont,
                fontSize: 33,
                lineHeight: 42,
                letterSpacing: -0.4,
                color: theme.text,
                textAlign: "center",
              }}
            >
              what did you learn today?
            </Text>

            {clipboardWord ? (
              <View
                style={[
                  {
                    marginTop: 16,
                    flexDirection: "row",
                    alignItems: "center",
                    backgroundColor: theme.surface,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: "rgba(0, 0, 0, 0.06)",
                    paddingLeft: 13,
                    paddingRight: 6,
                    paddingVertical: 6,
                    gap: 8,
                    maxWidth: "100%",
                  },
                  PILL_SHADOW,
                ]}
              >
                <Pressable
                  onPress={() => {
                    if (addingWord) return;
                    Haptics.selectionAsync().catch(() => {});
                    quickAddMutation.mutate(clipboardWord);
                  }}
                  disabled={Boolean(addingWord)}
                  accessibilityRole="button"
                  accessibilityLabel={`Save ${clipboardWord} from clipboard`}
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 7,
                    flexShrink: 1,
                    opacity: pressed ? 0.65 : 1,
                  })}
                >
                  {isAddingClipboard ? (
                    <ActivityIndicator size="small" color={theme.textMuted} />
                  ) : (
                    <ClipboardIcon size={13} strokeWidth={1.9} color={theme.textMuted} />
                  )}
                  <Text
                    numberOfLines={1}
                    style={{
                      fontFamily: theme.sansRegular,
                      fontSize: 12.5,
                      color: theme.textMuted,
                      flexShrink: 1,
                    }}
                  >
                    save{" "}
                    <Text style={{ fontFamily: theme.sansSemiBold, color: theme.text }}>
                      “{clipboardWord}”
                    </Text>{" "}
                    from clipboard?
                  </Text>
                  <View
                    style={{
                      backgroundColor: theme.dockBg,
                      paddingHorizontal: 9,
                      paddingVertical: 4,
                      borderRadius: 999,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: theme.sansMedium,
                        fontSize: 11,
                        color: "#FFFFFF",
                      }}
                    >
                      {isAddingClipboard ? "saving" : "add"}
                    </Text>
                  </View>
                </Pressable>

                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    dismissClipboard();
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss clipboard suggestion"
                  style={({ pressed }) => ({
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: pressed ? 0.5 : 1,
                  })}
                >
                  <X size={13} color={theme.textSubtle} />
                </Pressable>
              </View>
            ) : null}
          </View>

          {wordsQuery.isLoading ? (
            <View style={{ height: 132, alignItems: "center", justifyContent: "center" }}>
              <ActivityIndicator size="small" color={theme.textSubtle} />
            </View>
          ) : (
            <View style={{ position: "relative", gap: 4 }}>
              {row1Items.length > 0 ? (
                <InfiniteTickerRow
                  items={row1Items}
                  duration={42000}
                  onPressItem={handleTickerPress}
                />
              ) : null}
              {row2Items.length > 0 ? (
                <InfiniteTickerRow
                  items={row2Items}
                  duration={36000}
                  reverse
                  onPressItem={handleTickerPress}
                />
              ) : null}
              <EdgeFade side="left" bg={theme.bg} />
              <EdgeFade side="right" bg={theme.bg} />
            </View>
          )}

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              marginTop: 22,
              minHeight: 24,
            }}
          >
            {savedWords.length > 0 ? (
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  navigation.navigate("Vault");
                }}
                hitSlop={10}
                style={({ pressed }) => ({ opacity: pressed ? 0.55 : 1 })}
              >
                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 11.5,
                    color: theme.textSubtle,
                    textDecorationLine: "underline",
                  }}
                >
                  view all {savedWords.length}{" "}
                  {savedWords.length === 1 ? "word" : "words"}
                </Text>
              </Pressable>
            ) : (
              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  fontSize: 13,
                  color: theme.textSubtle,
                }}
              >
                tap + below or any word above to start
              </Text>
            )}
          </View>
        </View>

        {/* Today's Ritual Strip */}
        {showRitualStrip ? (
          <View style={{ paddingHorizontal: 22, gap: 10 }}>
            {showReadingHint && readyData && currentStoryKey ? (
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  markStorySeen(currentStoryKey);
                  navigation.navigate("Reading");
                }}
                accessibilityRole="button"
                accessibilityLabel={`Open today's reading: ${readyData.paragraph.title}`}
                style={({ pressed }) => [
                  {
                    backgroundColor: theme.surface,
                    borderRadius: 18,
                    borderWidth: 1,
                    borderColor: "rgba(0, 0, 0, 0.04)",
                    padding: 12,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 13,
                    opacity: pressed ? 0.92 : 1,
                    transform: [{ scale: pressed ? 0.985 : 1 }],
                  },
                  CARD_SHADOW,
                ]}
              >
                {readyData.paragraph.imageUrl && !thumbFailed && imageHeaders ? (
                  <Image
                    source={{
                      uri: `${API_BASE_URL}${readyData.paragraph.imageUrl}`,
                      headers: imageHeaders,
                    }}
                    onError={() => setThumbFailed(true)}
                    resizeMode="cover"
                    style={{
                      width: 54,
                      height: 54,
                      borderRadius: 12,
                      backgroundColor: theme.surfaceMuted,
                      ...(blackAndWhite ? { filter: [{ grayscale: 1 }] } : {}),
                    }}
                  />
                ) : (
                  <View
                    style={{
                      width: 54,
                      height: 54,
                      borderRadius: 12,
                      backgroundColor: theme.surfaceMuted,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <BookOpen size={19} strokeWidth={1.75} color={theme.textMuted} />
                  </View>
                )}

                <View style={{ flex: 1, gap: 3 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <View
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: 3,
                        backgroundColor: theme.accent,
                      }}
                    />
                    <Text
                      style={{
                        fontFamily: theme.sansMedium,
                        fontSize: 11,
                        letterSpacing: 0.4,
                        color: theme.textSubtle,
                      }}
                    >
                      today&apos;s reading
                    </Text>
                  </View>
                  <Text
                    numberOfLines={1}
                    style={{
                      fontFamily: theme.serifFont,
                      fontSize: 17.5,
                      lineHeight: 22,
                      color: theme.text,
                      letterSpacing: -0.2,
                    }}
                  >
                    {readyData.paragraph.title}
                  </Text>
                </View>

                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 15,
                    backgroundColor: theme.surfaceMuted,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <ArrowUpRight size={15} strokeWidth={1.9} color={theme.text} />
                </View>
              </Pressable>
            ) : showNeedsWordsHint && todayQuery.data?.status === "needs_words" ? (
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  openAddWord();
                }}
                accessibilityRole="button"
                accessibilityLabel="Add words to unlock today's reading"
                style={({ pressed }) => [
                  {
                    backgroundColor: theme.surface,
                    borderRadius: 18,
                    borderWidth: 1,
                    borderColor: "rgba(0, 0, 0, 0.04)",
                    paddingHorizontal: 15,
                    paddingVertical: 13,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    opacity: pressed ? 0.9 : 1,
                  },
                  CARD_SHADOW,
                ]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text
                    style={{
                      fontFamily: theme.serifFont,
                      fontSize: 16.5,
                      color: theme.text,
                    }}
                  >
                    unlock today&apos;s reading
                  </Text>
                  <Text
                    style={{
                      fontFamily: theme.sansRegular,
                      fontSize: 12.5,
                      color: theme.textSubtle,
                    }}
                  >
                    save {Math.max(1, todayQuery.data.minimumRequired - todayQuery.data.wordCount)}{" "}
                    more{" "}
                    {todayQuery.data.minimumRequired - todayQuery.data.wordCount === 1
                      ? "word"
                      : "words"}{" "}
                    ({todayQuery.data.wordCount}/{todayQuery.data.minimumRequired})
                  </Text>
                </View>
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 15,
                    backgroundColor: theme.dockBg,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Plus size={15} strokeWidth={2.2} color="#FFFFFF" />
                </View>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      <HomeWordSheet
        visible={wordSheetOpen}
        word={activeWord}
        onClose={() => setWordSheetOpen(false)}
        onClosed={() => setSelectedWord(null)}
        onDelete={confirmDelete}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  edgeFade: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 30,
  },
  edgeFadeLeft: {
    left: 0,
  },
  edgeFadeRight: {
    right: 0,
  },
});
