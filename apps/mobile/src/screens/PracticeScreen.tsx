import type { ExerciseType } from "@smara/core";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { ArrowRight, BarChart2, Check, Shuffle, X } from "lucide-react-native";
import React, { useEffect, useState } from "react";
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
import {
  smaraApi,
  type PracticePromptItem,
  type SubmitExerciseResponse,
} from "../lib/api";
import { useAddWordModal } from "../navigation/AddWordContext";
import type { MainTabScreenProps } from "../navigation/types";
import { CARD_SHADOW, useSmaraTheme } from "../theme";

const MODE_LABELS: Record<ExerciseType, string> = {
  cloze: "fill the blank",
  spot_misuse: "natural use",
  write_sentence: "write a line",
};

const WRITE_SCORE_LABELS: Record<1 | 2 | 3 | 4, string> = {
  1: "not quite",
  2: "close — small tweak",
  3: "solid",
  4: "natural & sharp",
};

function renderClozePrompt(
  prompt: string,
  filledWord: string | null,
  theme: ReturnType<typeof useSmaraTheme>,
) {
  const parts = prompt.split(/_{3,}/);
  if (parts.length <= 1) {
    return (
      <Text
        style={{
          fontFamily: theme.serifFont,
          fontSize: 21,
          lineHeight: 32,
          color: theme.text,
        }}
      >
        {prompt}
      </Text>
    );
  }

  return (
    <Text
      style={{
        fontFamily: theme.serifFont,
        fontSize: 21,
        lineHeight: 32,
        color: theme.text,
      }}
    >
      {parts.map((part, idx) => (
        <React.Fragment key={idx}>
          {part}
          {idx < parts.length - 1 ? (
            <Text
              style={{
                fontFamily: theme.serifFont,
                color: filledWord ? theme.text : theme.textSubtle,
                textDecorationLine: "underline",
                textDecorationStyle: filledWord ? "solid" : "dotted",
              }}
            >
              {filledWord ?? "________"}
            </Text>
          ) : null}
        </React.Fragment>
      ))}
    </Text>
  );
}

