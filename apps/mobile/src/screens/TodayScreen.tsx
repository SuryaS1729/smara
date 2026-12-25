import { useNavigation } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { BarChart2, Check, RefreshCw, ThumbsDown, ThumbsUp, X } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppBottomSheet } from "../components/AppBottomSheet";
import { ParagraphBody } from "../components/ParagraphBody";
import { ScreenHeader } from "../components/ScreenHeader";
import { WordPill } from "../components/WordPill";
import { API_BASE_URL, getAuthHeaders, smaraApi, type TodayTargetWord } from "../lib/api";
import { useAddWordModal } from "../navigation/AddWordContext";
import { CARD_SHADOW, useSmaraTheme } from "../theme";

export function TodayScreen() {
  const theme = useSmaraTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const queryClient = useQueryClient();
  const { openAddWord } = useAddWordModal();
  const [peekedWord, setPeekedWord] = useState<TodayTargetWord | null>(null);
  const [peekSheetOpen, setPeekSheetOpen] = useState(false);
  const [imageHeaders, setImageHeaders] = useState<Record<string, string> | null>(null);
  const [imageFailed, setImageFailed] = useState(false);
  const [manualRefreshing, setManualRefreshing] = useState(false);

  const todayQuery = useQuery({
    queryKey: ["today"],
    queryFn: smaraApi.getToday,
  });

  const readyData = todayQuery.data?.status === "ready" ? todayQuery.data : null;

  useEffect(() => {
    setImageFailed(false);
    if (!readyData?.paragraph.imageUrl) {
      setImageHeaders(null);
      return;
    }
    let active = true;
    void getAuthHeaders().then((headers) => {
      if (active) setImageHeaders(headers);
    });
    return () => {
      active = false;
    };
  }, [readyData?.paragraph.id, readyData?.paragraph.imageUrl]);

  const peekMutation = useMutation({
    mutationFn: ({
      paragraphId,
      wordId,
      markedFuzzy,
    }: {
      paragraphId: string;
      wordId: string;
      markedFuzzy?: boolean;
    }) => smaraApi.peekWord(paragraphId, wordId, markedFuzzy),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["today"] });
      queryClient.invalidateQueries({ queryKey: ["exercises"] });
    },
  });

  const completeMutation = useMutation({
    mutationFn: ({ paragraphId, userLiked }: { paragraphId: string; userLiked?: -1 | 0 | 1 }) =>
      smaraApi.completeParagraph(paragraphId, userLiked),
    onSuccess: () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      queryClient.invalidateQueries({ queryKey: ["today"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
      queryClient.invalidateQueries({ queryKey: ["words"] });
    },
    onError: (err) => {
      Alert.alert(
        "Could not update reading",
        err instanceof Error ? err.message : "Please try again.",
      );
    },
  });

  const regenerateMutation = useMutation({
    mutationFn: (paragraphId: string) => smaraApi.regenerateParagraph(paragraphId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["today"] });
    },
    onError: (err) => {
      Alert.alert(
        "Could not regenerate",
        err instanceof Error ? err.message : "Please try again.",
      );
    },
  });

  const handleWordPress = (word: TodayTargetWord) => {
    Haptics.selectionAsync().catch(() => {});
    setPeekedWord(word);
    setPeekSheetOpen(true);
    if (todayQuery.data?.status === "ready") {
      peekMutation.mutate({
        paragraphId: todayQuery.data.paragraph.id,
        wordId: word.id,
      });
    }
  };

  const handleMarkFuzzy = () => {
    if (!peekedWord || todayQuery.data?.status !== "ready") return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    peekMutation.mutate({
      paragraphId: todayQuery.data.paragraph.id,
      wordId: peekedWord.id,
      markedFuzzy: true,
    });
    setPeekedWord({ ...peekedWord, markedFuzzy: true });
  };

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
      <ScreenHeader
        onBack={() => navigation.navigate("MainTabs", { screen: "Home" })}
        right={
          <>
            {readyData ? (
              <Pressable
                onPress={() => regenerateMutation.mutate(readyData.paragraph.id)}
                disabled={regenerateMutation.isPending}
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
                {regenerateMutation.isPending ? (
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
          </>
        }
      />

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 24,
          paddingTop: 10,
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
            <View
              style={[
                {
                  backgroundColor: theme.surface,
                  borderRadius: 22,
                  borderWidth: 1,
                  borderColor: "rgba(0, 0, 0, 0.04)",
                  padding: 24,
                  gap: 16,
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
                {readyData.paragraph.localDate} · {readyData.paragraph.genre.replace(/_/g, " ")}
              </Text>

              {readyData.paragraph.imageUrl && !imageFailed ? (
                <View
                  style={{
                    width: "100%",
                    aspectRatio: 16 / 10,
                    borderRadius: 16,
                    backgroundColor: theme.surfaceMuted,
                    overflow: "hidden",
                  }}
                >
                  {imageHeaders ? (
                    <Image
                      key={readyData.paragraph.imageUrl}
                      source={{
                        uri: `${API_BASE_URL}${readyData.paragraph.imageUrl}`,
                        headers: imageHeaders,
                      }}
                      onError={() => setImageFailed(true)}
                      resizeMode="cover"
                      accessibilityLabel={`Illustration for ${readyData.paragraph.title}`}
                      style={{
                        width: "100%",
                        height: "100%",
                      }}
                    />
                  ) : null}
                </View>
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
                  marginTop: 2,
                }}
              >
                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 12,
                    color: theme.textSubtle,
                  }}
                >
                  tap any highlighted word to peek its meaning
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
                          readyData.paragraph.userLiked === 1 ? theme.accentSoft : "transparent",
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
                          readyData.paragraph.userLiked === -1 ? theme.accentSoft : "transparent",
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
          </>
        ) : null}
      </ScrollView>

      <AppBottomSheet
        visible={peekSheetOpen && peekedWord !== null}
        onClose={() => setPeekSheetOpen(false)}
        onClosed={() => setPeekedWord(null)}
        accessibilityLabel="Close word definition"
      >
        {peekedWord ? (
          <>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "flex-start",
              }}
            >
              <View>
                <Text
                  style={{
                    fontFamily: theme.serifFont,
                    fontSize: 28,
                    color: theme.text,
                  }}
                >
                  {peekedWord.lemma}
                </Text>
                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 13,
                    color: theme.textMuted,
                  }}
                >
                  {peekedWord.partOfSpeech}
                  {peekedWord.phonetic ? ` · ${peekedWord.phonetic}` : ""} ·{" "}
                  {peekedWord.register}
                </Text>
              </View>
              <Pressable
                onPress={() => setPeekSheetOpen(false)}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: theme.surfaceMuted,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <X size={16} color={theme.textMuted} />
              </Pressable>
            </View>

            <Text
              style={{
                fontFamily: theme.sansRegular,
                fontSize: 15.5,
                lineHeight: 24,
                color: theme.text,
              }}
            >
              {peekedWord.definition}
            </Text>

            {peekedWord.nuanceNote ? (
              <View
                style={{
                  backgroundColor: theme.surfaceMuted,
                  borderRadius: 14,
                  padding: 14,
                  gap: 4,
                }}
              >
                <Text
                  style={{
                    fontFamily: theme.sansSemiBold,
                    fontSize: 11,
                    letterSpacing: 0.8,
                    textTransform: "uppercase",
                    color: theme.textMuted,
                  }}
                >
                  nuance
                </Text>
                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 14,
                    lineHeight: 20,
                    color: theme.text,
                  }}
                >
                  {peekedWord.nuanceNote}
                </Text>
              </View>
            ) : null}

            {peekedWord.memory.lastErrorNote ? (
              <View
                style={{
                  backgroundColor: theme.warningSoft,
                  borderRadius: 14,
                  padding: 14,
                  gap: 4,
                }}
              >
                <Text
                  style={{
                    fontFamily: theme.sansSemiBold,
                    fontSize: 11,
                    letterSpacing: 0.8,
                    textTransform: "uppercase",
                    color: theme.warning,
                  }}
                >
                  watch out
                </Text>
                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 13.5,
                    lineHeight: 20,
                    color: theme.text,
                  }}
                >
                  {peekedWord.memory.lastErrorNote}
                </Text>
              </View>
            ) : null}

            <View style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
              <Pressable
                onPress={handleMarkFuzzy}
                style={{
                  flex: 1,
                  backgroundColor: peekedWord.markedFuzzy
                    ? theme.warning
                    : theme.surfaceMuted,
                  paddingVertical: 13,
                  borderRadius: 999,
                  alignItems: "center",
                }}
              >
                <Text
                  style={{
                    fontFamily: theme.sansMedium,
                    fontSize: 14,
                    color: peekedWord.markedFuzzy ? "#FFFFFF" : theme.textMuted,
                  }}
                >
                  {peekedWord.markedFuzzy ? "marked fuzzy ✓" : "still fuzzy"}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setPeekSheetOpen(false)}
                style={{
                  flex: 1,
                  backgroundColor: theme.dockBg,
                  paddingVertical: 13,
                  borderRadius: 999,
                  alignItems: "center",
                }}
              >
                <Text
                  style={{
                    fontFamily: theme.sansMedium,
                    fontSize: 14,
                    color: "#FFFFFF",
                  }}
                >
                  got it
                </Text>
              </Pressable>
            </View>
          </>
        ) : null}
      </AppBottomSheet>
    </View>
  );
}
