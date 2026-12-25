import { useNavigation } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { ArrowRight, BarChart2 } from "lucide-react-native";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ScreenHeader } from "../components/ScreenHeader";
import { smaraApi, type SubmitExerciseResponse } from "../lib/api";
import { useAddWordModal } from "../navigation/AddWordContext";
import { CARD_SHADOW, useSmaraTheme } from "../theme";

const SCORE_LABELS: Record<1 | 2 | 3 | 4, string> = {
  1: "needs another pass",
  2: "close — refine usage",
  3: "solid usage",
  4: "natural & sharp",
};

export function PracticeScreen() {
  const theme = useSmaraTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const queryClient = useQueryClient();
  const { openAddWord } = useAddWordModal();
  const [sentence, setSentence] = useState("");
  const [showHint, setShowHint] = useState(false);
  const [lastResult, setLastResult] = useState<SubmitExerciseResponse | null>(null);
  const [skippedIds, setSkippedIds] = useState<string[]>([]);
  const [manualRefreshing, setManualRefreshing] = useState(false);

  const queueQuery = useQuery({
    queryKey: ["exercises"],
    queryFn: smaraApi.getExerciseQueue,
  });

  const submitMutation = useMutation({
    mutationFn: smaraApi.submitExercise,
    onSuccess: (res) => {
      Haptics.notificationAsync(
        res.exercise.score >= 3
          ? Haptics.NotificationFeedbackType.Success
          : Haptics.NotificationFeedbackType.Warning,
      ).catch(() => {});
      setLastResult(res);
      setSentence("");
      setShowHint(false);
      queryClient.invalidateQueries({ queryKey: ["words"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
    },
  });

  const remainingQueue = useMemo(() => {
    const queue = queueQuery.data?.queue ?? [];
    const skippedSet = new Set(skippedIds);
    const unskipped = queue.filter((item) => !skippedSet.has(item.word.id));
    return unskipped.length > 0 ? unskipped : queue;
  }, [queueQuery.data?.queue, skippedIds]);

  const currentItem = remainingQueue[0];
  const totalInQueue = queueQuery.data?.queue.length ?? 0;

  const handleSubmit = () => {
    if (!currentItem || !sentence.trim()) return;
    submitMutation.mutate({
      wordId: currentItem.word.id,
      paragraphId: currentItem.paragraphId,
      prompt: currentItem.prompt,
      userResponse: sentence.trim(),
    });
  };

  const handleSkip = () => {
    if (!currentItem || totalInQueue <= 1) return;
    Haptics.selectionAsync().catch(() => {});
    setSentence("");
    setShowHint(false);
    submitMutation.reset();
    setSkippedIds((prev) => {
      const next = [...prev, currentItem.word.id];
      return next.length >= totalInQueue ? [currentItem.word.id] : next;
    });
  };

  const handleNextWord = () => {
    setLastResult(null);
    setSkippedIds([]);
    queryClient.invalidateQueries({ queryKey: ["exercises"] });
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
          <Pressable
            onPress={() => navigation.navigate("Progress")}
            hitSlop={12}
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
        }
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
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
                setSkippedIds([]);
                setManualRefreshing(true);
                void queueQuery.refetch().finally(() => setManualRefreshing(false));
              }}
              tintColor={theme.textMuted}
            />
          }
        >
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "baseline",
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
              practice
            </Text>
            {totalInQueue > 0 && !lastResult ? (
              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  fontSize: 12.5,
                  color: theme.textSubtle,
                }}
              >
                {remainingQueue.length} of {totalInQueue} left
              </Text>
            ) : null}
          </View>

          {queueQuery.isLoading ? (
            <ActivityIndicator size="small" color={theme.textMuted} style={{ marginTop: 60 }} />
          ) : queueQuery.error ? (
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
                could not load practice queue
              </Text>
              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  fontSize: 13,
                  color: theme.danger,
                }}
              >
                {queueQuery.error instanceof Error
                  ? queueQuery.error.message
                  : "Unknown error"}
              </Text>
            </View>
          ) : lastResult ? (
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
              <View
                style={{
                  alignSelf: "flex-start",
                  backgroundColor:
                    lastResult.exercise.score >= 3 ? theme.successSoft : theme.warningSoft,
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: 999,
                }}
              >
                <Text
                  style={{
                    fontFamily: theme.sansSemiBold,
                    color: lastResult.exercise.score >= 3 ? theme.success : theme.warning,
                    fontSize: 12,
                  }}
                >
                  {SCORE_LABELS[lastResult.exercise.score]}
                </Text>
              </View>

              <Text
                style={{
                  fontFamily: theme.serifFont,
                  fontSize: 28,
                  color: theme.text,
                }}
              >
                {lastResult.exercise.lemma}
              </Text>

              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  fontSize: 15.5,
                  lineHeight: 24,
                  color: theme.text,
                }}
              >
                {lastResult.exercise.aiFeedback}
              </Text>

              {lastResult.exercise.naturalRewrite ? (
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
                    natural rewrite
                  </Text>
                  <Text
                    style={{
                      fontFamily: theme.sansRegular,
                      fontSize: 15,
                      lineHeight: 22,
                      color: theme.text,
                    }}
                  >
                    {lastResult.exercise.naturalRewrite}
                  </Text>
                </View>
              ) : null}

              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  fontSize: 12.5,
                  color: theme.textSubtle,
                }}
              >
                next review in {Math.max(1, Math.round(lastResult.memory.scheduledDays))} day(s) ·{" "}
                {lastResult.memory.status}
              </Text>

              <Pressable
                onPress={handleNextWord}
                style={({ pressed }) => ({
                  backgroundColor: theme.dockBg,
                  paddingVertical: 14,
                  borderRadius: 999,
                  flexDirection: "row",
                  justifyContent: "center",
                  alignItems: "center",
                  gap: 8,
                  opacity: pressed ? 0.88 : 1,
                })}
              >
                <Text
                  style={{
                    fontFamily: theme.sansMedium,
                    color: "#FFFFFF",
                    fontSize: 15,
                  }}
                >
                  next word
                </Text>
                <ArrowRight size={16} color="#FFFFFF" />
              </Pressable>
            </View>
          ) : !currentItem ? (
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
                  color: theme.textMuted,
                  fontSize: 14.5,
                  lineHeight: 22,
                }}
              >
                once you save words to your vault, smara will bring the ones you need to reinforce
                right here.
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
          ) : (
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
              {currentItem.wasPeekedToday ? (
                <View
                  style={{
                    alignSelf: "flex-start",
                    backgroundColor: theme.warningSoft,
                    paddingHorizontal: 11,
                    paddingVertical: 5,
                    borderRadius: 999,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: theme.sansMedium,
                      fontSize: 12,
                      color: theme.warning,
                    }}
                  >
                    peeked today
                  </Text>
                </View>
              ) : null}

              <View>
                <Text
                  style={{
                    fontFamily: theme.serifFont,
                    fontSize: 32,
                    color: theme.text,
                    letterSpacing: -0.3,
                  }}
                >
                  {currentItem.word.lemma}
                </Text>
                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 13,
                    color: theme.textMuted,
                    marginTop: 2,
                  }}
                >
                  {currentItem.word.partOfSpeech} · {currentItem.word.register}
                </Text>
              </View>

              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  fontSize: 14.5,
                  lineHeight: 22,
                  color: theme.textMuted,
                }}
              >
                {currentItem.prompt}
              </Text>

              {showHint ? (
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
                      fontFamily: theme.sansRegular,
                      fontSize: 14,
                      lineHeight: 20,
                      color: theme.text,
                    }}
                  >
                    {currentItem.word.definition}
                  </Text>
                  {currentItem.word.nuanceNote ? (
                    <Text
                      style={{
                        fontFamily: theme.sansRegular,
                        fontSize: 13,
                        lineHeight: 19,
                        color: theme.textMuted,
                      }}
                    >
                      {currentItem.word.nuanceNote}
                    </Text>
                  ) : null}
                </View>
              ) : (
                <Pressable onPress={() => setShowHint(true)}>
                  <Text
                    style={{
                      fontFamily: theme.sansMedium,
                      color: theme.textMuted,
                      fontSize: 13,
                      textDecorationLine: "underline",
                    }}
                  >
                    need a reminder? show definition
                  </Text>
                </Pressable>
              )}

              <TextInput
                value={sentence}
                onChangeText={setSentence}
                placeholder={`write a sentence using "${currentItem.word.lemma}"...`}
                placeholderTextColor={theme.textSubtle}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                style={{
                  minHeight: 112,
                  backgroundColor: theme.surfaceMuted,
                  borderRadius: 16,
                  padding: 16,
                  fontFamily: theme.sansRegular,
                  fontSize: 15.5,
                  lineHeight: 23,
                  color: theme.text,
                }}
              />

              {submitMutation.error ? (
                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    color: theme.danger,
                    fontSize: 13,
                  }}
                >
                  {submitMutation.error instanceof Error
                    ? submitMutation.error.message
                    : "Failed to grade sentence"}
                </Text>
              ) : null}

              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                {totalInQueue > 1 ? (
                  <Pressable
                    onPress={handleSkip}
                    disabled={submitMutation.isPending}
                    accessibilityRole="button"
                    accessibilityLabel="Skip this word"
                    style={({ pressed }) => ({
                      backgroundColor: theme.surfaceMuted,
                      paddingHorizontal: 20,
                      paddingVertical: 15,
                      borderRadius: 999,
                      alignItems: "center",
                      opacity: pressed ? 0.7 : 1,
                    })}
                  >
                    <Text
                      style={{
                        fontFamily: theme.sansMedium,
                        color: theme.textMuted,
                        fontSize: 15,
                      }}
                    >
                      skip
                    </Text>
                  </Pressable>
                ) : null}

                <Pressable
                  onPress={handleSubmit}
                  disabled={submitMutation.isPending || !sentence.trim()}
                  accessibilityRole="button"
                  accessibilityLabel="Check sentence"
                  style={({ pressed }) => ({
                    flex: 1,
                    backgroundColor: theme.dockBg,
                    paddingVertical: 15,
                    borderRadius: 999,
                    alignItems: "center",
                    opacity:
                      submitMutation.isPending || !sentence.trim() ? 0.4 : pressed ? 0.88 : 1,
                  })}
                >
                  {submitMutation.isPending ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text
                      style={{
                        fontFamily: theme.sansMedium,
                        color: "#FFFFFF",
                        fontSize: 15,
                      }}
                    >
                      check sentence
                    </Text>
                  )}
                </Pressable>
              </View>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
