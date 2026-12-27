import type { WordWithMemory } from "@smara/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { Check, Plus, Volume2, X } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { smaraApi } from "../lib/api";
import { speakWord, stopSpeech } from "../lib/speech";
import { useSmaraTheme } from "../theme";
import { AppBottomSheet } from "./AppBottomSheet";

export interface TappedWordCandidate {
  word: string;
  sentenceContext: string;
}

export function SaveWordSheet({
  visible,
  candidate,
  existingWord,
  onClose,
  onClosed,
}: {
  visible: boolean;
  candidate: TappedWordCandidate | null;
  existingWord: WordWithMemory | null;
  onClose: () => void;
  onClosed: () => void;
}) {
  const theme = useSmaraTheme();
  const queryClient = useQueryClient();
  const [speaking, setSpeaking] = useState(false);
  const [savedWord, setSavedWord] = useState<WordWithMemory | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setSavedWord(null);
    setErrorMsg(null);
    setSpeaking(false);
    stopSpeech();
  }, [candidate?.word]);

  useEffect(() => {
    if (!visible) {
      stopSpeech();
      setSpeaking(false);
    }
  }, [visible]);

  const addMutation = useMutation({
    mutationFn: ({ lemma, sourceContext }: { lemma: string; sourceContext: string }) =>
      smaraApi.addWord(lemma, sourceContext.slice(0, 280)),
    onSuccess: (res) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setSavedWord(res.word);
      setErrorMsg(null);
      queryClient.invalidateQueries({ queryKey: ["words"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
      queryClient.invalidateQueries({ queryKey: ["exercises"] });
    },
    onError: (err) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      setErrorMsg(err instanceof Error ? err.message : "Could not save this word.");
    },
  });

  const resolvedWord = savedWord ?? existingWord;

  const handlePronounce = () => {
    const target = resolvedWord?.lemma ?? candidate?.word;
    if (!target) return;
    Haptics.selectionAsync().catch(() => {});
    speakWord(target, {
      onStart: () => setSpeaking(true),
      onDone: () => setSpeaking(false),
    });
  };

  return (
    <AppBottomSheet
      visible={visible && candidate !== null}
      onClose={onClose}
      onClosed={() => {
        stopSpeech();
        setSpeaking(false);
        setSavedWord(null);
        setErrorMsg(null);
        addMutation.reset();
        onClosed();
      }}
      accessibilityLabel="Save word to vault"
    >
      {candidate ? (
        <>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "flex-start",
            }}
          >
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text
                style={{
                  fontFamily: theme.serifFont,
                  fontSize: 28,
                  color: theme.text,
                  letterSpacing: -0.3,
                }}
              >
                {resolvedWord?.lemma ?? candidate.word}
              </Text>
              {resolvedWord ? (
                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 13,
                    color: theme.textMuted,
                    marginTop: 2,
                  }}
                >
                  {resolvedWord.partOfSpeech}
                  {resolvedWord.phonetic ? ` · ${resolvedWord.phonetic}` : ""} ·{" "}
                  {resolvedWord.register}
                </Text>
              ) : (
                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 13,
                    color: theme.textSubtle,
                    marginTop: 2,
                  }}
                >
                  from today&apos;s reading
                </Text>
              )}
            </View>

            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Pressable
                onPress={handlePronounce}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`Pronounce ${candidate.word}`}
                style={({ pressed }) => ({
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: speaking ? theme.dockBg : theme.surfaceMuted,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: pressed ? 0.72 : 1,
                })}
              >
                <Volume2 size={15} color={speaking ? "#FFFFFF" : theme.textMuted} />
              </Pressable>
              <Pressable
                onPress={onClose}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Close"
                style={({ pressed }) => ({
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: theme.surfaceMuted,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: pressed ? 0.72 : 1,
                })}
              >
                <X size={16} color={theme.textMuted} />
              </Pressable>
            </View>
          </View>

          {resolvedWord ? (
            <>
              <View
                style={{
                  alignSelf: "flex-start",
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  backgroundColor: theme.successSoft,
                  paddingHorizontal: 11,
                  paddingVertical: 5,
                  borderRadius: 999,
                }}
              >
                <Check size={13} color={theme.success} />
                <Text
                  style={{
                    fontFamily: theme.sansMedium,
                    fontSize: 12,
                    color: theme.success,
                  }}
                >
                  {savedWord ? "saved to your vault" : "already in your vault"}
                </Text>
              </View>

              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  fontSize: 15.5,
                  lineHeight: 24,
                  color: theme.text,
                }}
              >
                {resolvedWord.definition}
              </Text>

              {resolvedWord.nuanceNote ? (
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
                    {resolvedWord.nuanceNote}
                  </Text>
                </View>
              ) : null}

              <Pressable
                onPress={onClose}
                style={({ pressed }) => ({
                  backgroundColor: theme.dockBg,
                  paddingVertical: 13,
                  borderRadius: 999,
                  alignItems: "center",
                  marginTop: 4,
                  opacity: pressed ? 0.84 : 1,
                })}
              >
                <Text
                  style={{
                    fontFamily: theme.sansMedium,
                    fontSize: 14,
                    color: "#FFFFFF",
                  }}
                >
                  done
                </Text>
              </Pressable>
            </>
          ) : (
            <>
              <View
                style={{
                  backgroundColor: theme.surfaceMuted,
                  borderRadius: 14,
                  padding: 14,
                  gap: 6,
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
                  context
                </Text>
                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 14,
                    lineHeight: 21,
                    color: theme.text,
                  }}
                >
                  “{candidate.sentenceContext}”
                </Text>
              </View>

              {errorMsg ? (
                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 13,
                    color: theme.danger,
                  }}
                >
                  {errorMsg}
                </Text>
              ) : null}

              <View style={{ flexDirection: "row", gap: 10, marginTop: 2 }}>
                <Pressable
                  onPress={onClose}
                  style={({ pressed }) => ({
                    flex: 1,
                    backgroundColor: theme.surfaceMuted,
                    paddingVertical: 13,
                    borderRadius: 999,
                    alignItems: "center",
                    opacity: pressed ? 0.78 : 1,
                  })}
                >
                  <Text
                    style={{
                      fontFamily: theme.sansMedium,
                      fontSize: 14,
                      color: theme.textMuted,
                    }}
                  >
                    cancel
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    addMutation.mutate({
                      lemma: candidate.word,
                      sourceContext: candidate.sentenceContext,
                    });
                  }}
                  disabled={addMutation.isPending}
                  style={({ pressed }) => ({
                    flex: 1.4,
                    backgroundColor: theme.dockBg,
                    paddingVertical: 13,
                    borderRadius: 999,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    opacity: pressed || addMutation.isPending ? 0.84 : 1,
                  })}
                >
                  {addMutation.isPending ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Plus size={15} color="#FFFFFF" />
                      <Text
                        style={{
                          fontFamily: theme.sansMedium,
                          fontSize: 14,
                          color: "#FFFFFF",
                        }}
                      >
                        save to vault
                      </Text>
                    </>
                  )}
                </Pressable>
              </View>
            </>
          )}
        </>
      ) : null}
    </AppBottomSheet>
  );
}
