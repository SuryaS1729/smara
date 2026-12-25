import { useIsFocused, useNavigation } from "@react-navigation/native";
import * as Haptics from "expo-haptics";
import { Check, ThumbsDown, ThumbsUp } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import Animated, { SharedTransitionBoundary } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ParagraphBody } from "../components/ParagraphBody";
import { WordPeekSheet } from "../components/WordPeekSheet";
import { WordPill } from "../components/WordPill";
import {
  STORY_IMAGE_TRANSITION,
  storyImageTag,
  useTodayMutations,
  useTodayReadingQuery,
} from "../hooks/useTodayReading";
import { API_BASE_URL, type TodayTargetWord } from "../lib/api";
import { useAppearanceStore } from "../store/useAppearanceStore";
import { useSmaraTheme } from "../theme";

export function ReadingScreen() {
  const theme = useSmaraTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const isFocused = useIsFocused();
  const blackAndWhite = useAppearanceStore((s) => s.blackAndWhite);

  const [peekedWord, setPeekedWord] = useState<TodayTargetWord | null>(null);
  const [peekSheetOpen, setPeekSheetOpen] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);

  const { todayQuery, readyData, imageHeaders } = useTodayReadingQuery();
  const { peekMutation, completeMutation } = useTodayMutations();

  useEffect(() => {
    setImageFailed(false);
  }, [readyData?.paragraph.id, readyData?.paragraph.imageUrl]);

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
        {todayQuery.isLoading ? (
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
          <ScrollView
            contentContainerStyle={{
              paddingTop: 14,
              paddingBottom: Math.max(insets.bottom, 24) + 28,
              gap: 20,
            }}
          >
            {readyData.paragraph.imageUrl && !imageFailed && imageHeaders ? (
              <View style={{ paddingHorizontal: 16 }}>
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
                    borderRadius: 20,
                    backgroundColor: theme.surfaceMuted,
                    ...(blackAndWhite ? { filter: [{ grayscale: 1 }] } : {}),
                  }}
                />
              </View>
            ) : readyData.paragraph.imageUrl && !imageFailed ? (
              <View style={{ paddingHorizontal: 16 }}>
                <View
                  style={{
                    width: "100%",
                    aspectRatio: 16 / 10,
                    borderRadius: 20,
                    backgroundColor: theme.surfaceMuted,
                    ...(blackAndWhite ? { filter: [{ grayscale: 1 }] } : {}),
                  }}
                />
              </View>
            ) : null}

            <View
              style={{
                paddingHorizontal: 24,
                gap: 16,
              }}
            >
              <Text
                style={{
                  fontFamily: theme.serifFont,
                  fontSize: 28,
                  lineHeight: 35,
                  color: theme.text,
                  letterSpacing: -0.3,
                }}
              >
                {readyData.paragraph.title}
              </Text>

              <ParagraphBody
                body={readyData.paragraph.body}
                targetWords={readyData.targetWords}
                theme={theme}
                onPressWord={handleWordPress}
              />

              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  minHeight: 30,
                  paddingTop: 4,
                }}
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

                {readyData.paragraph.readCompletedAt ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Pressable
                      onPress={() =>
                        completeMutation.mutate({
                          paragraphId: readyData.paragraph.id,
                          userLiked: readyData.paragraph.userLiked === 1 ? 0 : 1,
                        })
                      }
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel="Like this paragraph"
                      style={({ pressed }) => ({
                        width: 30,
                        height: 30,
                        borderRadius: 15,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor:
                          readyData.paragraph.userLiked === 1
                            ? theme.accentSoft
                            : "transparent",
                        opacity: pressed ? 0.6 : 1,
                      })}
                    >
                      <ThumbsUp
                        size={14}
                        color={
                          readyData.paragraph.userLiked === 1 ? theme.text : theme.textSubtle
                        }
                      />
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        completeMutation.mutate({
                          paragraphId: readyData.paragraph.id,
                          userLiked: readyData.paragraph.userLiked === -1 ? 0 : -1,
                        })
                      }
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel="Dislike this paragraph"
                      style={({ pressed }) => ({
                        width: 30,
                        height: 30,
                        borderRadius: 15,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor:
                          readyData.paragraph.userLiked === -1
                            ? theme.accentSoft
                            : "transparent",
                        opacity: pressed ? 0.6 : 1,
                      })}
                    >
                      <ThumbsDown
                        size={14}
                        color={
                          readyData.paragraph.userLiked === -1 ? theme.text : theme.textSubtle
                        }
                      />
                    </Pressable>
                  </View>
                ) : null}
              </View>
            </View>

            <View style={{ paddingHorizontal: 24, gap: 20 }}>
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
              ) : (
                <Pressable
                  onPress={() =>
                    completeMutation.mutate({ paragraphId: readyData.paragraph.id })
                  }
                  disabled={completeMutation.isPending}
                  style={({ pressed }) => ({
                    backgroundColor: theme.dockBg,
                    paddingVertical: 15,
                    borderRadius: 999,
                    alignItems: "center",
                    opacity: pressed || completeMutation.isPending ? 0.85 : 1,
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
            </View>
          </ScrollView>
        )}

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