export function PracticeScreen() {
  const theme = useSmaraTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<MainTabScreenProps<"Practice">["navigation"]>();
  const route = useRoute<MainTabScreenProps<"Practice">["route"]>();
  const focusWordId = route.params?.focusWordId;
  const queryClient = useQueryClient();
  const { openAddWord } = useAddWordModal();

  const [roundKey, setRoundKey] = useState(0);
  const [recentWordIds, setRecentWordIds] = useState<string[]>([]);
  const [sentence, setSentence] = useState("");
  const [showHint, setShowHint] = useState(false);
  const [selectedChoiceIndex, setSelectedChoiceIndex] = useState<number | null>(null);
  const [writeResult, setWriteResult] = useState<SubmitExerciseResponse | null>(null);
  const [manualRefreshing, setManualRefreshing] = useState(false);

  const promptQuery = useQuery({
    queryKey: ["practice-prompt", focusWordId ?? "random", roundKey],
    queryFn: () =>
      smaraApi.getPracticePrompt({
        wordId: focusWordId,
        exclude: focusWordId ? undefined : recentWordIds,
      }),
    staleTime: Infinity,
  });

  const submitMutation = useMutation({
    mutationFn: smaraApi.submitExercise,
    onSuccess: (res, vars) => {
      if (vars.exerciseType === "write_sentence") {
        Haptics.notificationAsync(
          res.exercise.score >= 3
            ? Haptics.NotificationFeedbackType.Success
            : Haptics.NotificationFeedbackType.Warning,
        ).catch(() => {});
        setWriteResult(res);
        setSentence("");
      }
      queryClient.invalidateQueries({ queryKey: ["words"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
    },
  });

  useEffect(() => {
    if (!focusWordId) return;
    setSelectedChoiceIndex(null);
    setWriteResult(null);
    setSentence("");
    setShowHint(false);
    submitMutation.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusWordId]);

  const currentPrompt: PracticePromptItem | null = promptQuery.data?.prompt ?? null;

  const advanceToAnother = () => {
    Haptics.selectionAsync().catch(() => {});
    if (currentPrompt) {
      setRecentWordIds((prev) => [...prev.slice(-4), currentPrompt.word.id]);
    }
    setSelectedChoiceIndex(null);
    setWriteResult(null);
    setSentence("");
    setShowHint(false);
    submitMutation.reset();
    if (focusWordId) {
      navigation.setParams({ focusWordId: undefined });
    }
    setRoundKey((k) => k + 1);
  };

  const handleSelectChoice = (index: number) => {
    if (!currentPrompt || selectedChoiceIndex !== null) return;
    const choices = currentPrompt.choices ?? [];
    const chosenText = choices[index];
    if (!chosenText) return;

    const isCorrect = index === currentPrompt.correctIndex;
    setSelectedChoiceIndex(index);

    Haptics.notificationAsync(
      isCorrect
        ? Haptics.NotificationFeedbackType.Success
        : Haptics.NotificationFeedbackType.Warning,
    ).catch(() => {});

    submitMutation.mutate({
      wordId: currentPrompt.word.id,
      paragraphId: currentPrompt.paragraphId,
      exerciseType: currentPrompt.exerciseType,
      prompt: currentPrompt.prompt,
      userResponse: chosenText,
      isCorrect,
      usedHint: showHint,
      explanation: currentPrompt.explanation,
    });
  };

  const handleSubmitSentence = () => {
    if (!currentPrompt || !sentence.trim() || submitMutation.isPending) return;
    submitMutation.mutate({
      wordId: currentPrompt.word.id,
      paragraphId: currentPrompt.paragraphId,
      exerciseType: "write_sentence",
      prompt: currentPrompt.prompt,
      userResponse: sentence.trim(),
      usedHint: showHint,
    });
  };

  const isQuickMode =
    currentPrompt?.exerciseType === "cloze" || currentPrompt?.exerciseType === "spot_misuse";
  const choiceAnswered = isQuickMode && selectedChoiceIndex !== null;
  const choiceWasCorrect =
    choiceAnswered && selectedChoiceIndex === (currentPrompt?.correctIndex ?? -1);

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
            gap: 20,
          }}
          refreshControl={
            <RefreshControl
              refreshing={manualRefreshing}
              onRefresh={() => {
                setManualRefreshing(true);
                advanceToAnother();
                setTimeout(() => setManualRefreshing(false), 350);
              }}
              tintColor={theme.textMuted}
            />
          }
        >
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
                fontSize: 30,
                lineHeight: 38,
                letterSpacing: -0.3,
                color: theme.text,
              }}
            >
              practice
            </Text>

            {currentPrompt && !promptQuery.isFetching ? (
              <Pressable
                onPress={advanceToAnother}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Try another word"
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  backgroundColor: theme.surfaceMuted,
                  paddingHorizontal: 13,
                  paddingVertical: 7,
                  borderRadius: 999,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Shuffle size={13} color={theme.textMuted} />
                <Text
                  style={{
                    fontFamily: theme.sansMedium,
                    fontSize: 12.5,
                    color: theme.textMuted,
                  }}
                >
                  shuffle
                </Text>
              </Pressable>
            ) : null}
          </View>

          {promptQuery.isLoading || (promptQuery.isFetching && !currentPrompt) ? (
            <View
              style={[
                {
                  backgroundColor: theme.surface,
                  borderRadius: 22,
                  borderWidth: 1,
                  borderColor: "rgba(0, 0, 0, 0.04)",
                  padding: 32,
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 12,
                  minHeight: 220,
                },
                CARD_SHADOW,
              ]}
            >
              <ActivityIndicator size="small" color={theme.textMuted} />
              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  fontSize: 13.5,
                  color: theme.textSubtle,
                }}
              >
                picking a prompt...
              </Text>
            </View>
          ) : promptQuery.error ? (
            <View
              style={{
                backgroundColor: theme.dangerSoft,
                borderRadius: 18,
                padding: 18,
                gap: 10,
              }}
            >
              <Text
                style={{
                  fontFamily: theme.sansSemiBold,
                  fontSize: 14,
                  color: theme.danger,
                }}
              >
                could not load a prompt
              </Text>
              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  fontSize: 13,
                  color: theme.danger,
                }}
              >
                {promptQuery.error instanceof Error
                  ? promptQuery.error.message
                  : "Unknown error"}
              </Text>
              <Pressable
                onPress={advanceToAnother}
                style={{
                  alignSelf: "flex-start",
                  backgroundColor: theme.surface,
                  paddingHorizontal: 16,
                  paddingVertical: 8,
                  borderRadius: 999,
                }}
              >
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
          ) : !currentPrompt ? (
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
                once you save words to your vault, drop in here anytime for a quick play prompt.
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
          ) : writeResult ? (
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
                    writeResult.exercise.score >= 3 ? theme.successSoft : theme.surfaceMuted,
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: 999,
                }}
              >
                <Text
                  style={{
                    fontFamily: theme.sansSemiBold,
                    color:
                      writeResult.exercise.score >= 3 ? theme.success : theme.textMuted,
                    fontSize: 12,
                  }}
                >
                  {WRITE_SCORE_LABELS[writeResult.exercise.score]}
                </Text>
              </View>

              <Text
                style={{
                  fontFamily: theme.serifFont,
                  fontSize: 28,
                  color: theme.text,
                }}
              >
                {writeResult.exercise.lemma}
              </Text>

              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  fontSize: 15.5,
                  lineHeight: 24,
                  color: theme.text,
                }}
              >
                {writeResult.exercise.aiFeedback}
              </Text>

              {writeResult.exercise.naturalRewrite ? (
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
                    a smoother take
                  </Text>
                  <Text
                    style={{
                      fontFamily: theme.sansRegular,
                      fontSize: 15,
                      lineHeight: 22,
                      color: theme.text,
                    }}
                  >
                    {writeResult.exercise.naturalRewrite}
                  </Text>
                </View>
              ) : null}

              <Pressable
                onPress={advanceToAnother}
                style={({ pressed }) => ({
                  backgroundColor: theme.dockBg,
                  paddingVertical: 14,
                  borderRadius: 999,
                  flexDirection: "row",
                  justifyContent: "center",
                  alignItems: "center",
                  gap: 8,
                  marginTop: 2,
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
                  another
                </Text>
                <ArrowRight size={16} color="#FFFFFF" />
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
              <Text
                style={{
                  fontFamily: theme.sansMedium,
                  fontSize: 11.5,
                  letterSpacing: 0.5,
                  color: theme.textSubtle,
                }}
              >
                {MODE_LABELS[currentPrompt.exerciseType]}
              </Text>

              {/* Cloze (Fill the blank) */}
              {currentPrompt.exerciseType === "cloze" ? (
                <>
                  {renderClozePrompt(
                    currentPrompt.prompt,
                    choiceAnswered && currentPrompt.choices && currentPrompt.correctIndex !== undefined
                      ? currentPrompt.choices[currentPrompt.correctIndex] ?? null
                      : null,
                    theme,
                  )}

                  <View style={{ gap: 10, marginTop: 4 }}>
                    {(currentPrompt.choices ?? []).map((choice, idx) => {
                      const isSelected = selectedChoiceIndex === idx;
                      const isCorrectOption = idx === currentPrompt.correctIndex;
                      let bg = theme.surfaceMuted;
                      let textColor = theme.text;

                      if (choiceAnswered) {
                        if (isCorrectOption) {
                          bg = theme.successSoft;
                          textColor = theme.success;
                        } else if (isSelected && !isCorrectOption) {
                          bg = theme.dangerSoft;
                          textColor = theme.danger;
                        }
                      }

                      return (
                        <Pressable
                          key={`${choice}-${idx}`}
                          onPress={() => handleSelectChoice(idx)}
                          disabled={choiceAnswered}
                          accessibilityRole="button"
                          accessibilityLabel={choice}
                          style={({ pressed }) => ({
                            backgroundColor: bg,
                            borderRadius: 14,
                            paddingHorizontal: 16,
                            paddingVertical: 14,
                            flexDirection: "row",
                            alignItems: "center",
                            justifyContent: "space-between",
                            opacity: pressed ? 0.8 : choiceAnswered && !isCorrectOption && !isSelected ? 0.45 : 1,
                          })}
                        >
                          <Text
                            style={{
                              fontFamily: theme.sansMedium,
                              fontSize: 15,
                              color: textColor,
                            }}
                          >
                            {choice}
                          </Text>
                          {choiceAnswered && isCorrectOption ? (
                            <Check size={16} color={theme.success} />
                          ) : choiceAnswered && isSelected && !isCorrectOption ? (
                            <X size={16} color={theme.danger} />
                          ) : null}
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : null}

              {/* Spot natural use */}
              {currentPrompt.exerciseType === "spot_misuse" ? (
                <>
                  <View>
                    <Text
                      style={{
                        fontFamily: theme.serifFont,
                        fontSize: 30,
                        color: theme.text,
                        letterSpacing: -0.3,
                      }}
                    >
                      {currentPrompt.word.lemma}
                    </Text>
                    <Text
                      style={{
                        fontFamily: theme.sansRegular,
                        fontSize: 13.5,
                        color: theme.textMuted,
                        marginTop: 4,
                      }}
                    >
                      which sentence uses it naturally?
                    </Text>
                  </View>

                  <View style={{ gap: 10 }}>
                    {(currentPrompt.choices ?? []).map((choice, idx) => {
                      const isSelected = selectedChoiceIndex === idx;
                      const isCorrectOption = idx === currentPrompt.correctIndex;
                      let bg = theme.surfaceMuted;
                      let textColor = theme.text;

                      if (choiceAnswered) {
                        if (isCorrectOption) {
                          bg = theme.successSoft;
                          textColor = theme.text;
                        } else if (isSelected && !isCorrectOption) {
                          bg = theme.dangerSoft;
                          textColor = theme.text;
                        }
                      }

                      return (
                        <Pressable
                          key={`s-${idx}`}
                          onPress={() => handleSelectChoice(idx)}
                          disabled={choiceAnswered}
                          accessibilityRole="button"
                          accessibilityLabel={choice}
                          style={({ pressed }) => ({
                            backgroundColor: bg,
                            borderRadius: 15,
                            paddingHorizontal: 15,
                            paddingVertical: 14,
                            flexDirection: "row",
                            alignItems: "flex-start",
                            gap: 10,
                            opacity: pressed ? 0.8 : choiceAnswered && !isCorrectOption && !isSelected ? 0.45 : 1,
                          })}
                        >
                          <Text
                            style={{
                              flex: 1,
                              fontFamily: theme.sansRegular,
                              fontSize: 14.5,
                              lineHeight: 22,
                              color: textColor,
                            }}
                          >
                            {choice}
                          </Text>
                          {choiceAnswered && isCorrectOption ? (
                            <Check size={16} color={theme.success} style={{ marginTop: 3 }} />
                          ) : choiceAnswered && isSelected && !isCorrectOption ? (
                            <X size={16} color={theme.danger} style={{ marginTop: 3 }} />
                          ) : null}
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : null}

              {/* Quick-mode feedback + next */}
              {choiceAnswered ? (
                <View style={{ gap: 14, paddingTop: 4 }}>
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
                        fontSize: 12,
                        color: choiceWasCorrect ? theme.success : theme.textMuted,
                      }}
                    >
                      {choiceWasCorrect ? "spot on" : currentPrompt.word.lemma}
                    </Text>
                    <Text
                      style={{
                        fontFamily: theme.sansRegular,
                        fontSize: 14,
                        lineHeight: 21,
                        color: theme.text,
                      }}
                    >
                      {currentPrompt.explanation ?? currentPrompt.word.definition}
                    </Text>
                  </View>

                  <Pressable
                    onPress={advanceToAnother}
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
                      another
                    </Text>
                    <ArrowRight size={16} color="#FFFFFF" />
                  </Pressable>
                </View>
              ) : null}

              {/* Write a sentence mode */}
              {currentPrompt.exerciseType === "write_sentence" ? (
                <>
                  <View>
                    <Text
                      style={{
                        fontFamily: theme.serifFont,
                        fontSize: 32,
                        color: theme.text,
                        letterSpacing: -0.3,
                      }}
                    >
                      {currentPrompt.word.lemma}
                    </Text>
                    <Text
                      style={{
                        fontFamily: theme.sansRegular,
                        fontSize: 13,
                        color: theme.textMuted,
                        marginTop: 2,
                      }}
                    >
                      {currentPrompt.word.partOfSpeech} · {currentPrompt.word.register}
                    </Text>
                  </View>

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
                        {currentPrompt.word.definition}
                      </Text>
                      {currentPrompt.word.nuanceNote ? (
                        <Text
                          style={{
                            fontFamily: theme.sansRegular,
                            fontSize: 13,
                            lineHeight: 19,
                            color: theme.textMuted,
                          }}
                        >
                          {currentPrompt.word.nuanceNote}
                        </Text>
                      ) : null}
                    </View>
                  ) : (
                    <Pressable onPress={() => setShowHint(true)}>
                      <Text
                        style={{
                          fontFamily: theme.sansMedium,
                          color: theme.textSubtle,
                          fontSize: 13,
                          textDecorationLine: "underline",
                        }}
                      >
                        peek meaning
                      </Text>
                    </Pressable>
                  )}

                  <TextInput
                    value={sentence}
                    onChangeText={setSentence}
                    placeholder={`write a short line using "${currentPrompt.word.lemma}"...`}
                    placeholderTextColor={theme.textSubtle}
                    multiline
                    numberOfLines={4}
                    textAlignVertical="top"
                    style={{
                      minHeight: 108,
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
                        : "Could not check sentence"}
                    </Text>
                  ) : null}

                  <Pressable
                    onPress={handleSubmitSentence}
                    disabled={submitMutation.isPending || !sentence.trim()}
                    accessibilityRole="button"
                    accessibilityLabel="Check sentence"
                    style={({ pressed }) => ({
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
                        check
                      </Text>
                    )}
                  </Pressable>
                </>
              ) : null}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
