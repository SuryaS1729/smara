import { useIsFocused, useNavigation } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import {
  ArrowRight,
  Check,
  Plus,
  RefreshCw,
  RotateCcw,
} from "lucide-react-native";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import Animated, {
  SharedTransitionBoundary,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { IssueTile } from "../components/IssueTile";
import {
  STORY_IMAGE_TRANSITION,
  storyImageTag,
  useTodayMutations,
  useTodayReadingQuery,
} from "../hooks/useTodayReading";
import { useWordsQuery } from "../hooks/useWords";
import { API_BASE_URL, getAuthHeaders, smaraApi } from "../lib/api";
import { useAddWordModal } from "../navigation/AddWordContext";
import type { MainTabScreenProps } from "../navigation/types";
import { useAppearanceStore } from "../store/useAppearanceStore";
import { CARD_SHADOW, useSmaraTheme } from "../theme";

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

function ExcerptBottomFade({ color }: { color: string }) {
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        height: 46,
      }}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="excerpt-bottom-fade" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor={color} stopOpacity="0" />
            <Stop offset="75%" stopColor={color} stopOpacity="0.92" />
            <Stop offset="100%" stopColor={color} stopOpacity="1" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#excerpt-bottom-fade)" />
      </Svg>
    </View>
  );
}

function StorySkeletonCard() {
  const theme = useSmaraTheme();
  const pulse = useSharedValue(0.55);
  const [msgIndex, setMsgIndex] = useState(0);

  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(withTiming(0.95, { duration: 850 }), withTiming(0.45, { duration: 850 })),
      -1,
      false,
    );
  }, [pulse]);

  useEffect(() => {
    const interval = setInterval(() => {
      setMsgIndex((prev) => (prev + 1) % LOADING_MESSAGES.length);
    }, 2200);
    return () => clearInterval(interval);
  }, []);

  const animatedPulse = useAnimatedStyle(() => ({
    opacity: pulse.value,
  }));

  return (
    <View
      style={[
        {
          backgroundColor: theme.surface,
          borderRadius: 22,
          borderWidth: 1,
          borderColor: "rgba(0, 0, 0, 0.04)",
          paddingHorizontal: 22,
          paddingVertical: 24,
          gap: 16,
        },
        CARD_SHADOW,
      ]}
    >
      <Animated.View
        style={[
          {
            width: "100%",
            aspectRatio: 16 / 10,
            borderRadius: 14,
            backgroundColor: theme.surfaceMuted,
          },
          animatedPulse,
        ]}
      />
      <Animated.View style={[{ gap: 10 }, animatedPulse]}>
        <View
          style={{
            width: "36%",
            height: 11,
            borderRadius: 6,
            backgroundColor: theme.surfaceMuted,
          }}
        />
        <View
          style={{
            width: "78%",
            height: 24,
            borderRadius: 8,
            backgroundColor: theme.surfaceMuted,
          }}
        />
      </Animated.View>
      <Animated.View style={[{ gap: 9 }, animatedPulse]}>
        <View style={{ width: "100%", height: 13, borderRadius: 6, backgroundColor: theme.surfaceMuted }} />
        <View style={{ width: "96%", height: 13, borderRadius: 6, backgroundColor: theme.surfaceMuted }} />
        <View style={{ width: "92%", height: 13, borderRadius: 6, backgroundColor: theme.surfaceMuted }} />
        <View style={{ width: "68%", height: 13, borderRadius: 6, backgroundColor: theme.surfaceMuted }} />
      </Animated.View>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          paddingTop: 6,
        }}
      >
        <ActivityIndicator size="small" color={theme.textSubtle} />
        <Text
          style={{
            fontFamily: theme.sansRegular,
            fontSize: 13,
            color: theme.textSubtle,
          }}
        >
          {LOADING_MESSAGES[msgIndex]}
        </Text>
      </View>
    </View>
  );
}

