import { useIsFocused, useNavigation, useRoute } from "@react-navigation/native";
import * as Haptics from "expo-haptics";
import {
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  Flame,
  Share2,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
} from "lucide-react-native";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  Share,
  Text,
  View,
} from "react-native";
import Animated, {
  Extrapolation,
  FadeInDown,
  interpolate,
  SharedTransitionBoundary,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ParagraphBody } from "../components/ParagraphBody";
import { ReaderSettingsSheet } from "../components/ReaderSettingsSheet";
import {
  SaveWordSheet,
  type TappedWordCandidate,
} from "../components/SaveWordSheet";
import { WordPeekSheet } from "../components/WordPeekSheet";
import {
  STORY_IMAGE_TRANSITION,
  storyImageTag,
  useParagraphReadingQuery,
  useTodayMutations,
} from "../hooks/useTodayReading";
import { useWordsQuery } from "../hooks/useWords";
import { API_BASE_URL, type TodayTargetWord } from "../lib/api";
import {
  speakSentences,
  splitIntoSentences,
  stopSpeech,
} from "../lib/speech";
import type { RootStackProps } from "../navigation/types";
import { useAppearanceStore } from "../store/useAppearanceStore";
import { makeStoryHintKey, useHomeHintsStore } from "../store/useHomeHintsStore";
import { CARD_SHADOW, useSmaraTheme } from "../theme";

const SHORT_MONTHS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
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
    const secs = Math.max(25, Math.round((words / 200) * 60 / 5) * 5);
    return `~${secs}s read`;
  }
  const mins = Math.max(1, Math.round(words / 200));
  return `${mins} min read`;
}

