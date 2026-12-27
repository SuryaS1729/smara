import * as Haptics from "expo-haptics";
import { Volume2, X } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { TodayTargetWord } from "../lib/api";
import { speakWord, stopSpeech } from "../lib/speech";
import { useSmaraTheme } from "../theme";
import { AppBottomSheet } from "./AppBottomSheet";

export function WordPeekSheet({
  visible,
  word,
  onClose,
  onClosed,
}: {
  visible: boolean;
  word: TodayTargetWord | null;
  onClose: () => void;
  onClosed: () => void;
}) {
  const theme = useSmaraTheme();
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    setSpeaking(false);
    stopSpeech();
  }, [word?.id]);

  useEffect(() => {
    if (!visible) {
      stopSpeech();
      setSpeaking(false);
    }
  }, [visible]);

  const handlePronounce = () => {
    if (!word) return;
    Haptics.selectionAsync().catch(() => {});
    speakWord(word.lemma, {
      onStart: () => setSpeaking(true),
      onDone: () => setSpeaking(false),
    });
  };

  const showSurfaceForm =
    word !== null &&
    word.surfaceForm.trim().length > 0 &&
    word.surfaceForm.trim().toLowerCase() !== word.lemma.trim().toLowerCase();

  return (
    <AppBottomSheet
      visible={visible && word !== null}
      onClose={onClose}
      onClosed={() => {
        stopSpeech();
        setSpeaking(false);
        onClosed();
      }}
      accessibilityLabel="Close word definition"
    >
      {word ? (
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
                {word.lemma}
              </Text>
              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  fontSize: 13,
                  color: theme.textMuted,
                  marginTop: 2,
                }}
              >
                {word.partOfSpeech}
                {word.phonetic ? ` · ${word.phonetic}` : ""} · {word.register}
              </Text>

              {showSurfaceForm ? (
                <View
                  style={{
                    alignSelf: "flex-start",
                    marginTop: 7,
                    backgroundColor: theme.surfaceMuted,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    borderRadius: 999,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: theme.sansMedium,
                      fontSize: 11.5,
                      color: theme.textMuted,
                    }}
                  >
                    in this piece as “{word.surfaceForm}”
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Pressable
                onPress={handlePronounce}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`Pronounce ${word.lemma}`}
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
                accessibilityLabel="Close definition"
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

          <Text
            style={{
              fontFamily: theme.sansRegular,
              fontSize: 15.5,
              lineHeight: 24,
              color: theme.text,
            }}
          >
            {word.definition}
          </Text>

          {word.nuanceNote ? (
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
                {word.nuanceNote}
              </Text>
            </View>
          ) : null}

          <Pressable
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              onClose();
            }}
            accessibilityRole="button"
            accessibilityLabel="Back to reading"
            style={({ pressed }) => ({
              backgroundColor: theme.dockBg,
              paddingVertical: 13,
              borderRadius: 999,
              alignItems: "center",
              marginTop: 2,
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
              back to reading
            </Text>
          </Pressable>
        </>
      ) : null}
    </AppBottomSheet>
  );
}