export function TodayScreen() {
  const theme = useSmaraTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<MainTabScreenProps<"Today">["navigation"]>();
  const isFocused = useIsFocused();
  const queryClient = useQueryClient();
  const { openAddWord } = useAddWordModal();
  const blackAndWhite = useAppearanceStore((s) => s.blackAndWhite);

  const [imageFailed, setImageFailed] = useState(false);
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const [addingStarter, setAddingStarter] = useState<string | null>(null);

  const { todayQuery, readyData, imageHeaders } = useTodayReadingQuery();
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
  const extraAuthHeadersQuery = useQuery({
    queryKey: ["auth-headers"],
    queryFn: getAuthHeaders,
    staleTime: 5 * 60_000,
  });
  const resolvedImageHeaders = imageHeaders ?? extraAuthHeadersQuery.data ?? null;

  const quickAddMutation = useMutation({
    mutationFn: (lemma: string) => smaraApi.addWord(lemma),
    onMutate: (lemma) => setAddingStarter(lemma),
    onSuccess: () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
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

  const previewEarlierIssues = useMemo(
    () => earlierIssues.slice(0, 2),
    [earlierIssues],
  );

  const isCompleted = Boolean(readyData?.paragraph.readCompletedAt);
  const isRegenerating = regenerateMutation.isPending;

  const handleOpenStory = () => {
    if (!readyData || isRegenerating) return;
    Haptics.selectionAsync().catch(() => {});
    navigation.navigate("Reading");
  };

  const handleConfirmRegenerate = () => {
    if (!readyData || isRegenerating || todayQuery.isFetching) return;
    Haptics.selectionAsync().catch(() => {});
    Alert.alert(
      "weave a fresh paragraph?",
      isCompleted
        ? "You've already logged today's piece. Generating a new one will replace it."
        : "This will replace today's paragraph and illustration with a brand-new piece.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Regenerate",
          onPress: () => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
            regenerateMutation.mutate(readyData.paragraph.id);
          },
        },
      ],
    );
  };

  const handleRefresh = () => {
    setManualRefreshing(true);
    void Promise.allSettled([todayQuery.refetch(), statsQuery.refetch()]).finally(() =>
      setManualRefreshing(false),
    );
  };

  const dateline = formatDateline(readyData?.paragraph.localDate);
  const deliveryHour = prefsQuery.data?.preferences.deliveryHour;

  return (
    <SharedTransitionBoundary isActive={isFocused}>
      <View
        style={{
          flex: 1,
          backgroundColor: theme.bg,
          paddingTop: insets.top,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        }}
      >
        {/* Editorial Masthead Header */}
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            paddingHorizontal: 24,
            paddingTop: 12,
            paddingBottom: 10,
          }}
        >
          <View style={{ width: 38 }} />

          <View style={{ alignItems: "center", gap: 2 }}>
            <Text
              style={{
                fontFamily: theme.sansMedium,
                fontSize: 11,
                color: theme.textSubtle,
                letterSpacing: 0.7,
                textTransform: "lowercase",
              }}
            >
              {dateline}
            </Text>
            <Text
              style={{
                fontFamily: theme.serifFont,
                fontSize: 29,
                lineHeight: 35,
                letterSpacing: -0.3,
                color: theme.text,
                textAlign: "center",
              }}
            >
              today&apos;s reading
            </Text>
          </View>

          {readyData ? (
            <Pressable
              onPress={handleConfirmRegenerate}
              disabled={isRegenerating || todayQuery.isFetching}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Regenerate paragraph"
              style={({ pressed }) => ({
                width: 38,
                height: 38,
                borderRadius: 19,
                alignItems: "center",
                justifyContent: "center",
                opacity: pressed ? 0.55 : 1,
              })}
            >
              {isRegenerating || (todayQuery.isFetching && !manualRefreshing) ? (
                <ActivityIndicator size="small" color={theme.textMuted} />
              ) : (
                <RefreshCw size={18} strokeWidth={1.75} color={theme.textSubtle} />
              )}
            </Pressable>
          ) : (
            <View style={{ width: 38 }} />
          )}
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: earlierIssues.length > 0 ? "flex-start" : "center",
            paddingTop: 12,
            paddingBottom: 108 + insets.bottom,
            gap: 20,
          }}
          refreshControl={
            <RefreshControl
              refreshing={manualRefreshing}
              onRefresh={handleRefresh}
              tintColor={theme.textMuted}
            />
          }
        >
          <View style={{ paddingHorizontal: 24, gap: 18 }}>
            {todayQuery.isLoading ? (
              <StorySkeletonCard />
            ) : todayQuery.error ? (
              <View
                style={{
                  backgroundColor: theme.dangerSoft,
                  borderRadius: 20,
                  padding: 20,
                  gap: 10,
                }}
              >
                <Text
                  style={{
                    fontFamily: theme.sansSemiBold,
                    fontSize: 15,
                    color: theme.danger,
                  }}
                >
                  could not load today&apos;s reading
                </Text>
                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 13.5,
                    lineHeight: 20,
                    color: theme.danger,
                  }}
                >
                  {todayQuery.error instanceof Error
                    ? todayQuery.error.message
                    : "Unknown error"}
                </Text>
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    void todayQuery.refetch();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Retry loading today's reading"
                  style={({ pressed }) => ({
                    alignSelf: "flex-start",
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    backgroundColor: theme.surface,
                    paddingHorizontal: 16,
                    paddingVertical: 9,
                    borderRadius: 999,
                    marginTop: 2,
                    opacity: pressed ? 0.78 : 1,
                  })}
                >
                  <RotateCcw size={13} color={theme.danger} />
                  <Text
                    style={{
                      fontFamily: theme.sansMedium,
                      fontSize: 13,
                      color: theme.danger,
                    }}
                  >
                    try again
                  </Text>
                </Pressable>
              </View>
            ) : todayQuery.data?.status === "needs_words" ? (
              <View
                style={[
                  {
                    backgroundColor: theme.surface,
                    borderRadius: 22,
                    borderWidth: 1,
                    borderColor: theme.border,
                    padding: 24,
                    gap: 16,
                  },
                  CARD_SHADOW,
                ]}
              >
                <View style={{ gap: 8 }}>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: theme.serifFont,
                        fontSize: 24,
                        color: theme.text,
                      }}
                    >
                      add a few words first
                    </Text>
                    <Text
                      style={{
                        fontFamily: theme.sansSemiBold,
                        fontSize: 12,
                        color: theme.textMuted,
                      }}
                    >
                      {todayQuery.data.wordCount}/{todayQuery.data.minimumRequired}
                    </Text>
                  </View>

                  {/* Progress Track */}
                  <View
                    style={{
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: theme.surfaceMuted,
                      overflow: "hidden",
                    }}
                  >
                    <View
                      style={{
                        height: "100%",
                        width: `${Math.min(
                          100,
                          Math.round(
                            (todayQuery.data.wordCount /
                              Math.max(1, todayQuery.data.minimumRequired)) *
                              100,
                          ),
                        )}%`,
                        borderRadius: 3,
                        backgroundColor: theme.dockBg,
                      }}
                    />
                  </View>
                </View>

                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 14.5,
                    lineHeight: 22,
                    color: theme.textMuted,
                  }}
                >
                  save{" "}
                  {Math.max(
                    1,
                    todayQuery.data.minimumRequired - todayQuery.data.wordCount,
                  )}{" "}
                  more{" "}
                  {todayQuery.data.minimumRequired - todayQuery.data.wordCount === 1
                    ? "word"
                    : "words"}{" "}
                  and smara will weave them into a short paragraph for you each day.
                </Text>

                {availableStarters.length > 0 ? (
                  <View style={{ gap: 10 }}>
                    <Text
                      style={{
                        fontFamily: theme.sansMedium,
                        fontSize: 11.5,
                        color: theme.textSubtle,
                      }}
                    >
                      or tap a starter word to add it now
                    </Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                      {availableStarters.slice(0, 6).map((lemma) => {
                        const isAddingThis = addingStarter === lemma;
                        return (
                          <Pressable
                            key={lemma}
                            onPress={() => {
                              if (addingStarter) return;
                              Haptics.selectionAsync().catch(() => {});
                              quickAddMutation.mutate(lemma);
                            }}
                            disabled={Boolean(addingStarter)}
                            accessibilityRole="button"
                            accessibilityLabel={`Add ${lemma} to vault`}
                            style={({ pressed }) => ({
                              flexDirection: "row",
                              alignItems: "center",
                              gap: 5,
                              backgroundColor: theme.surfaceMuted,
                              paddingHorizontal: 13,
                              paddingVertical: 8,
                              borderRadius: 999,
                              opacity:
                                pressed || (Boolean(addingStarter) && !isAddingThis)
                                  ? 0.6
                                  : 1,
                            })}
                          >
                            {isAddingThis ? (
                              <ActivityIndicator size="small" color={theme.textMuted} />
                            ) : (
                              <Plus size={12} strokeWidth={2.1} color={theme.textMuted} />
                            )}
                            <Text
                              style={{
                                fontFamily: theme.sansMedium,
                                fontSize: 13,
                                color: theme.text,
                              }}
                            >
                              {lemma}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ) : null}

                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    openAddWord();
                  }}
                  style={({ pressed }) => ({
                    alignSelf: "flex-start",
                    backgroundColor: theme.dockBg,
                    paddingHorizontal: 22,
                    paddingVertical: 12,
                    borderRadius: 999,
                    marginTop: 2,
                    opacity: pressed ? 0.85 : 1,
                    transform: [{ scale: pressed ? 0.985 : 1 }],
                  })}
                >
                  <Text
                    style={{
                      fontFamily: theme.sansMedium,
                      fontSize: 14,
                      color: "#FFFFFF",
                    }}
                  >
                    add your own word
                  </Text>
                </Pressable>
              </View>
            ) : readyData ? (
              <>
                <Pressable
                  key={`${readyData.paragraph.id}-${readyData.paragraph.createdAt}`}
                  onPress={handleOpenStory}
                  disabled={isRegenerating}
                  accessibilityRole="button"
                  accessibilityLabel={`Open story: ${readyData.paragraph.title}`}
                  style={[
                    {
                      backgroundColor: theme.surface,
                      borderRadius: 22,
                      borderWidth: 1,
                      borderColor: "rgba(0, 0, 0, 0.04)",
                      paddingHorizontal: 22,
                      paddingVertical: 22,
                      gap: 15,
                    },
                    CARD_SHADOW,
                  ]}
                >
                  {readyData.paragraph.imageUrl && !imageFailed && imageHeaders ? (
                    <Animated.Image
                      key={readyData.paragraph.imageUrl}
                      sharedTransitionTag={storyImageTag(
                        readyData.paragraph.id,
                        readyData.paragraph.createdAt,
                      )}
                      sharedTransitionStyle={STORY_IMAGE_TRANSITION}
                      source={{
                        uri: `${API_BASE_URL}${readyData.paragraph.imageUrl}`,
                        headers: imageHeaders,
                      }}
                      fadeDuration={0}
                      onError={() => setImageFailed(true)}
                      resizeMode="cover"
                      accessibilityLabel={`Illustration for ${readyData.paragraph.title}`}
                      style={{
                        width: "100%",
                        aspectRatio: 16 / 10,
                        borderRadius: 14,
                        backgroundColor: theme.surface,
                        ...(blackAndWhite ? { filter: [{ grayscale: 1 }] } : {}),
                      }}
                    />
                  ) : readyData.paragraph.imageUrl && !imageFailed ? (
                    <View
                      style={{
                        width: "100%",
                        aspectRatio: 16 / 10,
                        borderRadius: 14,
                        backgroundColor: theme.surface,
                      }}
                    />
                  ) : null}

                  {/* Genre + Duration Kicker + Read Status */}
                  <View style={{ gap: 7 }}>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                      }}
                    >
                      <Text
                        numberOfLines={1}
                        style={{
                          fontFamily: theme.sansMedium,
                          fontSize: 11.5,
                          color: theme.textSubtle,
                          letterSpacing: 0.5,
                          textTransform: "lowercase",
                          flexShrink: 1,
                        }}
                      >
                        {readyData.paragraph.genre.replace(/_/g, " ")} ·{" "}
                        {formatReadDuration(readyData.paragraph.body)}
                      </Text>

                      {isCompleted ? (
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 4,
                            backgroundColor: theme.successSoft,
                            paddingHorizontal: 9,
                            paddingVertical: 3,
                            borderRadius: 999,
                          }}
                        >
                          <Check size={11} color={theme.success} />
                          <Text
                            style={{
                              fontFamily: theme.sansSemiBold,
                              fontSize: 10.5,
                              color: theme.success,
                            }}
                          >
                            read
                          </Text>
                        </View>
                      ) : (
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 5,
                            backgroundColor: theme.surfaceMuted,
                            paddingHorizontal: 9,
                            paddingVertical: 3,
                            borderRadius: 999,
                          }}
                        >
                          <View
                            style={{
                              width: 5,
                              height: 5,
                              borderRadius: 2.5,
                              backgroundColor: theme.text,
                            }}
                          />
                          <Text
                            style={{
                              fontFamily: theme.sansMedium,
                              fontSize: 10.5,
                              color: theme.textMuted,
                            }}
                          >
                            unread
                          </Text>
                        </View>
                      )}
                    </View>

                    <Text
                      style={{
                        fontFamily: theme.serifFont,
                        fontSize: 24,
                        lineHeight: 31,
                        color: theme.text,
                        letterSpacing: -0.25,
                      }}
                    >
                      {readyData.paragraph.title}
                    </Text>
                  </View>

                  {/* Gradient-Faded Editorial Excerpt */}
                  <View style={{ position: "relative", maxHeight: 126, overflow: "hidden" }}>
                    <Text
                      style={{
                        fontFamily: theme.sansRegular,
                        fontSize: 15.5,
                        lineHeight: 25,
                        color: theme.textMuted,
                      }}
                    >
                      {readyData.paragraph.body}
                    </Text>
                    <ExcerptBottomFade color={theme.surface} />
                  </View>

                  {/* Card Footer CTA */}
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      paddingTop: 2,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: theme.sansMedium,
                        fontSize: 11.5,
                        color: theme.textSubtle,
                        letterSpacing: 0.4,
                      }}
                    >
                      {formatShortDate(readyData.paragraph.localDate)}
                    </Text>

                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 5,
                        backgroundColor: isCompleted ? theme.surfaceMuted : theme.dockBg,
                        paddingHorizontal: 14,
                        paddingVertical: 8,
                        borderRadius: 999,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: theme.sansMedium,
                          fontSize: 12.5,
                          color: isCompleted ? theme.text : "#FFFFFF",
                        }}
                      >
                        {isCompleted ? "re-read" : "read"}
                      </Text>
                      <ArrowRight
                        size={13}
                        strokeWidth={2}
                        color={isCompleted ? theme.textMuted : "#FFFFFF"}
                      />
                    </View>
                  </View>

                  {/* Card-Level Regenerating Overlay */}
                  {isRegenerating ? (
                    <View
                      style={{
                        position: "absolute",
                        top: 0,
                        right: 0,
                        bottom: 0,
                        left: 0,
                        borderRadius: 22,
                        backgroundColor: "rgba(255, 255, 255, 0.86)",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 10,
                      }}
                    >
                      <ActivityIndicator size="small" color={theme.text} />
                      <Text
                        style={{
                          fontFamily: theme.sansMedium,
                          fontSize: 13.5,
                          color: theme.text,
                        }}
                      >
                        weaving a fresh piece...
                      </Text>
                    </View>
                  ) : null}
                </Pressable>
              </>
            ) : null}
          </View>

          {/* Earlier Issues Preview (2 tiles + link to all issues) */}
          {previewEarlierIssues.length > 0 && readyData ? (
            <View style={{ paddingHorizontal: 24, gap: 12, paddingTop: 4 }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <Text
                  style={{
                    fontFamily: theme.sansMedium,
                    fontSize: 12,
                    color: theme.textSubtle,
                  }}
                >
                  earlier issues
                </Text>
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    navigation.navigate("EarlierIssues");
                  }}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="View all earlier issues"
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                    opacity: pressed ? 0.55 : 1,
                  })}
                >
                  <Text
                    style={{
                      fontFamily: theme.sansMedium,
                      fontSize: 12,
                      color: theme.textMuted,
                    }}
                  >
                    view all
                  </Text>
                  <ArrowRight size={13} color={theme.textMuted} />
                </Pressable>
              </View>

              <View style={{ flexDirection: "row", gap: 12 }}>
                {previewEarlierIssues.map((issue) => (
                  <IssueTile
                    key={issue.id}
                    issue={issue}
                    imageHeaders={resolvedImageHeaders}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      navigation.navigate("Reading", { paragraphId: issue.id });
                    }}
                    style={{ flex: 1 }}
                  />
                ))}
                {previewEarlierIssues.length === 1 ? <View style={{ flex: 1 }} /> : null}
              </View>
            </View>
          ) : null}

          {/* Next Issue Schedule Footer */}
          {isCompleted && typeof deliveryHour === "number" ? (
            <Text
              style={{
                fontFamily: theme.sansRegular,
                fontSize: 11.5,
                color: theme.textSubtle,
                textAlign: "center",
                paddingHorizontal: 24,
              }}
            >
              next issue tomorrow at {formatDeliveryHour(deliveryHour)}
            </Text>
          ) : null}
        </ScrollView>
      </View>
    </SharedTransitionBoundary>
  );
}