export function ReadingScreen() {
  const theme = useSmaraTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<RootStackProps<"Reading">["navigation"]>();
  const route = useRoute<RootStackProps<"Reading">["route"]>();
  const paragraphIdParam = route.params?.paragraphId;
  const isFocused = useIsFocused();

  const blackAndWhite = useAppearanceStore((s) => s.blackAndWhite);
  const readerFontSize = useAppearanceStore((s) => s.readerFontSize);
  const readerFontFamily = useAppearanceStore((s) => s.readerFontFamily);
  const stealthHighlights = useAppearanceStore((s) => s.stealthHighlights);
  const toggleStealthHighlights = useAppearanceStore((s) => s.toggleStealthHighlights);
  const narrationRate = useAppearanceStore((s) => s.narrationRate);
  const markStorySeen = useHomeHintsStore((s) => s.markStorySeen);

  const [peekedWordId, setPeekedWordId] = useState<string | null>(null);
  const [peekSheetOpen, setPeekSheetOpen] = useState(false);
  const [saveCandidate, setSaveCandidate] = useState<TappedWordCandidate | null>(null);
  const [saveSheetOpen, setSaveSheetOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [activeSentenceIndex, setActiveSentenceIndex] = useState<number | null>(null);
  const [completedStreak, setCompletedStreak] = useState<number | null>(null);

  const cancelSpeechRef = useRef<(() => void) | null>(null);
  const scrollY = useSharedValue(0);
  const imageOpacity = useSharedValue(0);

  const { isLoading, isArchive, readyData, imageHeaders } =
    useParagraphReadingQuery(paragraphIdParam);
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
    imageOpacity.value = isArchive ? 0 : 1;
    setCompletedStreak(null);
    stopNarration();
  }, [readyData?.paragraph.id, readyData?.paragraph.imageUrl, isArchive, imageOpacity, stopNarration]);

  useEffect(() => {
    if (!readyData?.paragraph || isArchive) return;
    markStorySeen(makeStoryHintKey(readyData.paragraph.id, readyData.paragraph.createdAt));
  }, [readyData?.paragraph, isArchive, markStorySeen]);

  useEffect(() => {
    if (!isFocused) {
      stopNarration();
    }
  }, [isFocused, stopNarration]);

  useEffect(() => {
    return () => {
      stopNarration();
    };
  }, [stopNarration]);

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
    Haptics.selectionAsync().catch(() => {});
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
    Haptics.selectionAsync().catch(() => {});
    setPeekedWordId(word.id);
    setPeekSheetOpen(true);

    // Only log a peek lapse while the reading is still in progress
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
    if (Platform.OS === "android") {
      Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Long_Press).catch(() =>
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}),
      );
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
    setSaveCandidate({ word, sentenceContext });
    setSaveSheetOpen(true);
  };

  const handleCompleteReading = () => {
    if (!readyData || completeMutation.isPending) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    completeMutation.mutate(
      { paragraphId: readyData.paragraph.id },
      {
        onSuccess: (res) => {
          if (typeof res.streakCount === "number") {
            setCompletedStreak(res.streakCount);
          }
        },
      },
    );
  };

  const handleFeedback = (nextLiked: -1 | 0 | 1) => {
    if (!readyData) return;
    Haptics.selectionAsync().catch(() => {});
    completeMutation.mutate({
      paragraphId: readyData.paragraph.id,
      userLiked: nextLiked,
    });
  };

  const handleShare = async () => {
    if (!readyData) return;
    Haptics.selectionAsync().catch(() => {});
    const { title, body } = readyData.paragraph;
    try {
      await Share.share({
        title,
        message: `${title}\n\n${body}\n\n— read on smara`,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = event.contentOffset.y;
    },
  });

  const stickyTitleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [150, 220], [0, 1], Extrapolation.CLAMP),
    transform: [
      {
        translateY: interpolate(scrollY.value, [150, 220], [6, 0], Extrapolation.CLAMP),
      },
    ],
  }));

  const headerBorderStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [8, 36], [0, 1], Extrapolation.CLAMP),
  }));

  const heroImageAnimatedStyle = useAnimatedStyle(() => ({
    opacity: imageOpacity.value,
  }));

  return (
    <SharedTransitionBoundary isActive={isFocused && !isArchive}>
      <View
        style={{
          flex: 1,
          backgroundColor: theme.bg,
          paddingTop: insets.top,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        }}
      >
        {/* Minimal Editorial Top Bar */}
        <View style={{ position: "relative" }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingHorizontal: 16,
              paddingTop: 6,
              paddingBottom: 8,
              minHeight: 48,
              gap: 8,
            }}
          >
            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                stopNarration();
                navigation.goBack();
              }}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Back"
              style={({ pressed }) => ({
                width: 36,
                height: 36,
                borderRadius: 18,
                alignItems: "center",
                justifyContent: "center",
                opacity: pressed ? 0.55 : 1,
              })}
            >
              <ArrowLeft size={20} strokeWidth={1.75} color={theme.textMuted} />
            </Pressable>

            <Animated.Text
              numberOfLines={1}
              style={[
                {
                  flex: 1,
                  fontFamily: theme.serifFont,
                  fontSize: 17,
                  color: theme.text,
                  textAlign: "center",
                },
                stickyTitleStyle,
              ]}
            >
              {readyData?.paragraph.title ?? ""}
            </Animated.Text>

            {readyData ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <Pressable
                  onPress={handleToggleNarration}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={isNarrating ? "Stop reading aloud" : "Listen to paragraph"}
                  style={({ pressed }) => ({
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: isNarrating ? theme.dockBg : "transparent",
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: pressed ? 0.6 : 1,
                  })}
                >
                  {isNarrating ? (
                    <Square size={12} fill="#FFFFFF" color="#FFFFFF" />
                  ) : (
                    <Volume2 size={17} strokeWidth={1.75} color={theme.textMuted} />
                  )}
                </Pressable>

                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    toggleStealthHighlights();
                  }}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityState={{ selected: stealthHighlights }}
                  accessibilityLabel={
                    stealthHighlights
                      ? "Show target word highlights"
                      : "Hide target word highlights"
                  }
                  style={({ pressed }) => ({
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: stealthHighlights ? theme.surfaceMuted : "transparent",
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: pressed ? 0.6 : 1,
                  })}
                >
                  {stealthHighlights ? (
                    <EyeOff size={17} strokeWidth={1.75} color={theme.text} />
                  ) : (
                    <Eye size={17} strokeWidth={1.75} color={theme.textMuted} />
                  )}
                </Pressable>

                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setSettingsOpen(true);
                  }}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel="Reading display settings"
                  style={({ pressed }) => ({
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: pressed ? 0.6 : 1,
                  })}
                >
                  <Text
                    style={{
                      fontFamily: theme.serifFont,
                      fontSize: 15,
                      color: theme.textMuted,
                    }}
                  >
                    Aa
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handleShare}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel="Share paragraph"
                  style={({ pressed }) => ({
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: pressed ? 0.6 : 1,
                  })}
                >
                  <Share2 size={16} strokeWidth={1.75} color={theme.textMuted} />
                </Pressable>
              </View>
            ) : (
              <View style={{ width: 36 }} />
            )}
          </View>

          <Animated.View
            pointerEvents="none"
            style={[
              {
                height: 1,
                backgroundColor: theme.border,
              },
              headerBorderStyle,
            ]}
          />
        </View>

        {isLoading ? (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
            <ActivityIndicator size="small" color={theme.textMuted} />
          </View>
        ) : !readyData ? (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}>
            <Text
              style={{
                fontFamily: theme.sansRegular,
                fontSize: 15,
                color: theme.textMuted,
              }}
            >
              no reading available right now.
            </Text>
          </View>
        ) : (
          <Animated.ScrollView
            onScroll={scrollHandler}
            scrollEventThrottle={16}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              paddingTop: 6,
              paddingBottom: Math.max(insets.bottom, 24) + 32,
              gap: 20,
            }}
          >
            {/* Editorial Illustration */}
            {readyData.paragraph.imageUrl && !imageFailed && imageHeaders ? (
              <View style={{ paddingHorizontal: 18 }}>
                <Animated.Image
                  key={readyData.paragraph.imageUrl}
                  sharedTransitionTag={
                    isArchive
                      ? undefined
                      : storyImageTag(
                          readyData.paragraph.id,
                          readyData.paragraph.createdAt,
                        )
                  }
                  sharedTransitionStyle={isArchive ? undefined : STORY_IMAGE_TRANSITION}
                  source={{
                    uri: `${API_BASE_URL}${readyData.paragraph.imageUrl}`,
                    headers: imageHeaders,
                  }}
                  fadeDuration={0}
                  onLoad={() => {
                    if (isArchive) {
                      imageOpacity.value = withTiming(1, { duration: 220 });
                    }
                  }}
                  onError={() => setImageFailed(true)}
                  resizeMode="cover"
                  accessibilityLabel={`Illustration for ${readyData.paragraph.title}`}
                  style={[
                    {
                      width: "100%",
                      aspectRatio: 16 / 10,
                      borderRadius: 16,
                      backgroundColor: theme.bg,
                      ...(blackAndWhite ? { filter: [{ grayscale: 1 }] } : {}),
                    },
                    isArchive ? heroImageAnimatedStyle : undefined,
                  ]}
                />
              </View>
            ) : readyData.paragraph.imageUrl && !imageFailed ? (
              <View style={{ paddingHorizontal: 18 }}>
                <View
                  style={{
                    width: "100%",
                    aspectRatio: 16 / 10,
                    borderRadius: 16,
                    backgroundColor: theme.bg,
                  }}
                />
              </View>
            ) : null}

            {/* Masthead Kicker, Title & Body */}
            <Animated.View
              entering={FadeInDown.duration(180)}
              style={{
                paddingHorizontal: 24,
                gap: 14,
              }}
            >
              <View style={{ gap: 8 }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: theme.sansMedium,
                      fontSize: 11.5,
                      color: theme.textSubtle,
                      letterSpacing: 0.55,
                      textTransform: "lowercase",
                    }}
                  >
                    {readyData.paragraph.genre.replace(/_/g, " ")} ·{" "}
                    {formatEditorialDate(readyData.paragraph.localDate)} ·{" "}
                    {formatReadDuration(readyData.paragraph.body)}
                  </Text>

                  {isArchive ? (
                    <View
                      style={{
                        backgroundColor: theme.surfaceMuted,
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                        borderRadius: 999,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: theme.sansMedium,
                          fontSize: 10.5,
                          color: theme.textSubtle,
                        }}
                      >
                        archive
                      </Text>
                    </View>
                  ) : null}
                </View>

                <Text
                  style={{
                    fontFamily: theme.serifFont,
                    fontSize: 29,
                    lineHeight: 36,
                    color: theme.text,
                    letterSpacing: -0.35,
                  }}
                >
                  {readyData.paragraph.title}
                </Text>
              </View>

              {isNarrating ? (
                <Pressable
                  onPress={handleToggleNarration}
                  accessibilityRole="button"
                  accessibilityLabel="Stop listening"
                  style={({ pressed }) => ({
                    alignSelf: "flex-start",
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 7,
                    backgroundColor: theme.surfaceMuted,
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                    borderRadius: 999,
                    opacity: pressed ? 0.72 : 1,
                  })}
                >
                  <Square size={10} fill={theme.text} color={theme.text} />
                  <Text
                    style={{
                      fontFamily: theme.sansMedium,
                      fontSize: 12,
                      color: theme.text,
                    }}
                  >
                    listening · {(activeSentenceIndex ?? 0) + 1}/{sentences.length} ·{" "}
                    {narrationRate}×
                  </Text>
                </Pressable>
              ) : null}

              <ParagraphBody
                body={readyData.paragraph.body}
                targetWords={targetWords}
                theme={theme}
                onPressWord={handleWordPress}
                onPressOtherWord={handleOtherWordPress}
                stealthHighlights={stealthHighlights}
                isCompleted={isCompleted}
                fontSize={readerFontSize}
                fontFamily={readerFontFamily}
                activeSentenceIndex={activeSentenceIndex}
              />
            </Animated.View>

            {/* Completion / Summary */}
            <Animated.View
              entering={FadeInDown.delay(40).duration(180)}
              style={{ paddingHorizontal: 24, gap: 20, paddingTop: 4 }}
            >

              {isCompleted ? (
                <View
                  style={[
                    {
                      backgroundColor: theme.surface,
                      borderRadius: 20,
                      borderWidth: 1,
                      borderColor: theme.border,
                      padding: 18,
                      gap: 14,
                    },
                    CARD_SHADOW,
                  ]}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <View
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: 12,
                          backgroundColor: theme.successSoft,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Check size={14} color={theme.success} />
                      </View>
                      <Text
                        style={{
                          fontFamily: theme.sansSemiBold,
                          fontSize: 14.5,
                          color: theme.text,
                        }}
                      >
                        finished
                      </Text>
                    </View>

                    {completedStreak ? (
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 4,
                          backgroundColor: theme.surfaceMuted,
                          paddingHorizontal: 10,
                          paddingVertical: 4,
                          borderRadius: 999,
                        }}
                      >
                        <Flame size={12} color={theme.textMuted} />
                        <Text
                          style={{
                            fontFamily: theme.sansMedium,
                            fontSize: 11.5,
                            color: theme.text,
                          }}
                        >
                          {completedStreak}d
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      paddingTop: 10,
                      borderTopWidth: 1,
                      borderTopColor: theme.border,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: theme.sansRegular,
                        fontSize: 12.5,
                        color: theme.textSubtle,
                      }}
                    >
                      how was this piece?
                    </Text>

                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Pressable
                        onPress={() =>
                          handleFeedback(readyData.paragraph.userLiked === 1 ? 0 : 1)
                        }
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityState={{ selected: readyData.paragraph.userLiked === 1 }}
                        accessibilityLabel="Like this paragraph"
                        style={({ pressed }) => ({
                          width: 34,
                          height: 34,
                          borderRadius: 17,
                          alignItems: "center",
                          justifyContent: "center",
                          backgroundColor:
                            readyData.paragraph.userLiked === 1
                              ? theme.dockBg
                              : theme.surfaceMuted,
                          opacity: pressed ? 0.65 : 1,
                        })}
                      >
                        <ThumbsUp
                          size={14}
                          color={
                            readyData.paragraph.userLiked === 1
                              ? "#FFFFFF"
                              : theme.textMuted
                          }
                        />
                      </Pressable>
                      <Pressable
                        onPress={() =>
                          handleFeedback(readyData.paragraph.userLiked === -1 ? 0 : -1)
                        }
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityState={{ selected: readyData.paragraph.userLiked === -1 }}
                        accessibilityLabel="Dislike this paragraph"
                        style={({ pressed }) => ({
                          width: 34,
                          height: 34,
                          borderRadius: 17,
                          alignItems: "center",
                          justifyContent: "center",
                          backgroundColor:
                            readyData.paragraph.userLiked === -1
                              ? theme.dockBg
                              : theme.surfaceMuted,
                          opacity: pressed ? 0.65 : 1,
                        })}
                      >
                        <ThumbsDown
                          size={14}
                          color={
                            readyData.paragraph.userLiked === -1
                              ? "#FFFFFF"
                              : theme.textMuted
                          }
                        />
                      </Pressable>
                    </View>
                  </View>
                </View>
              ) : (
                <Pressable
                  onPress={handleCompleteReading}
                  disabled={completeMutation.isPending}
                  style={({ pressed }) => ({
                    backgroundColor: theme.dockBg,
                    paddingVertical: 15,
                    borderRadius: 999,
                    alignItems: "center",
                    opacity: pressed || completeMutation.isPending ? 0.85 : 1,
                    transform: [{ scale: pressed ? 0.985 : 1 }],
                  })}
                >
                  {completeMutation.isPending ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text
                      style={{
                        fontFamily: theme.sansMedium,
                        fontSize: 15,
                        color: "#FFFFFF",
                      }}
                    >
                      done reading
                    </Text>
                  )}
                </Pressable>
              )}
            </Animated.View>
          </Animated.ScrollView>
        )}

        <WordPeekSheet
          visible={peekSheetOpen}
          word={peekedWord}
          onClose={() => setPeekSheetOpen(false)}
          onClosed={() => setPeekedWordId(null)}
        />

        <SaveWordSheet
          visible={saveSheetOpen}
          candidate={saveCandidate}
          existingWord={existingVaultWord}
          onClose={() => setSaveSheetOpen(false)}
          onClosed={() => setSaveCandidate(null)}
        />

        <ReaderSettingsSheet
          visible={settingsOpen}
          onClose={() => setSettingsOpen(false)}
        />
      </View>
    </SharedTransitionBoundary>
  );
}
