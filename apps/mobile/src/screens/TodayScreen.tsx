import { useIsFocused, useNavigation } from "@react-navigation/native";
import * as Haptics from "expo-haptics";
import { ArrowUpRight, BarChart2, Check, RefreshCw } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import Animated, { SharedTransitionBoundary } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WordPeekSheet } from "../components/WordPeekSheet";
import { WordPill } from "../components/WordPill";
import {
  STORY_IMAGE_TRANSITION,
  storyImageTag,
  useTodayMutations,
  useTodayReadingQuery,
} from "../hooks/useTodayReading";
import { API_BASE_URL, type TodayTargetWord } from "../lib/api";
import { useAddWordModal } from "../navigation/AddWordContext";
import { useAppearanceStore } from "../store/useAppearanceStore";
import { CARD_SHADOW, useSmaraTheme } from "../theme";

export function TodayScreen() {
  const theme = useSmaraTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const isFocused = useIsFocused();
  const { openAddWord } = useAddWordModal();
  const blackAndWhite = useAppearanceStore((s) => s.blackAndWhite);

  const [peekedWord, setPeekedWord] = useState<TodayTargetWord | null>(null);
  const [peekSheetOpen, setPeekSheetOpen] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [manualRefreshing, setManualRefreshing] = useState(false);

  const { todayQuery, readyData, imageHeaders } = useTodayReadingQuery();
  const { peekMutation, regenerateMutation } = useTodayMutations();

  useEffect(() => {
    setImageFailed(false);
  }, [readyData?.paragraph.id, readyData?.paragraph.imageUrl]);

  const handleOpenStory = () => {
    if (!readyData) return;
    Haptics.selectionAsync().catch(() => {});
    navigation.navigate("Reading");
  };

  const handleWordPress = (word: TodayTargetWord) => {
    Haptics.selectionAsync().catch(() => {});
    setPeekedWord(word);
    setPeekSheetOpen(true);
    if (readyData) {
      peekMutation.mutate({
        paragraphId: readyData.paragraph.id,
        wordId: word.id,
      });
    }
  };

  const handleMarkFuzzy = () => {
    if (!peekedWord || !readyData) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    peekMutation.mutate({
      paragraphId: readyData.paragraph.id,
      wordId: peekedWord.id,
      markedFuzzy: true,
    });
    setPeekedWord({ ...peekedWord, markedFuzzy: true });
  };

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
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            paddingHorizontal: 24,
            paddingTop: 14,
            paddingBottom: 10,
          }}
        >
          <Text
            style={{
              fontFamily: theme.serifFont,
              fontSize: 30,
              lineHeight: 38,
              letterSpacing: -0.3,
              color: theme.text,
            }}
          >
            today&apos;s reading
          </Text>

          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {readyData ? (
              <Pressable
                onPress={() => regenerateMutation.mutate(readyData.paragraph.id)}
                disabled={regenerateMutation.isPending || todayQuery.isFetching}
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
                {regenerateMutation.isPending ||
                (todayQuery.isFetching && !manualRefreshing) ? (
                  <ActivityIndicator size="small" color={theme.textMuted} />
                ) : (
                  <RefreshCw size={18} strokeWidth={1.75} color={theme.textSubtle} />
                )}
              </Pressable>
            ) : null}

            <Pressable
              onPress={() => navigation.navigate("Progress")}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Progress and settings"
              style={({ pressed }) => ({
                width: 38,
                height: 38,
                borderRadius: 19,
                alignItems: "center",
                justifyContent: "center",
                opacity: pressed ? 0.55 : 1,
              })}
            >
              <BarChart2 size={20} strokeWidth={1.75} color={theme.textSubtle} />
            </Pressable>
          </View>
        </View>

        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: 24,
            paddingTop: 12,
            paddingBottom: 116 + insets.bottom,
            gap: 22,
          }}
          refreshControl={
            <RefreshControl
              refreshing={manualRefreshing}
              onRefresh={() => {
                setManualRefreshing(true);
                void todayQuery.refetch().finally(() => setManualRefreshing(false));
              }}
              tintColor={theme.textMuted}
            />
          }
        >
          {todayQuery.isLoading ? (
            <View style={{ paddingVertical: 80, alignItems: "center", gap: 12 }}>
              <ActivityIndicator size="small" color={theme.textMuted} />
              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  fontSize: 14,
                  color: theme.textSubtle,
                }}
              >
                weaving today&apos;s paragraph...
              </Text>
            </View>
          ) : todayQuery.error ? (
            <View
              style={{
                backgroundColor: theme.dangerSoft,
                borderRadius: 18,
                padding: 18,
                gap: 6,
              }}
            >
              <Text
                style={{
                  fontFamily: theme.sansSemiBold,
                  fontSize: 14,
                  color: theme.danger,
                }}
              >
                could not load today&apos;s reading
              </Text>
              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  fontSize: 13,
                  color: theme.danger,
                }}
              >
                {todayQuery.error instanceof Error ? todayQuery.error.message : "Unknown error"}
              </Text>
            </View>
          ) : todayQuery.data?.status === "needs_words" ? (
            <View
              style={[
                {
                  backgroundColor: theme.surface,
                  borderRadius: 22,
                  borderWidth: 1,
                  borderColor: theme.border,
                  padding: 26,
                  gap: 14,
                },
                CARD_SHADOW,
              ]}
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
                  fontFamily: theme.sansRegular,
                  fontSize: 14.5,
                  lineHeight: 22,
                  color: theme.textMuted,
                }}
              >
                save at least {todayQuery.data.minimumRequired} words (currently{" "}
                {todayQuery.data.wordCount}) and smara will weave them into a short paragraph for
                you each day.
              </Text>
              <Pressable
                onPress={openAddWord}
                style={({ pressed }) => ({
                  alignSelf: "flex-start",
                  backgroundColor: theme.dockBg,
                  paddingHorizontal: 22,
                  paddingVertical: 12,
                  borderRadius: 999,
                  marginTop: 4,
                  opacity: pressed ? 0.85 : 1,
                })}
              >
                <Text
                  style={{
                    fontFamily: theme.sansMedium,
                    fontSize: 14,
                    color: "#FFFFFF",
                  }}
                >
                  add a word
                </Text>
              </Pressable>
            </View>
          ) : readyData ? (
            <>
              <Pressable
                key={`${readyData.paragraph.id}-${readyData.paragraph.createdAt}`}
                onPress={handleOpenStory}
                accessibilityRole="button"
                accessibilityLabel={`Open story: ${readyData.paragraph.title}`}
                style={({ pressed }) => [
                  {
                    backgroundColor: theme.surface,
                    borderRadius: 22,
                    borderWidth: 1,
                    borderColor: "rgba(0, 0, 0, 0.04)",
                    padding: 22,
                    gap: 15,
                    opacity: pressed ? 0.95 : 1,
                    transform: [{ scale: pressed ? 0.985 : 1 }],
                  },
                  CARD_SHADOW,
                ]}
              >
                <Text
                  style={{
                    fontFamily: theme.sansMedium,
                    fontSize: 11.5,
                    color: theme.textSubtle,
                    letterSpacing: 0.6,
                    textTransform: "lowercase",
                  }}
                >
                  {readyData.paragraph.localDate} ·{" "}
                  {readyData.paragraph.genre.replace(/_/g, " ")}
                </Text>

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
                    onError={() => setImageFailed(true)}
                    resizeMode="cover"
                    accessibilityLabel={`Illustration for ${readyData.paragraph.title}`}
                    style={{
                      width: "100%",
                      aspectRatio: 16 / 10,
                      borderRadius: 14,
                      backgroundColor: theme.surfaceMuted,
                      ...(blackAndWhite ? { filter: [{ grayscale: 1 }] } : {}),
                    }}
                  />
                ) : readyData.paragraph.imageUrl && !imageFailed ? (
                  <View
                    style={{
                      width: "100%",
                      aspectRatio: 16 / 10,
                      borderRadius: 14,
                      backgroundColor: theme.surfaceMuted,
                      ...(blackAndWhite ? { filter: [{ grayscale: 1 }] } : {}),
                    }}
                  />
                ) : null}

                <Text
                  style={{
                    fontFamily: theme.serifFont,
                    fontSize: 24,
                    lineHeight: 31,
                    color: theme.text,
                    letterSpacing: -0.2,
                  }}
                >
                  {readyData.paragraph.title}
                </Text>

                <Text
                  numberOfLines={3}
                  ellipsizeMode="tail"
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 15,
                    lineHeight: 24,
                    color: theme.textMuted,
                  }}
                >
                  {readyData.paragraph.body}
                </Text>

                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    paddingTop: 4,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: theme.sansMedium,
                      fontSize: 12.5,
                      color: theme.textSubtle,
                    }}
                  >
                    {readyData.paragraph.readCompletedAt
                      ? "tap to read again"
                      : `${readyData.targetWords.length} target ${
                          readyData.targetWords.length === 1 ? "word" : "words"
                        } · tap to read`}
                  </Text>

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
                </View>
              </Pressable>

              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                {readyData.targetWords.map((w) => (
                  <WordPill
                    key={w.id}
                    label={w.lemma}
                    highlighted={w.peekCount > 0 || w.markedFuzzy}
                    onPress={() => handleWordPress(w)}
                    style={{ paddingHorizontal: 16, paddingVertical: 10 }}
                  />
                ))}
              </View>

              {readyData.paragraph.readCompletedAt ? (
                <View
                  style={{
                    backgroundColor: theme.successSoft,
                    borderRadius: 18,
                    paddingHorizontal: 18,
                    paddingVertical: 14,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Check size={17} color={theme.success} />
                    <Text
                      style={{
                        fontFamily: theme.sansMedium,
                        fontSize: 14,
                        color: theme.success,
                      }}
                    >
                      reading logged
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => navigation.navigate("MainTabs", { screen: "Practice" })}
                    style={{
                      backgroundColor: theme.dockBg,
                      paddingHorizontal: 16,
                      paddingVertical: 9,
                      borderRadius: 999,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: theme.sansMedium,
                        fontSize: 13,
                        color: "#FFFFFF",
                      }}
                    >
                      practice →
                    </Text>
                  </Pressable>
                </View>
              ) : null}
            </>
          ) : null}
        </ScrollView>

        <WordPeekSheet
          visible={peekSheetOpen}
          word={peekedWord}
          onClose={() => setPeekSheetOpen(false)}
          onClosed={() => setPeekedWord(null)}
          onMarkFuzzy={handleMarkFuzzy}
        />
      </View>
    </SharedTransitionBoundary>
  );
}
